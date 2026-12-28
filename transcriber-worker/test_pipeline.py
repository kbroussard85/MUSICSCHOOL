"""Standalone verification script for vision math, nuance rules, DP solver, and MusicXML export."""

from __future__ import annotations

import math
import xml.etree.ElementTree as ET

from audio_pipeline import BeatGridResult, RawNoteDetection
from fusion import (
    classify_nuances,
    detect_bend_cents,
    detect_vibrato,
    fuse_to_score,
    solve_string_fret_positions,
)
from musicxml_export import score_to_musicxml
from schemas import NeckCalibration, NeckPoint
from vision_pipeline import (
    OnsetVisionHint,
    classify_picking_hand,
    map_to_neck_frame,
    project_to_fret,
)


def main() -> None:
    cal = NeckCalibration(
        nut=NeckPoint(x=0.1, y=0.5),
        bridge=NeckPoint(x=0.9, y=0.5),
        maxFret=24,
    )

    # 1. Logarithmic fret projection (fret 12 sits near halfway along full scale length)
    f0, d0 = project_to_fret(NeckPoint(x=0.1, y=0.5), cal)
    assert f0 == 0 and d0 < 1e-6, (f0, d0)

    ratio_12 = (1.0 - 2.0 ** (-12 / 12.0)) / (1.0 - 2.0 ** (-24 / 12.0))
    f12, _ = project_to_fret(NeckPoint(x=0.1 + 0.8 * ratio_12, y=0.5), cal)
    assert f12 == 12, f"Expected fret 12, got {f12}"

    # 2. Bend detection (~200 cents rise)
    bend_contour = [0.0, 2.0, -1.0, 35.0, 90.0, 145.0, 198.0, 202.0]
    bend = detect_bend_cents(bend_contour)
    assert bend is not None and 190 <= bend <= 215, f"Unexpected bend: {bend}"

    # 3. Vibrato detection (~5.5 Hz modulation, >= 25 cents p2p)
    hop = 0.0116
    vib_contour = [28.0 * math.sin(2.0 * math.pi * 5.5 * i * hop) for i in range(48)]
    assert detect_vibrato(vib_contour, hop_sec=hop), "Expected vibrato detection"

    # 4. Picking-hand tap vs sweep detection
    tap_tag = classify_picking_hand([(0.0, NeckPoint(x=0.5, y=0.52))], cal)
    assert tap_tag == "tap", f"Expected tap, got {tap_tag}"

    sweep_traj = [
        (0.00, NeckPoint(x=0.93, y=0.40)),
        (0.03, NeckPoint(x=0.94, y=0.45)),
        (0.06, NeckPoint(x=0.95, y=0.50)),
        (0.09, NeckPoint(x=0.96, y=0.56)),
    ]
    sweep_tag = classify_picking_hand(sweep_traj, cal)
    assert sweep_tag == "sweep", f"Expected sweep, got {sweep_tag}"

    # 5. Full fusion + legato rule + MusicXML validity
    n1 = RawNoteDetection(
        onset_sec=0.0, offset_sec=0.25, midi_pitch=67, velocity=0.9,
        onset_strength=0.85, f0_contour_cents=[0.0] * 10,
    )
    n2 = RawNoteDetection(
        onset_sec=0.26, offset_sec=0.65, midi_pitch=69, velocity=0.75,
        onset_strength=0.22, f0_contour_cents=bend_contour,
    )
    tags, b_cents = classify_nuances(n2, n1, OnsetVisionHint(onset_sec=0.26, fret_zone=12, fret_confidence=0.9, picking_tag="alt_pick"))
    assert "hammer_on" in tags and "bend" in tags and b_cents is not None, (tags, b_cents)

    score = fuse_to_score(
        title="Worker Self-Test Study",
        notes=[n1, n2],
        beat_grid=BeatGridResult(bpm=132.0, beat_times_sec=[0.0, 0.454, 0.909], downbeat_indices=[0], time_signatures=[(4, 4)]),
        vision_hints={
            0: OnsetVisionHint(onset_sec=0.0, fret_zone=12, fret_confidence=0.9, picking_tag="alt_pick"),
            1: OnsetVisionHint(onset_sec=0.26, fret_zone=12, fret_confidence=0.9, picking_tag="tap"),
        },
        tuning=["E2", "A2", "D3", "G3", "B3", "E4"],
        calibration=cal,
    )
    xml_out = score_to_musicxml(score)
    ET.fromstring(xml_out.split("\n", 2)[2])  # Parse XML root after DOCTYPE
    assert "<sign>TAB</sign>" in xml_out and "<bend-alter>" in xml_out

    # 6. 80 Hz - 5 kHz bandpass filter test on synthetic mixed WAV
    import tempfile
    from pathlib import Path
    import numpy as np
    import soundfile as sf
    from audio_pipeline import apply_guitar_bandpass

    sr = 44100
    t = np.linspace(0.0, 0.5, int(sr * 0.5), endpoint=False)
    rumble = 0.5 * np.sin(2.0 * np.pi * 40.0 * t)
    guitar_tone = 0.5 * np.sin(2.0 * np.pi * 440.0 * t)
    hiss = 0.5 * np.sin(2.0 * np.pi * 9000.0 * t)
    mixed = (rumble + guitar_tone + hiss).astype(np.float32) * 0.3

    with tempfile.TemporaryDirectory() as tmp:
        in_wav = Path(tmp) / "mixed.wav"
        sf.write(str(in_wav), mixed, sr)
        out_wav = apply_guitar_bandpass(in_wav, Path(tmp), low_hz=80.0, high_hz=5000.0)
        filt, _ = sf.read(str(out_wav))
        spec = np.abs(np.fft.rfft(filt))
        freqs = np.fft.rfftfreq(len(filt), 1.0 / sr)
        amp_40 = float(spec[np.argmin(np.abs(freqs - 40.0))])
        amp_440 = float(spec[np.argmin(np.abs(freqs - 440.0))])
        amp_9000 = float(spec[np.argmin(np.abs(freqs - 9000.0))])
        assert amp_440 > amp_40 * 5.0 and amp_440 > amp_9000 * 5.0, (amp_40, amp_440, amp_9000)

    # 7. Neck-frame (xi, eta) signed perpendicular mapping
    xi0, eta0, fret0 = map_to_neck_frame(NeckPoint(x=0.1, y=0.5), cal)
    assert xi0 == 0.0 and abs(eta0) < 1e-6 and fret0 == 0
    _xi_up, eta_up, _ = map_to_neck_frame(NeckPoint(x=0.4, y=0.45), cal)
    _xi_dn, eta_dn, _ = map_to_neck_frame(NeckPoint(x=0.4, y=0.55), cal)
    assert eta_up * eta_dn < 0, f"Expected opposite eta signs, got {eta_up}, {eta_dn}"

    # 8. Vision disambiguation for identical pitch MIDI 64 (E4)
    tuning = ["E2", "A2", "D3", "G3", "B3", "E4"]
    e4 = [RawNoteDetection(onset_sec=0.0, offset_sec=0.5, midi_pitch=64, velocity=0.9, onset_strength=0.8)]
    s9, f9, _ = solve_string_fret_positions(e4, tuning, {0: OnsetVisionHint(0.0, fret_zone=9, fret_min=8, fret_max=11, fret_confidence=0.9)})[0]
    assert (s9, f9) == (3, 9), f"Expected (3, 9), got {(s9, f9)}"
    s5, f5, _ = solve_string_fret_positions(e4, tuning, {0: OnsetVisionHint(0.0, fret_zone=5, fret_min=4, fret_max=7, fret_confidence=0.9)})[0]
    assert (s5, f5) == (2, 5), f"Expected (2, 5), got {(s5, f5)}"
    s0, f0_res, _ = solve_string_fret_positions(e4, tuning, {0: OnsetVisionHint(0.0, fret_zone=0, fret_min=0, fret_max=3, fret_confidence=0.9)})[0]
    assert (s0, f0_res) == (1, 0), f"Expected (1, 0), got {(s0, f0_res)}"

    # 9. Biomechanical Viterbi: fast 16th-note run stays near fret 12 & chord notes stay on distinct strings
    fast_run = [
        RawNoteDetection(onset_sec=0.00, offset_sec=0.10, midi_pitch=76, velocity=0.9, onset_strength=0.8),  # E5 (1/12)
        RawNoteDetection(onset_sec=0.11, offset_sec=0.21, midi_pitch=74, velocity=0.9, onset_strength=0.8),  # D5 (2/15 or 1/10)
        RawNoteDetection(onset_sec=0.22, offset_sec=0.32, midi_pitch=72, velocity=0.9, onset_strength=0.8),  # C5 (2/13 or 3/17)
        RawNoteDetection(onset_sec=0.33, offset_sec=0.43, midi_pitch=71, velocity=0.9, onset_strength=0.8),  # B4 (2/12)
    ]
    run_hints = {
        i: OnsetVisionHint(fast_run[i].onset_sec, fret_zone=12, fret_min=11, fret_max=15, fret_confidence=0.9)
        for i in range(len(fast_run))
    }
    run_pos = solve_string_fret_positions(fast_run, tuning, run_hints)
    assert all(10 <= f <= 17 for _s, f, _c in run_pos), f"Run jumped unexpectedly: {run_pos}"

    chord_pair = [
        RawNoteDetection(onset_sec=1.00, offset_sec=1.50, midi_pitch=57, velocity=0.9, onset_strength=0.9),  # A3
        RawNoteDetection(onset_sec=1.01, offset_sec=1.50, midi_pitch=64, velocity=0.9, onset_strength=0.9),  # E4
    ]
    chord_pos = solve_string_fret_positions(chord_pair, tuning, {})
    assert chord_pos[0][0] != chord_pos[1][0], f"Chord assigned same string: {chord_pos}"
    assert abs(chord_pos[0][1] - chord_pos[1][1]) <= 5 or 0 in (chord_pos[0][1], chord_pos[1][1]), f"Unplayable chord span: {chord_pos}"

    print("PASS: (xi, eta) mapping, multi-finger Viterbi disambiguation, bend/vibrato/legato/tap/sweep rules, bandpass filter, MusicXML export")


if __name__ == "__main__":
    main()
