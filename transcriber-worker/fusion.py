"""Fusion & nuance post-processor: merges f0 pitch contour + MediaPipe hints -> Score JSON + MusicXML."""

from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple

from audio_pipeline import BeatGridResult, RawNoteDetection
from musicxml_export import parse_note_to_midi
from schemas import (
    DurationValue,
    NeckCalibration,
    ScoreEvent,
    ScoreMeasure,
    ScoreNote,
    TechniqueTag,
    TranscriptionScorePayload,
)
from vision_pipeline import OnsetVisionHint


def detect_bend_cents(f0_contour_cents: List[float]) -> Optional[float]:
    """Detect continuous pitch rise of ~100-200+ cents after note onset without a new transient."""
    if len(f0_contour_cents) < 6:
        return None
    head = f0_contour_cents[:3]
    tail = f0_contour_cents[3:]
    baseline = sum(head) / len(head)
    peak = max(tail)
    delta = peak - baseline
    if delta >= 95.0:
        return round(min(400.0, delta), 1)
    return None


def detect_vibrato(f0_contour_cents: List[float], hop_sec: float = 0.0116) -> bool:
    """Detect periodic 4-7 Hz f0 modulation (>= 25 cents peak-to-peak) during sustain tail."""
    if len(f0_contour_cents) < 18 or hop_sec <= 0:
        return False
    tail = f0_contour_cents[len(f0_contour_cents) // 4 :]
    if len(tail) < 12:
        return False

    mean = sum(tail) / len(tail)
    centered = [v - mean for v in tail]
    peak_to_peak = max(centered) - min(centered)
    if peak_to_peak < 25.0:
        return False

    # Estimate oscillation frequency via positive zero-crossings
    crossings = sum(
        1 for a, b in zip(centered, centered[1:]) if a <= 0 < b
    )
    duration_sec = len(centered) * hop_sec
    freq_hz = crossings / max(1e-6, duration_sec)
    return 3.5 <= freq_hz <= 7.8


def classify_nuances(
    note: RawNoteDetection,
    prev_note: Optional[RawNoteDetection],
    vision_hint: Optional[OnsetVisionHint],
) -> Tuple[List[TechniqueTag], Optional[float]]:
    """Apply lightweight post-processing rules to tag guitar nuances."""
    tags: List[TechniqueTag] = []
    bend_cents = detect_bend_cents(note.f0_contour_cents)

    if bend_cents is not None:
        tags.append("bend")
    if detect_vibrato(note.f0_contour_cents, note.f0_hop_sec):
        tags.append("vibrato")

    # Legato (hammer-on / pull-off): pitch jump with low percussive onset energy
    if prev_note is not None:
        gap_sec = note.onset_sec - prev_note.offset_sec
        interval = note.midi_pitch - prev_note.midi_pitch
        if gap_sec < 0.14 and interval != 0 and abs(interval) <= 7 and note.onset_strength < 0.42:
            tags.append("hammer_on" if interval > 0 else "pull_off")

    # Vision picking-hand tags
    if vision_hint and vision_hint.picking_tag:
        if vision_hint.picking_tag == "tap":
            tags.append("tap")
        elif vision_hint.picking_tag == "sweep":
            tags.append("sweep")
        elif (
            vision_hint.picking_tag == "alt_pick"
            and "hammer_on" not in tags
            and "pull_off" not in tags
            and "tap" not in tags
        ):
            tags.append("alt_pick")

    # Deduplicate preserving order
    deduped = list(dict.fromkeys(tags))
    return deduped, bend_cents


def _emission_energy(
    string_num: int,
    fret: int,
    hint: Optional[OnsetVisionHint],
) -> Tuple[float, float]:
    """Compute negative log-likelihood emission energy and confidence for (string, fret)."""
    if hint is None or hint.fret_zone is None:
        # Mild ergonomic prior preferring lower-mid frets when vision is unavailable
        return fret * 0.03, 0.72

    sigma_fret = 2.2
    vision_weight = 2.5 + hint.fret_confidence * 5.0

    # Multi-finger fret-span prior [fret_min - 1, fret_max + 1]
    if hint.fret_min is not None and hint.fret_max is not None:
        low_f = hint.fret_min - 1
        high_f = hint.fret_max + 1
        if low_f <= fret <= high_f:
            span_dist = abs(fret - hint.fret_zone)
            fret_energy = ((span_dist / max(1.0, sigma_fret)) ** 2) * 0.35
            conf = min(0.99, 0.84 + hint.fret_confidence * 0.15)
        else:
            outside = min(abs(fret - low_f), abs(fret - high_f))
            fret_energy = ((outside / sigma_fret) ** 2) * vision_weight + 2.0
            conf = max(0.25, 0.78 - outside * 0.1)
    else:
        diff = fret - hint.fret_zone
        fret_energy = ((diff / sigma_fret) ** 2) * vision_weight
        conf = (
            min(0.99, 0.82 + hint.fret_confidence * 0.17)
            if abs(diff) <= 2
            else max(0.25, 0.78 - abs(diff) * 0.09)
        )

    # Gentle cross-neck signed eta string-zone alignment (low E string 6 vs high E string 1)
    eta_energy = 0.0
    if hint.eta_mean is not None and hint.fret_confidence > 0.3:
        # Map eta in ~[-0.08, +0.08] softly toward string index 6..1 centered at 3.5
        expected_string = max(1.0, min(6.0, 3.5 + (hint.eta_mean / 0.04)))
        eta_energy = ((string_num - expected_string) ** 2) * 0.08 * hint.fret_confidence

    return fret_energy + eta_energy, conf


def _transition_energy(
    s_prev: int,
    f_prev: int,
    s_cur: int,
    f_cur: int,
    dt_sec: float,
) -> float:
    """Compute time-aware biomechanical Viterbi transition energy between candidate states."""
    # Simultaneous chord notes (<= 35 ms apart): distinct strings + <= 5-fret hand span
    if dt_sec <= 0.035:
        if s_cur == s_prev:
            return 50.0  # Physically impossible to play two different notes on one string
        if f_cur == 0 or f_prev == 0:
            return abs(s_cur - s_prev) * 0.15
        span = abs(f_cur - f_prev)
        span_penalty = 25.0 + (span - 5) * 4.0 if span > 5 else span * 0.35
        return span_penalty + abs(s_cur - s_prev) * 0.2

    # Sequential melodic transition: penalize high-speed fret leaps (|df| / dt)
    str_cost = abs(s_cur - s_prev) * 0.35
    if f_cur == 0 or f_prev == 0:
        return 0.4 + str_cost

    fret_jump = abs(f_cur - f_prev)
    safe_dt = max(0.06, dt_sec)
    speed_factor = min(2.5, 0.25 / safe_dt)
    return fret_jump * 1.1 * speed_factor + str_cost


def solve_string_fret_positions(
    notes: List[RawNoteDetection],
    tuning: List[str],
    vision_hints: Dict[int, OnsetVisionHint],
) -> List[Tuple[int, int, float]]:
    """Time-aware biomechanical Viterbi decoder fusing (xi, eta) vision priors with audio pitches."""
    tuning_midi = [parse_note_to_midi(t) for t in tuning]
    if len(tuning_midi) != 6:
        tuning_midi = [40, 45, 50, 55, 59, 64]

    def candidates(idx: int, n: RawNoteDetection) -> List[Tuple[int, int, float, float]]:
        if n.string_hint and n.fret_hint is not None:
            return [(n.string_hint, n.fret_hint, 0.98, 0.0)]

        out: List[Tuple[int, int, float, float]] = []
        hint = vision_hints.get(idx)
        for s_idx, open_midi in enumerate(tuning_midi):
            string_num = 6 - s_idx  # 6=low E, 1=high E
            fret = n.midi_pitch - open_midi
            if 0 <= fret <= 24:
                emit_cost, conf = _emission_energy(string_num, fret, hint)
                out.append((string_num, fret, conf, emit_cost))
        if not out:
            clamped_fret = max(0, min(24, n.midi_pitch - tuning_midi[5]))
            out.append((1, clamped_fret, 0.2, 4.0))
        return out

    all_cands = [candidates(i, n) for i, n in enumerate(notes)]
    if not all_cands:
        return []

    dp: List[List[Tuple[float, int]]] = [
        [(emit_cost, -1) for _s, _f, _conf, emit_cost in all_cands[0]]
    ]

    for i in range(1, len(notes)):
        dt_sec = notes[i].onset_sec - notes[i - 1].onset_sec
        layer: List[Tuple[float, int]] = []
        for s_cur, f_cur, _conf_cur, emit_cur in all_cands[i]:
            best_cost = math.inf
            best_prev = 0
            for prev_j, (s_prev, f_prev, _conf_prev, _emit_prev) in enumerate(all_cands[i - 1]):
                prev_cost = dp[i - 1][prev_j][0]
                trans = _transition_energy(s_prev, f_prev, s_cur, f_cur, dt_sec)
                cost = prev_cost + trans + emit_cur
                if cost < best_cost:
                    best_cost = cost
                    best_prev = prev_j
            layer.append((best_cost, best_prev))
        dp.append(layer)

    # Backtrack optimal Viterbi path
    last_idx = min(range(len(dp[-1])), key=lambda j: dp[-1][j][0])
    chosen: List[Tuple[int, int, float]] = []
    cur_idx = last_idx
    for i in range(len(notes) - 1, -1, -1):
        s, f, conf, _emit = all_cands[i][cur_idx]
        chosen.append((s, f, conf))
        cur_idx = dp[i][cur_idx][1]
    chosen.reverse()
    return chosen


def _quantize_duration(duration_beats: float) -> DurationValue:
    choices: List[Tuple[DurationValue, float]] = [
        (1, 4.0),
        (2, 2.0),
        (4, 1.0),
        (8, 0.5),
        (16, 0.25),
        (32, 0.125),
    ]
    return min(choices, key=lambda pair: abs(pair[1] - duration_beats))[0]


def fuse_to_score(
    title: str,
    notes: List[RawNoteDetection],
    beat_grid: BeatGridResult,
    vision_hints: Dict[int, OnsetVisionHint],
    tuning: List[str],
    calibration: Optional[NeckCalibration] = None,
) -> TranscriptionScorePayload:
    """Fuse audio detections, beat grid, and vision hints into a TranscriptionScorePayload."""
    bpm = round(beat_grid.bpm, 1) if beat_grid.bpm > 0 else 120.0
    ms_per_quarter = 60000.0 / bpm
    sec_per_quarter = 60.0 / bpm

    positions = solve_string_fret_positions(notes, tuning, vision_hints)
    measure_map: Dict[int, List[ScoreEvent]] = {}

    for idx, raw in enumerate(notes):
        string_num, fret, conf = positions[idx]
        prev = notes[idx - 1] if idx > 0 else None
        tags, bend_cents = classify_nuances(raw, prev, vision_hints.get(idx))

        start_ms = int(round(raw.onset_sec * 1000))
        end_ms = max(start_ms + 40, int(round(raw.offset_sec * 1000)))
        beat_pos = raw.onset_sec / sec_per_quarter
        measure_idx = int(beat_pos // 4)
        beat_offset = round(beat_pos - measure_idx * 4, 4)
        dur_beats = max(0.125, (raw.offset_sec - raw.onset_sec) / sec_per_quarter)
        duration = _quantize_duration(dur_beats)

        note_obj = ScoreNote(
            string=string_num,
            fret=fret,
            midiPitch=raw.midi_pitch,
            velocity=round(raw.velocity, 3),
            bendCents=bend_cents,
            techniques=tags,
            confidence=round(conf, 3),
        )

        # Group simultaneous onsets (within 35ms) into chords
        bucket = measure_map.setdefault(measure_idx, [])
        if bucket and abs(bucket[-1].startMs - start_ms) <= 35:
            bucket[-1].notes.append(note_obj)
        else:
            bucket.append(
                ScoreEvent(
                    id=f"m{measure_idx + 1}-e{len(bucket) + 1}",
                    beatOffset=beat_offset,
                    duration=duration,
                    startMs=start_ms,
                    endMs=end_ms,
                    notes=[note_obj],
                )
            )

    total_measures = max(measure_map.keys()) + 1 if measure_map else 1
    measures: List[ScoreMeasure] = []
    for m_idx in range(total_measures):
        time_sig = (
            beat_grid.time_signatures[m_idx]
            if m_idx < len(beat_grid.time_signatures)
            else (4, 4)
        )
        m_start_ms = int(round(m_idx * 4 * ms_per_quarter))
        m_end_ms = int(round((m_idx + 1) * 4 * ms_per_quarter))
        events = measure_map.get(m_idx, [])
        if not events:
            events = [
                ScoreEvent(
                    id=f"m{m_idx + 1}-rest",
                    beatOffset=0.0,
                    duration=1,
                    isRest=True,
                    startMs=m_start_ms,
                    endMs=m_end_ms,
                    notes=[],
                )
            ]
        measures.append(
            ScoreMeasure(
                index=m_idx,
                timeSignature=time_sig,
                bpm=bpm,
                startMs=m_start_ms,
                endMs=m_end_ms,
                events=events,
            )
        )

    return TranscriptionScorePayload(
        title=title,
        syncOffsetMs=0,
        tuning=tuning,
        neckCalibration=calibration,
        measures=measures,
    )
