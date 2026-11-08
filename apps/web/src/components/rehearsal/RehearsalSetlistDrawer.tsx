'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import VaultPlayerView from '@/components/vault/VaultPlayerView';
import { VaultSongItem } from '@/components/vault/VaultSongList';

interface RehearsalSetlistDrawerProps {
  songs: VaultSongItem[];
}

export default function RehearsalSetlistDrawer({ songs }: RehearsalSetlistDrawerProps) {
  const [activePlayerSong, setActivePlayerSong] = useState<VaultSongItem | null>(null);

  const getDifficultyColor = (diff: string | null) => {
    switch (diff?.toLowerCase()) {
      case 'beginner':
        return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
      case 'intermediate':
        return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
      case 'advanced':
        return 'text-pink-400 bg-pink-500/10 border-pink-500/30';
      default:
        return 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30';
    }
  };

  const parseTracks = (tracks: any): string[] => {
    if (Array.isArray(tracks)) return tracks;
    if (typeof tracks === 'string') {
      try {
        return JSON.parse(tracks);
      } catch {
        return [];
      }
    }
    return ['Lead Guitar', 'Bass', 'Drums', 'Vocals'];
  };

  return (
    <div className="bg-[#0b0814] border border-cyan-500/20 rounded-sm p-5 flex flex-col gap-5">
      {/* Setlist Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-pink-500 animate-pulse" />
            <h3 className="text-xs font-black uppercase tracking-widest text-pink-400">
              Rehearsal Setlist & Song Repertoire
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Repertoire assigned to this rehearsal. Launch interactive tabs or watch lesson tutorials.
          </p>
        </div>

        <Link
          href="/vault"
          className="text-[10px] text-cyan-400 hover:text-cyan-300 font-mono flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span>Explore Full Vault Repertoire</span>
          <i className="fa-solid fa-arrow-right text-[9px]" />
        </Link>
      </div>

      {/* Songs List */}
      {songs.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {songs.map((song, index) => {
            const tracks = parseTracks(song.tracks);
            return (
              <div
                key={song.id}
                className="bg-[#120d24]/80 border border-white/5 hover:border-cyan-500/30 rounded-sm p-4 flex flex-col justify-between gap-4 transition-all group"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-sm bg-pink-500/15 border border-pink-500/30 flex items-center justify-center font-black text-pink-400 text-xs">
                        #{index + 1}
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-white group-hover:text-cyan-300 transition-colors">
                          {song.title}
                        </h4>
                        <span className="text-xs text-slate-400 font-medium">{song.artist}</span>
                      </div>
                    </div>

                    {song.difficulty && (
                      <span
                        className={`text-[9px] uppercase px-2 py-0.5 rounded-xs border font-extrabold ${getDifficultyColor(
                          song.difficulty
                        )}`}
                      >
                        {song.difficulty}
                      </span>
                    )}
                  </div>

                  {/* Metadata Chips: Tempo, Tuning, Tracks */}
                  <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-white/5">
                    {song.tempoBpm && (
                      <span className="text-[10px] font-mono bg-[#06040a] px-2 py-1 rounded-xs border border-white/5 text-slate-300 flex items-center gap-1">
                        <i className="fa-solid fa-stopwatch text-cyan-400 text-[9px]" />
                        {song.tempoBpm} BPM
                      </span>
                    )}

                    {song.tuning && (
                      <span className="text-[10px] font-mono bg-[#06040a] px-2 py-1 rounded-xs border border-white/5 text-slate-300 flex items-center gap-1">
                        <i className="fa-solid fa-music text-purple-400 text-[9px]" />
                        {song.tuning}
                      </span>
                    )}

                    {tracks.length > 0 && (
                      <span className="text-[10px] text-slate-400 flex items-center gap-1 ml-auto">
                        <i className="fa-solid fa-layer-group text-[9px]" />
                        {tracks.length} tracks
                      </span>
                    )}
                  </div>

                  {/* Instrument track badges */}
                  <div className="flex flex-wrap gap-1 mt-2">
                    {tracks.map((t) => (
                      <span
                        key={t}
                        className="text-[9px] bg-white/5 px-1.5 py-0.5 rounded-xs text-slate-400 border border-white/5 font-mono"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                  <button
                    type="button"
                    onClick={() => setActivePlayerSong(song)}
                    className="flex-1 py-2 px-3 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-black uppercase tracking-wider rounded-sm transition-all flex items-center justify-center gap-2"
                  >
                    <i className="fa-solid fa-circle-play text-pink-400 text-xs" />
                    <span>Watch Tutorial & Practice</span>
                  </button>

                  {song.songsterrUrl && (
                    <a
                      href={song.songsterrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-3 bg-[#080512] hover:bg-[#150f29] text-slate-300 hover:text-white border border-white/10 text-xs font-bold rounded-sm transition-all flex items-center gap-1.5 shrink-0"
                      title="Open interactive notation on Songsterr"
                    >
                      <i className="fa-solid fa-guitar text-slate-400" />
                      <span>Tab ↗</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-8 bg-[#090614] border border-dashed border-white/10 rounded-sm text-center flex flex-col items-center justify-center gap-2">
          <i className="fa-solid fa-compact-disc text-3xl text-slate-600 mb-1" />
          <h4 className="text-xs font-bold text-slate-300">No Setlist Songs Assigned Yet</h4>
          <p className="text-[11px] text-slate-500 max-w-sm">
            The band director hasn't added songs to tonight's rehearsal. Visit The Vault to practice
            standard academy repertoire.
          </p>
          <Link
            href="/vault"
            className="mt-2 px-4 py-2 bg-pink-500/15 border border-pink-500/30 text-pink-300 text-xs font-black uppercase tracking-wider rounded-sm hover:bg-pink-500/25 transition-all"
          >
            Open The Vault
          </Link>
        </div>
      )}

      {/* In-Modal Practice & Tutorial View */}
      {activePlayerSong && (
        <VaultPlayerView
          song={activePlayerSong}
          onClose={() => setActivePlayerSong(null)}
        />
      )}
    </div>
  );
}
