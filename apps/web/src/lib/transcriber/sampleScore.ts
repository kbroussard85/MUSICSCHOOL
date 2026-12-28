import type { TranscriptionScorePayload } from './types';
import { fretToMidi, recalculateScoreTimings, STANDARD_TUNING_NAMES } from './scoreUtils';
import { scorePayloadToMusicXml } from './musicxml';

const n = (
  string: 1 | 2 | 3 | 4 | 5 | 6,
  fret: number,
  techniques: TranscriptionScorePayload['measures'][number]['events'][number]['notes'][number]['techniques'] = [],
  bendCents?: number
) => ({
  string,
  fret,
  midiPitch: fretToMidi(string, fret),
  velocity: 0.88,
  techniques,
  ...(bendCents ? { bendCents } : {}),
  confidence: 0.96,
});

const rawSampleScore: TranscriptionScorePayload = {
  title: 'Solo Study #1',
  syncOffsetMs: 0,
  tuning: [...STANDARD_TUNING_NAMES],
  neckCalibration: {
    nut: { x: 0.16, y: 0.44 },
    bridge: { x: 0.86, y: 0.56 },
    maxFret: 24,
  },
  measures: [
    {
      index: 0,
      timeSignature: [4, 4],
      bpm: 132,
      startMs: 0,
      endMs: 0,
      events: [
        { id: 'm1-e1', beatOffset: 0, duration: 8, startMs: 0, endMs: 0, notes: [n(3, 12, ['alt_pick'])] },
        { id: 'm1-e2', beatOffset: 0.5, duration: 8, startMs: 0, endMs: 0, notes: [n(3, 14, ['hammer_on'])] },
        { id: 'm1-e3', beatOffset: 1, duration: 8, startMs: 0, endMs: 0, notes: [n(2, 13, ['alt_pick'])] },
        { id: 'm1-e4', beatOffset: 1.5, duration: 8, startMs: 0, endMs: 0, notes: [n(2, 15, ['bend'], 200)] },
        { id: 'm1-e5', beatOffset: 2, duration: 4, startMs: 0, endMs: 0, notes: [n(1, 12, ['vibrato'])] },
        { id: 'm1-e6', beatOffset: 3, duration: 16, startMs: 0, endMs: 0, notes: [n(1, 15, ['alt_pick'])] },
        { id: 'm1-e7', beatOffset: 3.25, duration: 16, startMs: 0, endMs: 0, notes: [n(1, 12, ['pull_off'])] },
        { id: 'm1-e8', beatOffset: 3.5, duration: 16, startMs: 0, endMs: 0, notes: [n(2, 15, ['alt_pick'])] },
        { id: 'm1-e9', beatOffset: 3.75, duration: 16, startMs: 0, endMs: 0, notes: [n(2, 13, ['pull_off'])] },
      ],
    },
    {
      index: 1,
      timeSignature: [4, 4],
      bpm: 132,
      startMs: 0,
      endMs: 0,
      events: [
        { id: 'm2-e1', beatOffset: 0, duration: 8, startMs: 0, endMs: 0, notes: [n(3, 14, ['slide'])] },
        { id: 'm2-e2', beatOffset: 0.5, duration: 8, startMs: 0, endMs: 0, notes: [n(3, 17, ['hammer_on'])] },
        { id: 'm2-e3', beatOffset: 1, duration: 8, startMs: 0, endMs: 0, notes: [n(2, 17, ['sweep'])] },
        { id: 'm2-e4', beatOffset: 1.5, duration: 8, startMs: 0, endMs: 0, notes: [n(1, 17, ['sweep'])] },
        { id: 'm2-e5', beatOffset: 2, duration: 8, startMs: 0, endMs: 0, notes: [n(1, 20, ['tap'])] },
        { id: 'm2-e6', beatOffset: 2.5, duration: 8, startMs: 0, endMs: 0, notes: [n(1, 17, ['pull_off'])] },
        { id: 'm2-e7', beatOffset: 3, duration: 4, startMs: 0, endMs: 0, notes: [n(1, 15, ['bend', 'vibrato'], 100)] },
      ],
    },
    {
      index: 2,
      timeSignature: [7, 8],
      bpm: 132,
      startMs: 0,
      endMs: 0,
      events: [
        { id: 'm3-e1', beatOffset: 0, duration: 8, startMs: 0, endMs: 0, notes: [n(6, 5, ['alt_pick']), n(5, 7, ['alt_pick'])] },
        { id: 'm3-e2', beatOffset: 0.5, duration: 8, startMs: 0, endMs: 0, notes: [n(6, 5, ['alt_pick'])] },
        { id: 'm3-e3', beatOffset: 1, duration: 8, startMs: 0, endMs: 0, notes: [n(5, 7, ['hammer_on'])] },
        { id: 'm3-e4', beatOffset: 1.5, duration: 8, startMs: 0, endMs: 0, notes: [n(4, 7, ['slide'])] },
        { id: 'm3-e5', beatOffset: 2, duration: 8, startMs: 0, endMs: 0, notes: [n(4, 9, ['alt_pick'])] },
        { id: 'm3-e6', beatOffset: 2.5, duration: 8, startMs: 0, endMs: 0, notes: [n(3, 7, ['alt_pick'])] },
        { id: 'm3-e7', beatOffset: 3, duration: 8, startMs: 0, endMs: 0, notes: [n(3, 9, ['vibrato'])] },
      ],
    },
    {
      index: 3,
      timeSignature: [4, 4],
      bpm: 132,
      startMs: 0,
      endMs: 0,
      events: [
        { id: 'm4-e1', beatOffset: 0, duration: 16, startMs: 0, endMs: 0, notes: [n(1, 17, ['tap'])] },
        { id: 'm4-e2', beatOffset: 0.25, duration: 16, startMs: 0, endMs: 0, notes: [n(1, 12, ['pull_off'])] },
        { id: 'm4-e3', beatOffset: 0.5, duration: 16, startMs: 0, endMs: 0, notes: [n(1, 15, ['hammer_on'])] },
        { id: 'm4-e4', beatOffset: 0.75, duration: 16, startMs: 0, endMs: 0, notes: [n(1, 12, ['pull_off'])] },
        { id: 'm4-e5', beatOffset: 1, duration: 4, startMs: 0, endMs: 0, notes: [n(2, 15, ['bend'], 200)] },
        { id: 'm4-e6', beatOffset: 2, duration: 2, startMs: 0, endMs: 0, notes: [n(1, 17, ['vibrato'])] },
      ],
    },
  ],
};

export const SAMPLE_TRANSCRIPTION_SCORE: TranscriptionScorePayload =
  recalculateScoreTimings(rawSampleScore);

export const SAMPLE_TRANSCRIPTION_MUSICXML: string =
  scorePayloadToMusicXml(SAMPLE_TRANSCRIPTION_SCORE);
