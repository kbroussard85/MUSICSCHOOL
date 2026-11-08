'use client';

import React, { useState, useEffect, useRef } from 'react';
import { VaultSongItem } from './VaultSongList';
import { getYouTubeEmbedUrl } from '@/lib/youtube';

interface VaultPlayerViewProps {
  song: VaultSongItem;
  onClose: () => void;
}

export default function VaultPlayerView({ song, onClose }: VaultPlayerViewProps) {
  // Practice States
  const [selectedTrackIndex, setSelectedTrackIndex] = useState(0);
  const [showEmbeddedTab, setShowEmbeddedTab] = useState(false);
  const [practiceSpeed, setPracticeSpeed] = useState<number>(1); // 0.75x, 1x

  // Built-in Practice Metronome State
  const [metronomeBpm, setMetronomeBpm] = useState<number>(song.tempoBpm || 120);
  const [isMetronomeActive, setIsMetronomeActive] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(0);
  const metronomeTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Parse available tracks
  const tracksList: string[] = Array.isArray(song.tracks)
    ? song.tracks
    : typeof song.tracks === 'string'
    ? JSON.parse(song.tracks)
    : ['Lead Guitar', 'Rhythm Guitar', 'Bass', 'Drums', 'Vocals'];

  // Audio Metronome Click using Web Audio API
  const playClick = (accent = false) => {
    if (typeof window === 'undefined') return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(accent ? 1200 : 800, audioCtx.currentTime);

      gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.05);

      osc.start();
      osc.stop(audioCtx.currentTime + 0.05);

      setTimeout(() => {
        audioCtx.close();
      }, 100);
    } catch {
      // AudioContext blocked
    }
  };

  // Metronome tick loop
  useEffect(() => {
    if (!isMetronomeActive) {
      if (metronomeTimerRef.current) clearInterval(metronomeTimerRef.current);
      return;
    }

    const intervalMs = (60 / metronomeBpm) * 1000;
    metronomeTimerRef.current = setInterval(() => {
      setCurrentBeat((prev) => {
        const next = (prev % 4) + 1;
        playClick(next === 1);
        return next;
      });
    }, intervalMs);

    return () => {
      if (metronomeTimerRef.current) clearInterval(metronomeTimerRef.current);
    };
  }, [isMetronomeActive, metronomeBpm]);

  // Update metronome when song changes
  useEffect(() => {
    if (song.tempoBpm) {
      setMetronomeBpm(song.tempoBpm);
    }
    setIsMetronomeActive(false);
    setCurrentBeat(0);
  }, [song]);

  const embedUrl = getYouTubeEmbedUrl(song.youtubeVideoId, {
    autoplay: false,
    controls: true,
  });

  return (
    <div className="bg-[#0b0814] border border-pink-500/30 rounded-2xl shadow-2xl overflow-hidden relative">
      {/* Top Header Bar */}
      <div className="p-4 md:px-6 md:py-4 bg-[#120c24] border-b border-pink-500/20 flex flex-wrap items-center justify-between gap-4">
        {/* Song Info Lockup */}
        <div className="flex items-center gap-4">
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white bg-[#06040a] border border-cyan-500/20 rounded-lg hover:border-cyan-400 text-xs transition-colors cursor-pointer"
            title="Back to Song List"
          >
            <i className="fa-solid fa-arrow-left"></i>
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-cyan-400 uppercase tracking-widest">
                {song.artist}
              </span>
              <span className="text-slate-600">•</span>
              <span className="text-[10px] px-2 py-0.5 rounded font-black uppercase tracking-wider bg-pink-500/10 text-pink-400 border border-pink-500/30">
                {song.difficulty || 'Intermediate'}
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-heading font-black text-white tracking-wide">
              {song.title}
            </h2>
          </div>
        </div>

        {/* Quick Launch & External Songsterr Link */}
        <div className="flex items-center gap-3">
          {song.songsterrUrl && (
            <a
              href={song.songsterrUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 bg-[#1a1236] hover:bg-[#23184a] text-cyan-300 border border-cyan-500/30 hover:border-cyan-400 text-xs font-black uppercase tracking-wider rounded-lg flex items-center gap-2 transition-all shadow-md shadow-cyan-500/10"
            >
              <i className="fa-solid fa-arrow-up-right-from-square text-[11px]"></i>
              <span>Open Songsterr Tab</span>
            </a>
          )}

          <button
            onClick={() => setShowEmbeddedTab(!showEmbeddedTab)}
            className={`px-3 py-1.5 text-xs font-black uppercase tracking-wider rounded-lg border transition-all cursor-pointer ${
              showEmbeddedTab
                ? 'bg-pink-500/20 text-pink-300 border-pink-500'
                : 'bg-[#06040a] text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
          >
            <i className="fa-solid fa-table-columns mr-1.5"></i>
            <span>{showEmbeddedTab ? 'Hide In-App Tab' : 'Split View Tab'}</span>
          </button>
        </div>
      </div>

      {/* Main Splitscreen Workspace */}
      <div className="p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Embedded YouTube Tutorial Player */}
        <div className={`${showEmbeddedTab ? 'lg:col-span-6' : 'lg:col-span-8'} flex flex-col gap-4`}>
          {/* 16:9 Responsive Video Frame */}
          <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-cyan-500/20 shadow-2xl">
            <iframe
              src={embedUrl}
              title={`${song.title} - Tutorial`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>

          {/* Video Practice Hints Bar */}
          <div className="p-3 bg-[#0d091a] border border-cyan-500/15 rounded-xl flex items-center justify-between text-xs text-slate-300">
            <div className="flex items-center gap-2 text-cyan-400 font-mono text-[11px]">
              <i className="fa-solid fa-lightbulb"></i>
              <span>Practice Tip: Use YouTube's gear icon to slow down solo sections (0.75x / 0.5x).</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-500 font-mono uppercase">Tuning:</span>
              <span className="font-mono font-bold text-pink-400 text-xs">
                {song.tuning || 'E Standard'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Songsterr Interactive Tab / Practice Suite */}
        <div className={`${showEmbeddedTab ? 'lg:col-span-6' : 'lg:col-span-4'} flex flex-col gap-4`}>
          {showEmbeddedTab && song.songsterrUrl ? (
            /* Embedded Songsterr Web Frame */
            <div className="w-full h-[480px] lg:h-full min-h-[420px] rounded-xl overflow-hidden border border-cyan-500/30 bg-[#06040a] relative shadow-2xl">
              <div className="p-2 bg-[#120c24] border-b border-cyan-500/20 flex items-center justify-between text-[11px] font-mono text-cyan-300">
                <span className="flex items-center gap-1.5">
                  <i className="fa-solid fa-file-audio text-pink-400"></i>
                  <span>Songsterr Interactive Player</span>
                </span>
                <a
                  href={song.songsterrUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-pink-400 hover:text-pink-300 underline text-[10px]"
                >
                  Fullscreen ↗
                </a>
              </div>
              <iframe
                src={song.songsterrUrl}
                title={`${song.title} - Songsterr Tabs`}
                className="w-full h-[calc(100%-35px)] border-0"
                sandbox="allow-scripts allow-same-origin allow-popups"
              />
            </div>
          ) : (
            /* Companion Practice Control Suite */
            <div className="flex flex-col gap-4">
              {/* Interactive Metronome Card */}
              <div className="p-5 bg-[#0e0a1f] border border-purple-500/20 rounded-xl shadow-lg">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <i className="fa-solid fa-stopwatch text-purple-400 text-sm"></i>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">
                      Practice Metronome
                    </h4>
                  </div>

                  {/* Visual Beat Indicator Dots */}
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4].map((beat) => (
                      <div
                        key={beat}
                        className={`w-2.5 h-2.5 rounded-full transition-all duration-100 ${
                          currentBeat === beat
                            ? beat === 1
                              ? 'bg-pink-500 shadow-md shadow-pink-500 scale-125'
                              : 'bg-cyan-400 shadow-md shadow-cyan-400 scale-125'
                            : 'bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* BPM Dial and Controls */}
                <div className="flex items-center justify-between gap-4 mb-4">
                  <button
                    onClick={() => setMetronomeBpm((prev) => Math.max(40, prev - 5))}
                    className="w-9 h-9 rounded-lg bg-[#181133] hover:bg-[#221847] border border-cyan-500/20 text-cyan-300 text-xs font-bold transition-all cursor-pointer flex items-center justify-center"
                  >
                    -5
                  </button>

                  <div className="text-center">
                    <div className="text-3xl font-heading font-black text-white tracking-wider">
                      {metronomeBpm}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
                      BPM {song.tempoBpm === metronomeBpm ? '(Original Tempo)' : ''}
                    </span>
                  </div>

                  <button
                    onClick={() => setMetronomeBpm((prev) => Math.min(260, prev + 5))}
                    className="w-9 h-9 rounded-lg bg-[#181133] hover:bg-[#221847] border border-cyan-500/20 text-cyan-300 text-xs font-bold transition-all cursor-pointer flex items-center justify-center"
                  >
                    +5
                  </button>
                </div>

                {/* Start / Stop Toggle */}
                <button
                  onClick={() => setIsMetronomeActive(!isMetronomeActive)}
                  className={`w-full py-2.5 rounded-lg text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    isMetronomeActive
                      ? 'bg-rose-500/20 border border-rose-500 text-rose-300 shadow-lg shadow-rose-500/20'
                      : 'bg-gradient-to-r from-purple-600 to-pink-500 hover:from-purple-500 hover:to-pink-400 text-white shadow-lg shadow-pink-500/20'
                  }`}
                >
                  <i className={`fa-solid ${isMetronomeActive ? 'fa-pause' : 'fa-play'} text-xs`}></i>
                  <span>{isMetronomeActive ? 'Stop Metronome' : 'Start Metronome'}</span>
                </button>
              </div>

              {/* Available Instrument Tracks */}
              <div className="p-5 bg-[#0e0a1f] border border-cyan-500/20 rounded-xl shadow-lg">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <i className="fa-solid fa-guitar text-cyan-400 text-sm"></i>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">
                      Instrument Tracks
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">
                    {tracksList.length} Tracks
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  {tracksList.map((track, idx) => {
                    const isSelected = selectedTrackIndex === idx;
                    return (
                      <button
                        key={idx}
                        onClick={() => setSelectedTrackIndex(idx)}
                        className={`w-full p-2.5 rounded-lg text-left text-xs font-mono transition-all flex items-center justify-between cursor-pointer border ${
                          isSelected
                            ? 'bg-[#1e153b] border-cyan-400 text-cyan-300 shadow-md shadow-cyan-400/10'
                            : 'bg-[#06040a] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <span className="truncate">{track}</span>
                        {isSelected && (
                          <span className="text-[9px] px-1.5 py-0.5 bg-cyan-400/10 border border-cyan-400/30 text-cyan-400 font-bold uppercase rounded">
                            Active
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tuning & Technical Notes Card */}
              <div className="p-5 bg-[#0e0a1f] border border-pink-500/20 rounded-xl shadow-lg">
                <div className="flex items-center gap-2 mb-3">
                  <i className="fa-solid fa-wrench text-pink-400 text-sm"></i>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">
                    Guitar & Bass Setup
                  </h4>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-800 text-slate-400">
                    <span>Target Tuning:</span>
                    <span className="font-mono font-bold text-pink-400">{song.tuning || 'E Standard'}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-800 text-slate-400">
                    <span>Recorded Tempo:</span>
                    <span className="font-mono text-purple-300">{song.tempoBpm ? `${song.tempoBpm} BPM` : 'N/A'}</span>
                  </div>
                  <div className="flex justify-between py-1 text-slate-400">
                    <span>Difficulty Tier:</span>
                    <span className="font-mono text-cyan-300">{song.difficulty || 'Intermediate'}</span>
                  </div>
                </div>

                {song.songsterrUrl && (
                  <a
                    href={song.songsterrUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 w-full py-2 bg-gradient-to-r from-pink-500/20 to-purple-600/20 hover:from-pink-500/30 hover:to-purple-600/30 text-pink-300 border border-pink-500/40 rounded-lg text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
                  >
                    <i className="fa-solid fa-music"></i>
                    <span>Launch Songsterr Notation</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
