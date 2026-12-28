'use client';

import React, { useEffect, useRef, useState } from 'react';
import type {
  DurationValue,
  GuitarStringNumber,
  ScoreMeasure,
  TechniqueTag,
} from '@/lib/transcriber/types';
import { DURATION_LABELS, DURATION_ORDER, getSubdivisionLabel } from '@/lib/transcriber/scoreUtils';

const STRING_NUMBERS: GuitarStringNumber[] = [1, 2, 3, 4, 5, 6];
const STRING_LABELS: Record<GuitarStringNumber, string> = {
  1: 'e',
  2: 'B',
  3: 'G',
  4: 'D',
  5: 'A',
  6: 'E',
};

const TECHNIQUE_KEY_MAP: Record<string, TechniqueTag> = {
  b: 'bend',
  v: 'vibrato',
  h: 'hammer_on',
  t: 'tap',
  s: 'slide',
};

const TECHNIQUE_BADGE: Record<TechniqueTag, string> = {
  bend: 'B',
  vibrato: '~',
  hammer_on: 'H',
  pull_off: 'P',
  tap: 'T',
  sweep: 'SW',
  slide: '/',
  alt_pick: 'AP',
};

interface TabKeyboardEditorProps {
  measure: ScoreMeasure;
  selectedEventIdx: number;
  selectedString: GuitarStringNumber;
  onSelectCell: (eventIdx: number, stringNum: GuitarStringNumber) => void;
  onSetFret: (eventIdx: number, stringNum: GuitarStringNumber, fret: number) => void;
  onDeleteNote: (eventIdx: number, stringNum: GuitarStringNumber) => void;
  onSwapString: (eventIdx: number, stringNum: GuitarStringNumber, direction: -1 | 1) => void;
  onSetDuration: (eventIdx: number, duration: DurationValue) => void;
  onStepDuration: (eventIdx: number, delta: -1 | 1) => void;
  onToggleTechnique: (eventIdx: number, stringNum: GuitarStringNumber, tag: TechniqueTag) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export default function TabKeyboardEditor({
  measure,
  selectedEventIdx,
  selectedString,
  onSelectCell,
  onSetFret,
  onDeleteNote,
  onSwapString,
  onSetDuration,
  onStepDuration,
  onToggleTechnique,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: TabKeyboardEditorProps) {
  const digitBufferRef = useRef<{ digits: string; timer: number | null }>({
    digits: '',
    timer: null,
  });
  const [statusHint, setStatusHint] = useState<string>(
    'Click any cell & use arrows, 0–24, Shift+↑/↓, 1–6, B/V/H/T/S'
  );

  useEffect(() => {
    const buf = digitBufferRef.current;
    return () => {
      if (buf.timer) window.clearTimeout(buf.timer);
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }

    // Undo / Redo
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) onRedo();
      else onUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      onRedo();
      return;
    }

    // Navigation & Shift+Up/Down pitch-preserving string swap
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSelectCell(Math.min(measure.events.length - 1, selectedEventIdx + 1), selectedString);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSelectCell(Math.max(0, selectedEventIdx - 1), selectedString);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (e.shiftKey) {
        onSwapString(selectedEventIdx, selectedString, -1);
        setStatusHint('Swapped string up (pitch-equivalent fret)');
      } else {
        onSelectCell(selectedEventIdx, Math.max(1, selectedString - 1) as GuitarStringNumber);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.shiftKey) {
        onSwapString(selectedEventIdx, selectedString, 1);
        setStatusHint('Swapped string down (pitch-equivalent fret)');
      } else {
        onSelectCell(selectedEventIdx, Math.min(6, selectedString + 1) as GuitarStringNumber);
      }
      return;
    }

    // Clear note
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      onDeleteNote(selectedEventIdx, selectedString);
      setStatusHint('Cleared note');
      return;
    }

