'use client';

import React, { useEffect, useRef, useState } from 'react';

interface AlphaTabViewProps {
  musicXml: string;
  playheadMs: number;
  onSeekMs?: (ms: number) => void;
}

interface AlphaTabApiLike {
  load: (data: string | Uint8Array) => boolean;
  render: () => void;
  destroy: () => void;
  beatMouseDown?: {
    on: (cb: (beat: { absolutePlaybackStart?: number }) => void) => void;
  };
  error?: {
    on: (cb: (err: unknown) => void) => void;
  };
}

export default function AlphaTabView({ musicXml }: AlphaTabViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<AlphaTabApiLike | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [errorNote, setErrorNote] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    setStatus('loading');
    setErrorNote(null);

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
            enablePlayer: false,
          },
        }) as unknown as AlphaTabApiLike;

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
            ? 'Live Sync Ready'
            : 'Fallback Mode'}
        </span>
      </div>

      {status === 'fallback' && errorNote && (
        <div className="px-4 py-3 text-[11px] font-mono text-amber-300 bg-amber-500/10 border-b border-amber-500/25">
          {errorNote}
        </div>
      )}

      {/* High-contrast white sheet surface so Bravura tab glyphs stay crisp */}
      <div className="bg-slate-50 text-slate-900 min-h-[210px] max-h-[380px] overflow-y-auto p-2">
        <div ref={containerRef} className="w-full" />
      </div>
    </div>
  );
}
