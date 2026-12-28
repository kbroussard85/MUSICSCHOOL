"""Pure-stdlib MusicXML 3.1 exporter mirroring apps/web/src/lib/transcriber/musicxml.ts."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from typing import Dict, List, Tuple

from schemas import TranscriptionScorePayload

DIVISIONS_PER_QUARTER = 480

DURATION_TO_XML_TYPE: Dict[int, str] = {
    1: "whole",
    2: "half",
    4: "quarter",
    8: "eighth",
    16: "16th",
    32: "32nd",
}

NOTE_TO_SEMITONE: Dict[str, int] = {
    "C": 0, "C#": 1, "DB": 1,
    "D": 2, "D#": 3, "EB": 3,
    "E": 4,
    "F": 5, "F#": 6, "GB": 6,
    "G": 7, "G#": 8, "AB": 8,
    "A": 9, "A#": 10, "BB": 10,
    "B": 11,
}

SEMITONE_TO_STEP_ALTER: List[Tuple[str, int]] = [
    ("C", 0), ("C", 1), ("D", 0), ("D", 1),
    ("E", 0), ("F", 0), ("F", 1), ("G", 0),
    ("G", 1), ("A", 0), ("A", 1), ("B", 0),
]


def parse_note_to_midi(name: str) -> int:
    cleaned = name.strip()
    if len(cleaned) < 2:
        return 40
    octave_str = cleaned[-1]
    if len(cleaned) >= 3 and cleaned[-2] == "-":
        octave_str = cleaned[-2:]
        pitch_part = cleaned[:-2].upper()
    else:
        pitch_part = cleaned[:-1].upper()
    try:
        octave = int(octave_str)
    except ValueError:
        return 40
    semitone = NOTE_TO_SEMITONE.get(pitch_part, 4)
    return (octave + 1) * 12 + semitone


def midi_to_pitch_parts(midi: int) -> Tuple[str, int, int]:
    clamped = max(0, min(127, int(round(midi))))
    octave = (clamped // 12) - 1
    step, alter = SEMITONE_TO_STEP_ALTER[clamped % 12]
    return step, alter, octave


def score_to_musicxml(score: TranscriptionScorePayload) -> str:
    root = ET.Element("score-partwise", {"version": "3.1"})
    work = ET.SubElement(root, "work")
    ET.SubElement(work, "work-title").text = score.title or "Untitled Transcription"

    part_list = ET.SubElement(root, "part-list")
    score_part = ET.SubElement(part_list, "score-part", {"id": "P1"})
    ET.SubElement(score_part, "part-name").text = "Lead Guitar"
    score_inst = ET.SubElement(score_part, "score-instrument", {"id": "P1-I1"})
    ET.SubElement(score_inst, "instrument-name").text = "Electric Guitar (Distortion)"
    midi_inst = ET.SubElement(score_part, "midi-instrument", {"id": "P1-I1"})
    ET.SubElement(midi_inst, "midi-channel").text = "1"
    ET.SubElement(midi_inst, "midi-program").text = "30"

    part = ET.SubElement(root, "part", {"id": "P1"})
    tuning_midi = [parse_note_to_midi(t) for t in score.tuning]
    if len(tuning_midi) != 6:
        tuning_midi = [40, 45, 50, 55, 59, 64]

    prev_sig = None
    prev_bpm = None

    for idx, measure in enumerate(score.measures):
        m_el = ET.SubElement(part, "measure", {"number": str(measure.index + 1)})
        beats, beat_type = measure.timeSignature

        if idx == 0 or prev_sig != (beats, beat_type):
            attrs = ET.SubElement(m_el, "attributes")
            if idx == 0:
                ET.SubElement(attrs, "divisions").text = str(DIVISIONS_PER_QUARTER)
                key = ET.SubElement(attrs, "key")
                ET.SubElement(key, "fifths").text = "0"
            time_el = ET.SubElement(attrs, "time")
            ET.SubElement(time_el, "beats").text = str(beats)
            ET.SubElement(time_el, "beat-type").text = str(beat_type)
            if idx == 0:
                clef = ET.SubElement(attrs, "clef")
                ET.SubElement(clef, "sign").text = "TAB"
                ET.SubElement(clef, "line").text = "5"
                staff_details = ET.SubElement(attrs, "staff-details")
                ET.SubElement(staff_details, "staff-lines").text = "6"
                for line_idx, midi in enumerate(tuning_midi):
                    step, alter, octave = midi_to_pitch_parts(midi)
                    st = ET.SubElement(
                        staff_details, "staff-tuning", {"line": str(line_idx + 1)}
                    )
                    ET.SubElement(st, "tuning-step").text = step
                    if alter:
                        ET.SubElement(st, "tuning-alter").text = str(alter)
                    ET.SubElement(st, "tuning-octave").text = str(octave)
            prev_sig = (beats, beat_type)

        bpm_int = int(round(measure.bpm))
        if prev_bpm != bpm_int:
            direction = ET.SubElement(m_el, "direction", {"placement": "above"})
            dtype = ET.SubElement(direction, "direction-type")
            metro = ET.SubElement(dtype, "metronome")
            ET.SubElement(metro, "beat-unit").text = "quarter"
            ET.SubElement(metro, "per-minute").text = str(bpm_int)
            ET.SubElement(direction, "sound", {"tempo": str(bpm_int)})
            prev_bpm = bpm_int

        for ev in measure.events:
            quarter_beats = (4.0 / ev.duration) * (1.5 if ev.dotted else 1.0)
            xml_dur = max(1, int(round(quarter_beats * DIVISIONS_PER_QUARTER)))
            xml_type = DURATION_TO_XML_TYPE.get(ev.duration, "quarter")

            if ev.isRest or not ev.notes:
                note_el = ET.SubElement(m_el, "note")
                ET.SubElement(note_el, "rest")
                ET.SubElement(note_el, "duration").text = str(xml_dur)
                ET.SubElement(note_el, "type").text = xml_type
                if ev.dotted:
                    ET.SubElement(note_el, "dot")
                continue

            for note_idx, note in enumerate(ev.notes):
                note_el = ET.SubElement(m_el, "note")
                if note_idx > 0:
                    ET.SubElement(note_el, "chord")
                step, alter, octave = midi_to_pitch_parts(note.midiPitch)
                pitch = ET.SubElement(note_el, "pitch")
                ET.SubElement(pitch, "step").text = step
                if alter:
                    ET.SubElement(pitch, "alter").text = str(alter)
                ET.SubElement(pitch, "octave").text = str(octave)
                ET.SubElement(note_el, "duration").text = str(xml_dur)
                ET.SubElement(note_el, "type").text = xml_type
                if ev.dotted:
                    ET.SubElement(note_el, "dot")

                notations = ET.SubElement(note_el, "notations")
                technical = ET.SubElement(notations, "technical")
                ET.SubElement(technical, "string").text = str(note.string)
                ET.SubElement(technical, "fret").text = str(max(0, min(24, note.fret)))

                if "bend" in note.techniques:
                    bend = ET.SubElement(technical, "bend")
                    semitones = (note.bendCents / 100.0) if note.bendCents else 2.0
                    ET.SubElement(bend, "bend-alter").text = f"{semitones:.1f}"
                if "hammer_on" in note.techniques:
                    ET.SubElement(
                        technical, "hammer-on", {"type": "start", "number": "1"}
                    ).text = "H"
                if "pull_off" in note.techniques:
                    ET.SubElement(
                        technical, "pull-off", {"type": "start", "number": "1"}
                    ).text = "P"
                if "tap" in note.techniques:
                    ET.SubElement(technical, "tap")
                if "slide" in note.techniques:
                    ET.SubElement(technical, "slide", {"type": "start", "number": "1"})
                if "vibrato" in note.techniques:
                    ornaments = ET.SubElement(notations, "ornaments")
                    ET.SubElement(ornaments, "wavy-line", {"type": "start", "number": "1"})

    ET.indent(root, space="  ")
    xml_body = ET.tostring(root, encoding="unicode")
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" '
        '"http://www.musicxml.org/dtds/partwise.dtd">\n'
        + xml_body
    )
