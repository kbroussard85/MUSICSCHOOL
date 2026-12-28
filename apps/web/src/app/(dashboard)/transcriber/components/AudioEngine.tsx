'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ScoreMeasure } from '@/lib/transcriber/types';
import { formatMsClock } from '@/lib/transcriber/scoreUtils';
import type { SignalsmithStretchNode } from 'signalsmith-stretch';

export interface AudioClockHandle {
  getTimeMs: () => number;
  seekMs: (ms: number) => void;
  isPlaying: () => boolean;
}

interface AudioEngineProps {
  measures: ScoreMeasure[];
  isPlaying: boolean;
  onPlayStateChange: (playing: boolean) => void;
  rate: number;
  onRateChange: (rate: number) => void;
  loopStartIdx: number;
  loopEndIdx: number;
  onLoopRangeChange: (startIdx: number, endIdx: number) => void;
  speedTrainerEnabled: boolean;
  onSpeedTrainerToggle: (enabled: boolean) => void;
  trainerStepPct: number;
  onTrainerStepChange: (stepPct: number) => void;
  trainerTargetPct: number;
  onTrainerTargetChange: (targetPct: number) => void;
  onSeekVideo: (ms: number) => void;
  onVideoRate: (rate: number) => void;
  onVideoPlay: (playing: boolean) => void;
  clockDisplayRef: React.RefObject<HTMLSpanElement | null>;
  audioHandleRef: React.MutableRefObject<AudioClockHandle>;
}

