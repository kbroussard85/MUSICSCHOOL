import type { DurationValue, ScoreNote, TranscriptionScorePayload } from './types';
import { durationToQuarterBeats, parseTuningToMidi } from './scoreUtils';

const DIVISIONS_PER_QUARTER = 480;

const DURATION_TO_XML_TYPE: Record<DurationValue, string> = {
  1: 'whole',
  2: 'half',
  4: 'quarter',
  8: 'eighth',
  16: '16th',
  32: '32nd',
};

const SEMITONE_TO_STEP_ALTER: ReadonlyArray<{ step: string; alter: number }> = [
  { step: 'C', alter: 0 },
  { step: 'C', alter: 1 },
  { step: 'D', alter: 0 },
  { step: 'D', alter: 1 },
  { step: 'E', alter: 0 },
  { step: 'F', alter: 0 },
  { step: 'F', alter: 1 },
  { step: 'G', alter: 0 },
  { step: 'G', alter: 1 },
  { step: 'A', alter: 0 },
  { step: 'A', alter: 1 },
  { step: 'B', alter: 0 },
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function midiToPitchParts(midi: number): { step: string; alter: number; octave: number } {
  const clamped = Math.max(0, Math.min(127, Math.round(midi)));
  const octave = Math.floor(clamped / 12) - 1;
  const info = SEMITONE_TO_STEP_ALTER[clamped % 12];
  return { step: info.step, alter: info.alter, octave };
}

function buildNotationsXml(note: ScoreNote): string {
  const techParts: string[] = [
    `<string>${note.string}</string>`,
    `<fret>${Math.max(0, Math.min(24, Math.round(note.fret)))}</fret>`,
  ];

  if (note.techniques.includes('bend')) {
    const semitones = note.bendCents ? note.bendCents / 100 : 2;
    techParts.push(`<bend><bend-alter>${semitones.toFixed(1)}</bend-alter></bend>`);
  }
  if (note.techniques.includes('hammer_on')) {
    techParts.push('<hammer-on type="start" number="1">H</hammer-on>');
  }
  if (note.techniques.includes('pull_off')) {
    techParts.push('<pull-off type="start" number="1">P</pull-off>');
  }
  if (note.techniques.includes('tap')) {
    techParts.push('<tap/>');
  }

  const ornaments: string[] = [];
  if (note.techniques.includes('vibrato')) {
    ornaments.push('<wavy-line type="start" number="1"/>');
  }

  const articulations: string[] = [];
  if (note.techniques.includes('slide')) {
    techParts.push('<slide type="start" number="1"/>');
  }

  const blocks: string[] = [`<technical>${techParts.join('')}</technical>`];
  if (ornaments.length > 0) {
    blocks.push(`<ornaments>${ornaments.join('')}</ornaments>`);
  }
  if (articulations.length > 0) {
    blocks.push(`<articulations>${articulations.join('')}</articulations>`);
  }

  return `<notations>${blocks.join('')}</notations>`;
}

export function scorePayloadToMusicXml(score: TranscriptionScorePayload): string {
  const tuningMidi = parseTuningToMidi(score.tuning);
  const title = escapeXml(score.title || 'Untitled Transcription');

  const staffTuningLines = tuningMidi.map((midi, idx) => {
    const { step, alter, octave } = midiToPitchParts(midi);
    const alterXml = alter !== 0 ? `<tuning-alter>${alter}</tuning-alter>` : '';
    return `          <staff-tuning line="${idx + 1}"><tuning-step>${step}</tuning-step>${alterXml}<tuning-octave>${octave}</tuning-octave></staff-tuning>`;
  });

  const measureBlocks = score.measures.map((measure, idx) => {
    const [beats, beatType] = measure.timeSignature;
    const isFirst = idx === 0;
    const prevMeasure = idx > 0 ? score.measures[idx - 1] : null;
    const timeChanged =
      !prevMeasure ||
      prevMeasure.timeSignature[0] !== beats ||
      prevMeasure.timeSignature[1] !== beatType;
    const tempoChanged = !prevMeasure || prevMeasure.bpm !== measure.bpm;

    const lines: string[] = [`    <measure number="${measure.index + 1}">`];

    if (isFirst || timeChanged) {
      lines.push('      <attributes>');
      if (isFirst) {
        lines.push(`        <divisions>${DIVISIONS_PER_QUARTER}</divisions>`);
        lines.push('        <key><fifths>0</fifths></key>');
      }
      lines.push(`        <time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>`);
      if (isFirst) {
        lines.push('        <clef><sign>TAB</sign><line>5</line></clef>');
        lines.push('        <staff-details>');
        lines.push('          <staff-lines>6</staff-lines>');
        lines.push(...staffTuningLines);
        lines.push('        </staff-details>');
      }
      lines.push('      </attributes>');
    }

    if (tempoChanged) {
      lines.push(`      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(measure.bpm)}</per-minute></metronome></direction-type><sound tempo="${Math.round(measure.bpm)}"/></direction>`);
    }

    for (const event of measure.events) {
      const xmlDur = Math.max(
        1,
        Math.round(durationToQuarterBeats(event.duration, Boolean(event.dotted)) * DIVISIONS_PER_QUARTER)
      );
      const xmlType = DURATION_TO_XML_TYPE[event.duration] ?? 'quarter';
      const dotXml = event.dotted ? '<dot/>' : '';

      if (event.isRest || event.notes.length === 0) {
        lines.push(
          `      <note><rest/><duration>${xmlDur}</duration><type>${xmlType}</type>${dotXml}</note>`
        );
        continue;
      }

      event.notes.forEach((note, noteIdx) => {
        const { step, alter, octave } = midiToPitchParts(note.midiPitch);
        const chordXml = noteIdx > 0 ? '<chord/>' : '';
        const alterXml = alter !== 0 ? `<alter>${alter}</alter>` : '';
        lines.push(
          `      <note>${chordXml}<pitch><step>${step}</step>${alterXml}<octave>${octave}</octave></pitch><duration>${xmlDur}</duration><type>${xmlType}</type>${dotXml}${buildNotationsXml(note)}</note>`
        );
      });
    }

    lines.push('    </measure>');
    return lines.join('\n');
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work>
    <work-title>${title}</work-title>
  </work>
  <part-list>
    <score-part id="P1">
      <part-name>Lead Guitar</part-name>
      <score-instrument id="P1-I1">
        <instrument-name>Electric Guitar (Distortion)</instrument-name>
      </score-instrument>
      <midi-instrument id="P1-I1">
        <midi-channel>1</midi-channel>
        <midi-program>30</midi-program>
      </midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
${measureBlocks.join('\n')}
  </part>
</score-partwise>`;
}
