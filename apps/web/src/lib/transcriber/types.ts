export type TechniqueTag =
  | 'bend'
  | 'vibrato'
  | 'hammer_on'
  | 'pull_off'
  | 'tap'
  | 'sweep'
  | 'slide'
  | 'alt_pick';

export type DurationValue = 1 | 2 | 4 | 8 | 16 | 32; // whole .. 32nd

export type GuitarStringNumber = 1 | 2 | 3 | 4 | 5 | 6; // 1 = high E, 6 = low E

export type TranscriptionStatusValue = 'QUEUED' | 'PROCESSING' | 'READY' | 'FAILED';

export interface NeckPoint {
  x: number; // normalized 0..1 relative to video frame width
  y: number; // normalized 0..1 relative to video frame height
}

export interface NeckCalibration {
  nut: NeckPoint;
  bridge: NeckPoint;
  maxFret: number; // default 24
}

export interface ScoreNote {
  string: GuitarStringNumber;
  fret: number; // 0..24
  midiPitch: number;
  velocity: number; // 0..1
  bendCents?: number; // e.g. 100 (half step) or 200 (whole step)
  techniques: TechniqueTag[];
  confidence?: number; // 0..1 from fusion engine
}

export interface ScoreEvent {
  id: string;
  beatOffset: number; // 0-indexed offset inside measure in quarter-note beats
  duration: DurationValue;
  dotted?: boolean;
  isRest?: boolean;
  startMs: number;
  endMs: number;
  notes: ScoreNote[];
}

export interface ScoreMeasure {
  index: number;
  timeSignature: [number, number]; // e.g. [4, 4], [7, 8], [5, 4]
  bpm: number;
  startMs: number;
  endMs: number;
  events: ScoreEvent[];
}

export interface TabReferenceInfo {
  query: string;
  source: string;
  matchedTitle: string;
  matchedArtist?: string;
  referenceUrl?: string;
  trackCount?: number;
  tracks?: string[];
}

export interface TranscriptionScorePayload {
  title: string;
  syncOffsetMs: number;
  tuning: string[]; // 6 entries low -> high: ["E2","A2","D3","G3","B3","E4"]
  neckCalibration?: NeckCalibration | null;
  referenceInfo?: TabReferenceInfo | null;
  measures: ScoreMeasure[];
}

export interface TranscriptionRecordDTO {
  id: string;
  title: string;
  sourceType: 'youtube' | 'local' | 'sample';
  sourceUrl: string | null;
  youtubeVideoId: string | null;
  workerJobId: string | null;
  status: TranscriptionStatusValue;
  progress: number;
  stageMessage: string | null;
  errorMessage: string | null;
  syncOffsetMs: number;
  tuning: string;
  neckCalibration: NeckCalibration | null;
  scoreJson: TranscriptionScorePayload | null;
  musicXml: string | null;
  ownerUserId: string;
  vaultSongId: string | null;
  createdAt: string;
  updatedAt: string;
}