    // Duration step (+ / -)
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      onStepDuration(selectedEventIdx, 1);
      setStatusHint('Shortened note duration & re-beamed');
      return;
    }
    if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      onStepDuration(selectedEventIdx, -1);
      setStatusHint('Lengthened note duration & re-beamed');
      return;
    }

    // Technique toggles: B / V / H / T / S
    const lower = e.key.toLowerCase();
    if (TECHNIQUE_KEY_MAP[lower]) {
      e.preventDefault();
      const tag = TECHNIQUE_KEY_MAP[lower];
      onToggleTechnique(selectedEventIdx, selectedString, tag);
      setStatusHint(`Toggled ${tag.replace('_', ' ')}`);
      return;
    }

    // Duration hotkeys 1–6 (Shift+1..6 or Alt+1..6) vs Fret Entry 0–24
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (e.altKey && ['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const dur = DURATION_ORDER[Number(e.key) - 1];
        onSetDuration(selectedEventIdx, dur);
        setStatusHint(`Set duration to ${DURATION_LABELS[dur]}`);
        return;
      }

      const buf = digitBufferRef.current;
      if (buf.timer) window.clearTimeout(buf.timer);
      const nextDigits = (buf.digits + e.key).slice(-2);
      const asNum = Number(nextDigits);
      const chosenFret = asNum <= 24 ? asNum : Number(e.key);
      buf.digits = asNum <= 24 ? nextDigits : e.key;
      onSetFret(selectedEventIdx, selectedString, chosenFret);
      setStatusHint(`Set String ${selectedString} Fret ${chosenFret}`);
      buf.timer = window.setTimeout(() => {
        buf.digits = '';
        buf.timer = null;
      }, 550);
    }
  };

  const selectedEvent = measure.events[selectedEventIdx];

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="bg-[#0b0813]/95 border border-cyan-500/25 rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-cyan-400/60 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] font-black uppercase tracking-[0.2em] text-pink-400">
            Tracker Editor &bull; Bar {measure.index + 1}
          </span>
          <span className="text-[10px] font-mono text-slate-400">{statusHint}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="px-2 py-1 text-[9px] font-mono font-bold uppercase border border-slate-700 text-slate-300 disabled:opacity-35 hover:border-cyan-400 cursor-pointer"
          >
            Undo
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            className="px-2 py-1 text-[9px] font-mono font-bold uppercase border border-slate-700 text-slate-300 disabled:opacity-35 hover:border-cyan-400 cursor-pointer"
          >
            Redo
          </button>
        </div>
      </div>

      {/* Interactive 6-String Tracker Grid */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[520px] grid gap-1 font-mono text-xs">
          {/* Beat Header Row */}
          <div className="grid grid-cols-[36px_repeat(auto-fit,minmax(44px,1fr))] gap-1 items-center text-[9px] text-slate-400">
            <span className="text-center font-bold">STR</span>
            {measure.events.map((ev, idx) => (
              <button
                key={`hdr-${ev.id}`}
                type="button"
                onClick={() => onSelectCell(idx, selectedString)}
                className={`py-0.5 text-center border rounded cursor-pointer ${
                  idx === selectedEventIdx
                    ? 'border-yellow-400/70 bg-yellow-400/15 text-yellow-300 font-black'
                    : 'border-transparent text-cyan-400/80'
                }`}
              >
                {getSubdivisionLabel(ev.beatOffset)}
              </button>
            ))}
          </div>

          {/* 6 Guitar String Rows */}
          {STRING_NUMBERS.map((strNum) => (
            <div
              key={strNum}
              className="grid grid-cols-[36px_repeat(auto-fit,minmax(44px,1fr))] gap-1 items-center relative"
            >
              <span className="text-center font-black text-slate-400 text-[11px]">
                {STRING_LABELS[strNum]}
              </span>
              {measure.events.map((ev, idx) => {
                const note = ev.notes.find((n) => n.string === strNum);
                const isActive = idx === selectedEventIdx && strNum === selectedString;
                return (
                  <button
                    key={`${ev.id}-s${strNum}`}
                    type="button"
                    onClick={() => onSelectCell(idx, strNum)}
                    className={`h-8 flex items-center justify-center gap-0.5 border text-[11px] font-bold transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#00f0ff] bg-[#00f0ff]/20 text-white shadow-[0_0_10px_rgba(0,240,255,0.35)]'
                        : note
                        ? 'border-pink-500/35 bg-[#06040a] text-pink-200 hover:border-cyan-400/60'
                        : 'border-slate-800/70 bg-[#06040a]/60 text-slate-600 hover:border-slate-600'
                    }`}
                  >
                    {note ? (
                      <>
                        <span>{note.fret}</span>
                        {note.techniques.length > 0 && (
                          <span className="text-[8px] text-cyan-300">
                            {note.techniques
                              .filter((t) => t !== 'alt_pick')
                              .map((t) => TECHNIQUE_BADGE[t])
                              .join('')}
                          </span>
                        )}
                      </>
                    ) : (
                      <span>-</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Quick Duration & Technique Bar for Selected Beat */}
      {selectedEvent && (
        <div className="mt-3 pt-3 border-t border-cyan-500/15 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[9px] font-mono uppercase tracking-widest text-slate-500 mr-1">
              Dur:
            </span>
            {DURATION_ORDER.map((dur, i) => (
              <button
                key={dur}
                type="button"
                onClick={() => onSetDuration(selectedEventIdx, dur)}
                className={`px-2 py-1 text-[9px] font-mono font-bold border cursor-pointer ${
                  selectedEvent.duration === dur
                    ? 'border-[#00f0ff] bg-[#00f0ff]/20 text-white'
                    : 'border-slate-700 bg-[#06040a] text-slate-400 hover:text-white'
                }`}
              >
                {DURATION_LABELS[dur]} <span className="opacity-50">[{i + 1}]</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[9px] font-mono uppercase tracking-widest text-slate-500 mr-1">
              FX:
            </span>
            {(
              [
                { key: 'B', tag: 'bend' },
                { key: 'V', tag: 'vibrato' },
                { key: 'H', tag: 'hammer_on' },
                { key: 'T', tag: 'tap' },
                { key: 'S', tag: 'slide' },
              ] as const
            ).map(({ key, tag }) => {
              const activeNote = selectedEvent.notes.find((n) => n.string === selectedString);
              const isOn = activeNote?.techniques.includes(tag) ?? false;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onToggleTechnique(selectedEventIdx, selectedString, tag)}
                  className={`px-2 py-1 text-[9px] font-mono font-bold uppercase border cursor-pointer ${
                    isOn
                      ? 'border-pink-500 bg-pink-500/25 text-white'
                      : 'border-slate-700 bg-[#06040a] text-slate-400 hover:text-white'
                  }`}
                >
                  {key}:{tag.replace('_', ' ')}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
