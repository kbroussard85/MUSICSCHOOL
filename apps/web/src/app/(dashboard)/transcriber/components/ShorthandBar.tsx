'use client';

import React from 'react';
import type { DurationValue, ScoreEvent, ScoreMeasure } from '@/lib/transcriber/types';
import { getSubdivisionLabel } from '@/lib/transcriber/scoreUtils';

interface ShorthandBarProps {
  measure: ScoreMeasure;
  selectedEventId: string | null;
  activeBeatMs: number;
  onSelectEvent: (measureIdx: number, eventIdx: number) => void;
}

const SVG_WIDTH = 720;
const SVG_HEIGHT = 76;
const PAD_X = 28;
const STEM_TOP = 16;
const STEM_BOTTOM = 44;

function beamCountFor(duration: DurationValue): number {
  if (duration === 8) return 1;
  if (duration === 16) return 2;
  if (duration === 32) return 3;
  return 0;
}

export default function ShorthandBar({
  measure,
  selectedEventId,
  activeBeatMs,
  onSelectEvent,
}: ShorthandBarProps) {
  const [beatsPerBar, beatType] = measure.timeSignature;
  const totalQuarterBeats = Math.max(
    (beatsPerBar * 4) / Math.max(1, beatType),
    measure.events[measure.events.length - 1]
      ? measure.events[measure.events.length - 1].beatOffset +
          4 / measure.events[measure.events.length - 1].duration
      : 4
  );

  const usableW = SVG_WIDTH - PAD_X * 2;
  const toX = (beatOffset: number) => PAD_X + (beatOffset / totalQuarterBeats) * usableW;

  // Group consecutive beamed notes inside the same quarter-note beat
  const beamGroups: Array<{
    startIdx: number;
    endIdx: number;
    items: Array<{ ev: ScoreEvent; idx: number; x: number; beams: number }>;
  }> = [];

  let currentGroup: Array<{ ev: ScoreEvent; idx: number; x: number; beams: number }> = [];
  let currentBeatBucket = -1;

  measure.events.forEach((ev, idx) => {
    const beams = ev.isRest || ev.notes.length === 0 ? 0 : beamCountFor(ev.duration);
    const beatBucket = Math.floor(ev.beatOffset + 0.0001);
    const x = toX(ev.beatOffset);

    if (beams > 0) {
      if (currentGroup.length === 0 || beatBucket === currentBeatBucket) {
        currentGroup.push({ ev, idx, x, beams });
        currentBeatBucket = beatBucket;
      } else {
        if (currentGroup.length >= 2) {
          beamGroups.push({
            startIdx: currentGroup[0].idx,
            endIdx: currentGroup[currentGroup.length - 1].idx,
            items: currentGroup,
          });
        }
        currentGroup = [{ ev, idx, x, beams }];
        currentBeatBucket = beatBucket;
      }
    } else {
      if (currentGroup.length >= 2) {
        beamGroups.push({
          startIdx: currentGroup[0].idx,
          endIdx: currentGroup[currentGroup.length - 1].idx,
          items: currentGroup,
        });
      }
      currentGroup = [];
      currentBeatBucket = -1;
    }
  });
  if (currentGroup.length >= 2) {
    beamGroups.push({
      startIdx: currentGroup[0].idx,
      endIdx: currentGroup[currentGroup.length - 1].idx,
      items: currentGroup,
    });
  }

  return (
    <div className="bg-[#06040a]/90 border border-cyan-500/20 rounded-xl px-3 py-2">
      <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-[0.2em] text-slate-400 mb-1">
        <span>
          Bar {measure.index + 1} &bull; {beatsPerBar}/{beatType} &bull; {Math.round(measure.bpm)} BPM
        </span>
        <span className="text-cyan-400/80">Shorthand Rhythm</span>
      </div>

      <svg
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        className="w-full h-[68px] select-none"
        role="img"
        aria-label={`Shorthand rhythm notation for measure ${measure.index + 1}`}
      >
        {/* Subtle horizontal beat ruler */}
        <line
          x1={PAD_X}
          y1={STEM_BOTTOM}
          x2={SVG_WIDTH - PAD_X}
          y2={STEM_BOTTOM}
          stroke="rgba(148,163,184,0.2)"
          strokeWidth="1"
        />

        {/* Beamed groups (8th / 16th / 32nd notes) */}
        {beamGroups.map((group) => {
          const maxBeams = Math.max(...group.items.map((it) => it.beams));
          const xStart = group.items[0].x;
          const xEnd = group.items[group.items.length - 1].x;

          return (
            <g key={`beam-${group.startIdx}-${group.endIdx}`}>
              {/* Primary 8th-note beam */}
              <line
                x1={xStart}
                y1={STEM_TOP}
                x2={xEnd}
                y2={STEM_TOP}
                stroke="#00f0ff"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {/* Secondary 16th / 32nd sub-beams */}
              {maxBeams >= 2 &&
                group.items.map((item, i) => {
                  if (item.beams < 2) return null;
                  const next = group.items[i + 1];
                  const segEnd =
                    next && next.beams >= 2 ? next.x : item.x + (i === group.items.length - 1 ? -10 : 10);
                  return (
                    <React.Fragment key={`sub-${item.ev.id}`}>
                      <line
                        x1={item.x}
                        y1={STEM_TOP + 5.5}
                        x2={segEnd}
                        y2={STEM_TOP + 5.5}
                        stroke="#ff007f"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      {item.beams >= 3 && (
                        <line
                          x1={item.x}
                          y1={STEM_TOP + 10.5}
                          x2={segEnd}
                          y2={STEM_TOP + 10.5}
                          stroke="#9d00ff"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      )}
                    </React.Fragment>
                  );
                })}
            </g>
          );
        })}

        {/* Individual Stems, Heads, Rests, Flags & Counts (1 e & a) */}
        {measure.events.map((ev, idx) => {
          const x = toX(ev.beatOffset);
          const isSelected = ev.id === selectedEventId;
          const isPlaying = activeBeatMs >= ev.startMs && activeBeatMs < ev.endMs;
          const countLabel = getSubdivisionLabel(ev.beatOffset);
          const inBeam = beamGroups.some((g) => idx >= g.startIdx && idx <= g.endIdx);
          const strokeColor = isSelected
            ? '#ffea00'
            : isPlaying
            ? '#ff007f'
            : '#e2e8f0';

          return (
            <g
              key={ev.id}
              onClick={() => onSelectEvent(measure.index, idx)}
              className="cursor-pointer"
            >
              {/* Invisible hit target */}
              <rect x={x - 14} y={0} width={28} height={SVG_HEIGHT} fill="transparent" />

              {/* Playhead glow column */}
              {(isPlaying || isSelected) && (
                <rect
                  x={x - 8}
                  y={6}
                  width={16}
                  height={STEM_BOTTOM - 2}
                  rx={4}
                  fill={isSelected ? 'rgba(255,234,0,0.16)' : 'rgba(255,0,127,0.2)'}
                />
              )}

              {ev.isRest || ev.notes.length === 0 ? (
                <text
                  x={x}
                  y={STEM_BOTTOM - 10}
                  textAnchor="middle"
                  fontSize="12"
                  fill="#64748b"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  𝄽
                </text>
              ) : (
                <>
                  {/* Stem (skip stem for whole note) */}
                  {ev.duration !== 1 && (
                    <line
                      x1={x}
                      y1={ev.duration === 2 ? STEM_TOP + 10 : STEM_TOP}
                      x2={x}
                      y2={STEM_BOTTOM}
                      stroke={strokeColor}
                      strokeWidth={isSelected ? '2.4' : '1.8'}
                    />
                  )}
                  {/* Single flag if unbeamed 8th/16th/32nd */}
                  {!inBeam && ev.duration >= 8 && (
                    <path
                      d={`M ${x} ${STEM_TOP} Q ${x + 9} ${STEM_TOP + 4}, ${x + 6} ${STEM_TOP + 12}`}
                      fill="none"
                      stroke="#00f0ff"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  )}
                  {/* Notehead tick / diamond */}
                  <circle
                    cx={x}
                    cy={STEM_BOTTOM}
                    r={ev.duration <= 2 ? 4.2 : 3.4}
                    fill={ev.duration <= 2 ? '#06040a' : strokeColor}
                    stroke={strokeColor}
                    strokeWidth="1.6"
                  />
                  {ev.dotted && (
                    <circle cx={x + 8} cy={STEM_BOTTOM} r="1.6" fill="#00f0ff" />
                  )}
                </>
              )}

              {/* Subdivision count (1 e & a) */}
              <text
                x={x}
                y={64}
                textAnchor="middle"
                fontSize={countLabel >= '1' && countLabel <= '9' ? '12' : '10.5'}
                fontFamily="monospace"
                fontWeight={countLabel >= '1' && countLabel <= '9' ? '900' : '600'}
                fill={
                  isSelected
                    ? '#ffea00'
                    : isPlaying
                    ? '#ff007f'
                    : countLabel >= '1' && countLabel <= '9'
                    ? '#00f0ff'
                    : '#94a3b8'
                }
              >
                {countLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
