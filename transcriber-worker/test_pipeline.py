"""Standalone verification script for vision math, nuance rules, DP solver, and MusicXML export."""

from __future__ import annotations

import math
import xml.etree.ElementTree as ET

from audio_pipeline import BeatGridResult, RawNoteDetection
from fusion import classify_nuances, detect_bend_cents, detect_vibrato, fuse_to_score
from musicxml_export import score_to_musicxml
from schemas import NeckCalibration, NeckPoint
from vision_pipeline import OnsetVisionHint, classify_picking_hand, project_to_fret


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
    print("PASS: vision fret projection, bend/vibrato/legato/tap/sweep rules, DP solver, MusicXML export")


if __name__ == "__main__":
    main()
