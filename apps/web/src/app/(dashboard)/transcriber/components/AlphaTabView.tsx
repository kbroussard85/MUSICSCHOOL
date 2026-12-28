'use client';

import React, { useEffect, useRef, useState } from 'react';

interface AlphaTabViewProps {
  musicXml: string;
  playheadMs: number;
  syncOffsetMs?: number;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  onSeekMs?: (ms: number) => void;
}

interface AlphaTabApiLike {
  load: (data: string | Uint8Array) => boolean;
  render: () => void;
  destroy: () => void;
  timePosition: number;
  masterVolume: number;
  beatMouseDown?: {
    on: (cb: (beat: { absolutePlaybackStart?: number }) => void) => void;
  };
  error?: {
    on: (cb: (err: unknown) => void) => void;
  };
}

export default function AlphaTabView({
  musicXml,
  playheadMs,
  syncOffsetMs = 0,
  videoRef,
}: AlphaTabViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<AlphaTabApiLike | null>(null);
  const syncOffsetRef = useRef<number>(syncOffsetMs);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [errorNote, setErrorNote] = useState<string | null>(null);

  useEffect(() => {
    syncOffsetRef.current = syncOffsetMs;
  }, [syncOffsetMs]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;

    const mountAlphaTab = async () => {
      try {
        const alphaTab = await import('@coderline/alphatab');
        if (cancelled || !containerRef.current) return;

        // Destroy any prior instance cleanly
        apiRef.current?.destroy();
        containerRef.current.innerHTML = '';

        const api = new alphaTab.AlphaTabApi(containerRef.current, {
          core: {
            useWorkers: false,
            fontDirectory: '/static-transcriber/font/',
          },
          display: {
            layoutMode: alphaTab.LayoutMode.Page,
            staveProfile: alphaTab.StaveProfile.Tab,
          },
          player: {
            enablePlayer: true,
            enableCursor: true,
            enableAnimatedBeatCursor: true,
            soundFont: '/static-transcriber/soundfont/sonivox.sf2',
            scrollMode: alphaTab.ScrollMode.Continuous,
            scrollElement: scrollContainerRef.current ?? undefined,
          },
        }) as unknown as AlphaTabApiLike;

        // Keep internal synth muted so playback never doubles over the video track
        api.masterVolume = 0;

        api.error?.on((err) => {
          if (!cancelled) {
            setErrorNote(String(err));
            setStatus('fallback');
          }
        });

        apiRef.current = api;
        const encoder = new TextEncoder();
        const loaded = api.load(encoder.encode(musicXml));
        if (loaded) {
          setStatus('ready');
          setErrorNote(null);
        } else {
          setStatus('fallback');
        }
      } catch (err) {
        console.warn('[AlphaTabView] Falling back to lightweight preview:', err);
        if (!cancelled) {
          setErrorNote('alphaTab renderer unavailable in this browser context; using Shorthand + Tracker view.');
          setStatus('fallback');
        }
      }
    };

    void mountAlphaTab();

    return () => {
      cancelled = true;
      apiRef.current?.destroy();
      apiRef.current = null;
    };
  }, [musicXml]);

  // Lock alphaTab cursor & continuous auto-scroll directly to the HTML5 <video> clock
  useEffect(() => {
    let rafId = 0;
    const syncCursor = () => {
      const video = videoRef?.current;
      const api = apiRef.current;
      if (video && !video.paused && api) {
        try {
          api.timePosition = Math.max(0, video.currentTime * 1000 + syncOffsetRef.current);
        } catch {
          // ignore if player isn't initialized yet
        }
      }
      rafId = window.requestAnimationFrame(syncCursor);
    };
    rafId = window.requestAnimationFrame(syncCursor);
    return () => window.cancelAnimationFrame(rafId);
  }, [videoRef]);

  // Keep cursor updated when driven by the audio clock while paused/without local video
  useEffect(() => {
    const video = videoRef?.current;
    if (video && !video.paused) return;
    if (apiRef.current && playheadMs > 0) {
      try {
        apiRef.current.timePosition = Math.max(0, playheadMs);
      } catch {
        // ignore if player isn't ready
      }
    }
  }, [playheadMs, videoRef]);

  return (
    <div className="bg-[#0b0813]/95 border border-cyan-500/20 rounded-xl overflow-hidden shadow-xl">
      <div className="px-4 py-2 border-b border-cyan-500/15 flex items-center justify-between text-[10px] font-mono">
        <span className="uppercase tracking-[0.2em] text-cyan-400 font-black">
          Scrolling Tab Sheet (alphaTab)
        </span>
        <span className="text-slate-400">
          {status === 'loading'
            ? 'Rendering MusicXML...'
            : status === 'ready'
            ? 'Cursor Sync & Auto-Scroll Active'
            : 'Fallback Mode'}
        </span>
      </div>

      {status === 'fallback' && errorNote && (
        <div className="px-4 py-3 text-[11px] font-mono text-amber-300 bg-amber-500/10 border-b border-amber-500/25">
          {errorNote}
        </div>
      )}

      {/* High-contrast white sheet surface with dedicated scrollElement for alphaTab auto-scroll */}
      <div
        ref={scrollContainerRef}
        className="bg-slate-50 text-slate-900 min-h-[210px] max-h-[380px] overflow-y-auto p-2 relative"
      >
        <div ref={containerRef} className="w-full" />
      </div>
    </div>
  );
}