export default function AudioEngine({
  measures,
  isPlaying,
  onPlayStateChange,
  rate,
  onRateChange,
  loopStartIdx,
  loopEndIdx,
  onLoopRangeChange,
  speedTrainerEnabled,
  onSpeedTrainerToggle,
  trainerStepPct,
  onTrainerStepChange,
  trainerTargetPct,
  onTrainerTargetChange,
  onSeekVideo,
  onVideoRate,
  onVideoPlay,
  clockDisplayRef,
  audioHandleRef,
}: AudioEngineProps) {
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [engineMode, setEngineMode] = useState<'clock' | 'signalsmith' | 'loading'>('clock');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [loopCount, setLoopCount] = useState<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const stretchRef = useRef<SignalsmithStretchNode | null>(null);
  const hasBufferRef = useRef<boolean>(false);

  // Silent fallback master clock (when no audio file is dropped yet)
  const simTimeMsRef = useRef<number>(0);
  const simLastTickRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const rateRef = useRef<number>(rate);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
    simLastTickRef.current = performance.now();
  }, [isPlaying]);

  useEffect(() => {
    rateRef.current = rate;
    onVideoRate(rate);
    if (stretchRef.current && isPlayingRef.current) {
      stretchRef.current.schedule({ rate, semitones: 0, active: true });
    }
  }, [rate, onVideoRate]);

  // Clean up AudioContext on unmount
  useEffect(() => {
    return () => {
      try {
        stretchRef.current?.stop();
        audioCtxRef.current?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  // Load local audio file into Signalsmith Stretch WASM AudioWorklet
  const handleAudioFile = useCallback(async (file: File) => {
    setAudioError(null);
    setAudioFileName(file.name);
    setEngineMode('loading');

    try {
      const arrayBuf = await file.arrayBuffer();
      let ctx = audioCtxRef.current;
      if (!ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AudioCtx();
        audioCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const decoded = await ctx.decodeAudioData(arrayBuf);
      const { default: SignalsmithStretch } = await import('signalsmith-stretch');

      if (!stretchRef.current) {
        const node = await SignalsmithStretch(ctx);
        node.connect(ctx.destination);
        stretchRef.current = node;
      } else {
        await stretchRef.current.dropBuffers();
      }

      const channels: Float32Array[] = [];
      for (let c = 0; c < Math.min(2, decoded.numberOfChannels); c++) {
        channels.push(decoded.getChannelData(c));
      }
      if (channels.length === 1) {
        channels.push(channels[0]);
      }

      await stretchRef.current.addBuffers(channels);
      stretchRef.current.setUpdateInterval(0.03);
      hasBufferRef.current = true;
      setEngineMode('signalsmith');
    } catch (err) {
      console.error('[Signalsmith Stretch] Init failed:', err);
      hasBufferRef.current = false;
      setEngineMode('clock');
      setAudioError('Could not initialize WASM AudioWorklet — falling back to video/master clock.');
    }
  }, []);

  const loopStartMs = measures[loopStartIdx]?.startMs ?? 0;
  const loopEndMs = measures[loopEndIdx]?.endMs ?? measures[measures.length - 1]?.endMs ?? 4000;

  // Expose unified audio clock handle for the shared rAF transport loop
  useEffect(() => {
    audioHandleRef.current = {
      isPlaying: () => isPlayingRef.current,
      getTimeMs: () => {
        if (hasBufferRef.current && stretchRef.current) {
          return Math.max(0, stretchRef.current.inputTime * 1000);
        }
        if (isPlayingRef.current) {
          const now = performance.now();
          const dt = now - simLastTickRef.current;
          simLastTickRef.current = now;
          simTimeMsRef.current += dt * rateRef.current;
        }
        return simTimeMsRef.current;
      },
      seekMs: (ms: number) => {
        const clamped = Math.max(0, ms);
        simTimeMsRef.current = clamped;
        simLastTickRef.current = performance.now();
        onSeekVideo(clamped);
        if (hasBufferRef.current && stretchRef.current) {
          stretchRef.current.schedule({
            active: isPlayingRef.current,
            input: clamped / 1000,
            rate: rateRef.current,
            semitones: 0,
          });
        }
      },
    };
  }, [audioHandleRef, onSeekVideo]);

  // Trigger loop wrap + automatic Speed Trainer tempo increment
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;

    const tick = () => {
      const currentMs = audioHandleRef.current.getTimeMs();
      if (clockDisplayRef.current) {
        clockDisplayRef.current.textContent = formatMsClock(currentMs);
      }

      if (loopEndMs > loopStartMs && currentMs >= loopEndMs) {
        audioHandleRef.current.seekMs(loopStartMs);
        setLoopCount((c) => c + 1);

        if (speedTrainerEnabled) {
          const curPct = Math.round(rateRef.current * 100);
          if (curPct < trainerTargetPct) {
            const nextPct = Math.min(trainerTargetPct, curPct + trainerStepPct);
            onRateChange(Number((nextPct / 100).toFixed(2)));
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    loopStartMs,
    loopEndMs,
    speedTrainerEnabled,
    trainerStepPct,
    trainerTargetPct,
    onRateChange,
    audioHandleRef,
    clockDisplayRef,
  ]);

  const togglePlay = async () => {
    const next = !isPlaying;
    simLastTickRef.current = performance.now();

    if (hasBufferRef.current && stretchRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      if (next) {
        stretchRef.current.schedule({
          active: true,
          input: simTimeMsRef.current / 1000,
          rate: rateRef.current,
          semitones: 0,
        });
      } else {
        simTimeMsRef.current = stretchRef.current.inputTime * 1000;
        stretchRef.current.stop();
      }
    }

    onVideoPlay(next);
    onPlayStateChange(next);
  };

  const resetToLoopStart = () => {
    audioHandleRef.current.seekMs(loopStartMs);
    if (clockDisplayRef.current) {
      clockDisplayRef.current.textContent = formatMsClock(loopStartMs);
    }
  };

  const pct = Math.round(rate * 100);

  return (
    <div className="bg-[#0b0813]/95 border border-purple-500/25 rounded-xl p-4 space-y-4 shadow-xl">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] font-black uppercase tracking-[0.2em] text-cyan-400">
            Signalsmith Stretch Audio Engine
          </span>
          <span className="px-2 py-0.5 text-[9px] font-mono uppercase rounded border border-purple-500/35 bg-purple-500/15 text-purple-300">
            {engineMode === 'signalsmith'
              ? 'WASM Pitch-Lock Active'
              : engineMode === 'loading'
              ? 'Decoding...'
              : 'Clock Ready'}
          </span>
        </div>

        <label className="px-3 py-1.5 border border-cyan-500/35 bg-[#06040a] hover:border-pink-500/60 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300 cursor-pointer">
          {audioFileName ? `Audio: ${audioFileName.slice(0, 18)}` : 'Load Audio WAV/MP3'}
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleAudioFile(file);
            }}
          />
        </label>
      </div>

      {audioError && (
        <p className="text-[10px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded">
          {audioError}
        </p>
      )}

      {/* Primary Transport & Pitch-Locked Tempo */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void togglePlay()}
          className="px-4 py-2 cyber-btn-pink text-[10px] font-black uppercase tracking-widest cursor-pointer flex items-center gap-2"
        >
          <i className={`fa-solid ${isPlaying ? 'fa-pause' : 'fa-play'}`} />
          {isPlaying ? 'Pause' : 'Play'}
        </button>

        <button
          type="button"
          onClick={resetToLoopStart}
          className="px-3 py-2 border border-slate-700 bg-[#06040a] text-slate-300 hover:text-white text-[10px] font-mono uppercase cursor-pointer"
          aria-label="Jump to loop start"
        >
          <i className="fa-solid fa-backward-step" />
        </button>

        <span
          ref={clockDisplayRef}
          className="px-3 py-1.5 bg-[#06040a] border border-cyan-500/20 rounded font-mono text-xs font-black text-white min-w-[70px] text-center"
        >
          0:00.0
        </span>

        <div className="flex-1 min-w-[160px] flex items-center gap-2.5">
          <span className="text-[10px] font-mono uppercase text-slate-400 shrink-0">
            Tempo
          </span>
          <input
            type="range"
            min={50}
            max={125}
            step={5}
            value={pct}
            aria-label="Pitch-locked playback speed percentage"
            onChange={(e) => onRateChange(Number(e.target.value) / 100)}
            className="flex-1 accent-cyan-400 cursor-pointer"
          />
          <span className="font-mono text-xs font-black text-[#00f0ff] w-11 text-right">
            {pct}%
          </span>
        </div>
      </div>

      {/* Speed Trainer Loop Panel */}
      <div className="pt-3 border-t border-cyan-500/15 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-400 uppercase">Loop Bars:</span>
          <select
            value={loopStartIdx}
            onChange={(e) => {
              const s = Number(e.target.value);
              onLoopRangeChange(s, Math.max(s, loopEndIdx));
            }}
            className="bg-[#06040a] border border-slate-700 px-2 py-1 text-slate-200"
          >
            {measures.map((m, idx) => (
              <option key={m.index} value={idx}>
                Bar {idx + 1}
              </option>
            ))}
          </select>
          <span className="text-slate-500">→</span>
          <select
            value={loopEndIdx}
            onChange={(e) => {
              const end = Number(e.target.value);
              onLoopRangeChange(Math.min(loopStartIdx, end), end);
            }}
            className="bg-[#06040a] border border-slate-700 px-2 py-1 text-slate-200"
          >
            {measures.map((m, idx) => (
              <option key={m.index} value={idx}>
                Bar {idx + 1}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 cursor-pointer text-pink-300 font-bold uppercase">
            <input
              type="checkbox"
              checked={speedTrainerEnabled}
              onChange={(e) => onSpeedTrainerToggle(e.target.checked)}
              className="accent-pink-500"
            />
            Speed Trainer
          </label>
          <select
            value={trainerStepPct}
            onChange={(e) => onTrainerStepChange(Number(e.target.value))}
            aria-label="Speed trainer increment"
            className="bg-[#06040a] border border-slate-700 px-1.5 py-1 text-slate-200"
          >
            <option value={2}>+2%</option>
            <option value={5}>+5%</option>
            <option value={10}>+10%</option>
          </select>
          <span className="text-slate-500">to</span>
          <select
            value={trainerTargetPct}
            onChange={(e) => onTrainerTargetChange(Number(e.target.value))}
            aria-label="Speed trainer target speed"
            className="bg-[#06040a] border border-slate-700 px-1.5 py-1 text-slate-200"
          >
            <option value={85}>85%</option>
            <option value={100}>100%</option>
            <option value={110}>110%</option>
          </select>
          {loopCount > 0 && (
            <span className="text-cyan-400">#{loopCount}</span>
          )}
        </div>
      </div>
    </div>
  );
}
