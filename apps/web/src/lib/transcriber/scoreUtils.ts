import type {
  DurationValue,
  GuitarStringNumber,
  ScoreEvent,
  ScoreMeasure,
  ScoreNote,
  TechniqueTag,
  TranscriptionScorePayload,
} from './types';

// Standard guitar tuning low E (string 6) -> high E (string 1)
export const STANDARD_TUNING_NAMES = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] as const;
export const STANDARD_TUNING_MIDI: readonly number[] = [40, 45, 50, 55, 59, 64];

const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  F: 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
};

export function parseNoteNameToMidi(name: string): number | null {
  const match = /^([A-Ga-g][#bB]?)(-?\d)$/.exec(name.trim());
  if (!match) return null;
  const pitch = NOTE_SEMITONES[match[1].toUpperCase()];
  const octave = Number(match[2]);
  if (pitch === undefined || Number.isNaN(octave)) return null;
  return (octave + 1) * 12 + pitch;
}

export function parseTuningToMidi(tuning?: string[] | string): number[] {
  const parts = Array.isArray(tuning)
    ? tuning
    : typeof tuning === 'string'
    ? tuning.trim().split(/\s+/)
    : [];

  if (parts.length !== 6) return [...STANDARD_TUNING_MIDI];
  const parsed = parts.map(parseNoteNameToMidi);
  if (parsed.some((v) => v === null)) return [...STANDARD_TUNING_MIDI];
  return parsed as number[];
}

export function getStringOpenMidi(
  stringNum: GuitarStringNumber,
  tuningMidi: readonly number[] = STANDARD_TUNING_MIDI
): number {
  // string 6 -> index 0 (low E), string 1 -> index 5 (high E)
  const idx = 6 - stringNum;
  return tuningMidi[idx] ?? STANDARD_TUNING_MIDI[idx] ?? 40;
}

export function fretToMidi(
  stringNum: GuitarStringNumber,
  fret: number,
  tuningMidi: readonly number[] = STANDARD_TUNING_MIDI
): number {
  return getStringOpenMidi(stringNum, tuningMidi) + Math.max(0, Math.min(24, fret));
}

export function swapStringPreservePitch(
  note: ScoreNote,
  targetString: GuitarStringNumber,
  tuningMidi: readonly number[] = STANDARD_TUNING_MIDI
): ScoreNote | null {
  if (targetString < 1 || targetString > 6) return null;
  const nextFret = note.midiPitch - getStringOpenMidi(targetString, tuningMidi);
  if (nextFret < 0 || nextFret > 24) return null;
  return {
    ...note,
    string: targetString,
    fret: nextFret,
  };
}

export const DURATION_ORDER: readonly DurationValue[] = [1, 2, 4, 8, 16, 32];

export const DURATION_LABELS: Record<DurationValue, string> = {
  1: '1/1',
  2: '1/2',
  4: '1/4',
  8: '1/8',
  16: '1/16',
  32: '1/32',
};

export function durationToQuarterBeats(duration: DurationValue, dotted = false): number {
  const base = 4 / duration;
  return dotted ? base * 1.5 : base;
}

export function stepDuration(duration: DurationValue, delta: -1 | 1): DurationValue {
  const idx = DURATION_ORDER.indexOf(duration);
  if (idx === -1) return 4;
  const nextIdx = Math.max(0, Math.min(DURATION_ORDER.length - 1, idx + delta));
  return DURATION_ORDER[nextIdx];
}

export function recalculateMeasureTiming(measure: ScoreMeasure): ScoreMeasure {
  const msPerQuarter = 60000 / Math.max(20, measure.bpm || 120);
  let cursorBeat = 0;

  const events: ScoreEvent[] = measure.events.map((ev) => {
    const beats = durationToQuarterBeats(ev.duration, ev.dotted);
    const startMs = Math.round(measure.startMs + cursorBeat * msPerQuarter);
    const endMs = Math.round(startMs + beats * msPerQuarter);
    const updated: ScoreEvent = {
      ...ev,
      beatOffset: Number(cursorBeat.toFixed(4)),
      startMs,
      endMs,
    };
    cursorBeat += beats;
    return updated;
  });

  const expectedBeats = (measure.timeSignature[0] * 4) / Math.max(1, measure.timeSignature[1]);
  const totalBeats = Math.max(expectedBeats, cursorBeat);
  const endMs = Math.round(measure.startMs + totalBeats * msPerQuarter);

  return {
    ...measure,
    events,
    endMs,
  };
}

export function recalculateScoreTimings(
  score: TranscriptionScorePayload
): TranscriptionScorePayload {
  let cursorMs = score.measures[0]?.startMs ?? 0;
  const measures: ScoreMeasure[] = score.measures.map((m, index) => {
    const anchored = recalculateMeasureTiming({
      ...m,
      index,
      startMs: cursorMs,
    });
    cursorMs = anchored.endMs;
    return anchored;
  });
  return { ...score, measures };
}

export function getSubdivisionLabel(beatOffset: number): string {
  const beatNumber = Math.floor(beatOffset + 0.0001) + 1;
  const frac = beatOffset - Math.floor(beatOffset + 0.0001);
  if (frac < 0.08 || frac > 0.92) return String(beatNumber);
  if (Math.abs(frac - 0.25) < 0.09) return 'e';
  if (Math.abs(frac - 0.5) < 0.09) return '&';
  if (Math.abs(frac - 0.75) < 0.09) return 'a';
  return '·';
}

export function toggleTechnique(
  techniques: readonly TechniqueTag[],
  tag: TechniqueTag
): TechniqueTag[] {
  const has = techniques.includes(tag);
  if (has) {
    return techniques.filter((t) => t !== tag);
  }
  const filtered =
    tag === 'hammer_on'
      ? techniques.filter((t) => t !== 'pull_off')
      : tag === 'pull_off'
      ? techniques.filter((t) => t !== 'hammer_on')
      : [...techniques];
  return [...filtered, tag];
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.replace('/', '').trim() || null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
      if (embedIdx >= 0 && parts[embedIdx + 1]) return parts[embedIdx + 1];
    }
    return null;
  } catch {
    return null;
  }
}

export function formatMsClock(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((safe % 1000) / 100);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export function computeLogFretNormalized(fret: number, maxFret = 24): number {
  const safeFret = Math.max(0, Math.min(maxFret, fret));
  const maxRatio = 1 - Math.pow(2, -maxFret / 12);
  const ratio = 1 - Math.pow(2, -safeFret / 12);
  return ratio / maxRatio;
}
