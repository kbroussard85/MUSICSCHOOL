'use client';

import React, { useState, useMemo } from 'react';

export interface VaultSongItem {
  id: string;
  title: string;
  artist: string;
  songsterrId?: number | null;
  songsterrUrl?: string | null;
  youtubeVideoId: string;
  tempoBpm?: number | null;
  tuning?: string | null;
  difficulty?: string | null;
  tracks?: any;
  createdAt?: string | Date;
}

interface VaultSongListProps {
  songs: VaultSongItem[];
  activeSongId?: string | null;
  onSelectSong: (song: VaultSongItem) => void;
  canManage?: boolean;
  onDeleteSong?: (id: string) => Promise<void>;
  onOpenCurator?: () => void;
}

export default function VaultSongList({
  songs,
  activeSongId,
  onSelectSong,
  canManage = false,
  onDeleteSong,
  onOpenCurator,
}: VaultSongListProps) {
  const [search, setSearch] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [selectedTuning, setSelectedTuning] = useState<string>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Extract unique tunings for filter dropdown
  const uniqueTunings = useMemo(() => {
    const set = new Set<string>();
    songs.forEach((s) => {
      if (s.tuning) set.add(s.tuning);
    });
    return Array.from(set).sort();
  }, [songs]);

  // Client-side filter
  const filteredSongs = useMemo(() => {
    return songs.filter((song) => {
      const matchSearch =
        !search.trim() ||
        song.title.toLowerCase().includes(search.toLowerCase()) ||
        song.artist.toLowerCase().includes(search.toLowerCase());

      const matchDifficulty =
        selectedDifficulty === 'all' ||
        (song.difficulty && song.difficulty.toLowerCase() === selectedDifficulty.toLowerCase());

      const matchTuning =
        selectedTuning === 'all' || (song.tuning && song.tuning === selectedTuning);

      return matchSearch && matchDifficulty && matchTuning;
    });
  }, [songs, search, selectedDifficulty, selectedTuning]);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to remove this song from the Vault repertoire?')) {
      return;
    }
    if (onDeleteSong) {
      setDeletingId(id);
      try {
        await onDeleteSong(id);
      } finally {
        setDeletingId(null);
      }
    }
  };

  const getDifficultyBadge = (difficulty?: string | null) => {
    const diff = (difficulty || 'Intermediate').toLowerCase();
    switch (diff) {
      case 'beginner':
        return (
          <span className="px-2 py-0.5 text-[9px] font-black uppercase tracking-wider rounded border bg-emerald-950/60 text-emerald-400 border-emerald-500/30">
            Beginner
          </span>
        );
      case 'advanced':
        return (
          <span className="px-2 py-0.5 text-[9px] font-black uppercase tracking-wider rounded border bg-pink-950/60 text-pink-400 border-pink-500/40 shadow-sm shadow-pink-500/20">
            Advanced
          </span>
        );
      case 'intermediate':
      default:
        return (
          <span className="px-2 py-0.5 text-[9px] font-black uppercase tracking-wider rounded border bg-amber-950/60 text-amber-300 border-amber-500/30">
            Intermediate
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Search & Filter Header Bar */}
      <div className="p-4 bg-[#0e0a1a]/90 border border-cyan-500/20 rounded-xl shadow-lg backdrop-blur-md flex flex-col md:flex-row gap-4 items-center justify-between">
        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400/50 text-xs"></i>
          <input
            type="text"
            placeholder="Search song title or artist..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-[#06040a] border border-cyan-500/20 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 transition-colors"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          )}
        </div>

        {/* Filter Selectors & Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
          {/* Difficulty Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="text-[10px] uppercase font-bold tracking-wider hidden sm:inline">Difficulty:</span>
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              className="bg-[#06040a] border border-cyan-500/20 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-cyan-400 cursor-pointer"
            >
              <option value="all">All Difficulties</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          {/* Tuning Filter */}
          {uniqueTunings.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="text-[10px] uppercase font-bold tracking-wider hidden sm:inline">Tuning:</span>
              <select
                value={selectedTuning}
                onChange={(e) => setSelectedTuning(e.target.value)}
                className="bg-[#06040a] border border-cyan-500/20 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-cyan-400 cursor-pointer"
              >
                <option value="all">All Tunings</option>
                {uniqueTunings.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Curator Action Button for Staff */}
          {canManage && onOpenCurator && (
            <button
              onClick={onOpenCurator}
              className="px-3.5 py-1.5 bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white text-xs font-black uppercase tracking-wider rounded-lg shadow-md shadow-pink-500/20 flex items-center gap-2 transition-all cursor-pointer"
            >
              <i className="fa-solid fa-plus text-[10px]"></i>
              <span>Add Repertoire Song</span>
            </button>
          )}
        </div>
      </div>

      {/* Repertoire Song Grid */}
      {filteredSongs.length === 0 ? (
        <div className="p-12 text-center bg-[#0e0a1a]/40 border border-dashed border-cyan-500/20 rounded-2xl flex flex-col items-center justify-center gap-3">
          <i className="fa-solid fa-compact-disc text-3xl text-cyan-400/30 animate-spin [animation-duration:8s]"></i>
          <h3 className="text-base font-bold text-slate-300">No repertoire songs found</h3>
          <p className="text-xs text-slate-500 max-w-sm">
            {search || selectedDifficulty !== 'all' || selectedTuning !== 'all'
              ? 'Try adjusting your search criteria or resetting the difficulty and tuning filters.'
              : 'The repertoire catalog is currently empty. Curate songs from Songsterr and YouTube to start practice!'}
          </p>
          {(search || selectedDifficulty !== 'all' || selectedTuning !== 'all') && (
            <button
              onClick={() => {
                setSearch('');
                setSelectedDifficulty('all');
                setSelectedTuning('all');
              }}
              className="mt-2 text-xs text-pink-400 hover:text-pink-300 font-bold uppercase tracking-wider underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSongs.map((song) => {
            const isActive = activeSongId === song.id;
            const parsedTracks: string[] = Array.isArray(song.tracks)
              ? song.tracks
              : typeof song.tracks === 'string'
              ? JSON.parse(song.tracks)
              : [];

            return (
              <div
                key={song.id}
                onClick={() => onSelectSong(song)}
                className={`group relative p-5 rounded-xl border transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                  isActive
                    ? 'bg-[#150f29] border-pink-500 shadow-xl shadow-pink-500/15 ring-1 ring-pink-500/50'
                    : 'bg-[#0d0918]/85 hover:bg-[#120d24] border-cyan-500/15 hover:border-cyan-400/50 shadow-md'
                }`}
              >
                {/* Active Indicator Strip */}
                {isActive && (
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-pink-500 via-purple-500 to-cyan-400 rounded-t-xl" />
                )}

                <div>
                  {/* Top Row: Artist & Badges */}
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="text-[11px] font-mono font-bold text-cyan-400 uppercase tracking-widest line-clamp-1">
                      {song.artist}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {getDifficultyBadge(song.difficulty)}
                      {canManage && onDeleteSong && (
                        <button
                          onClick={(e) => handleDelete(e, song.id)}
                          disabled={deletingId === song.id}
                          className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-rose-400 transition-opacity p-1 text-xs"
                          title="Remove song"
                        >
                          <i className={`fa-solid ${deletingId === song.id ? 'fa-spinner fa-spin' : 'fa-trash'}`}></i>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Song Title */}
                  <h3 className="text-lg font-heading font-black text-white group-hover:text-pink-300 transition-colors tracking-wide mb-3 line-clamp-1">
                    {song.title}
                  </h3>

                  {/* Technical Metadata Row (BPM, Tuning) */}
                  <div className="flex flex-wrap items-center gap-2 mb-4 text-[10px] text-slate-400 font-mono">
                    {song.tempoBpm && (
                      <span className="flex items-center gap-1 bg-[#181130] px-2 py-0.5 rounded border border-purple-500/20 text-purple-300">
                        <i className="fa-solid fa-stopwatch text-[9px]"></i>
                        <span>{song.tempoBpm} BPM</span>
                      </span>
                    )}

                    {song.tuning && (
                      <span className="flex items-center gap-1 bg-[#181130] px-2 py-0.5 rounded border border-cyan-500/20 text-cyan-300">
                        <i className="fa-solid fa-sliders text-[9px]"></i>
                        <span>{song.tuning}</span>
                      </span>
                    )}

                    {song.songsterrId && (
                      <span className="flex items-center gap-1 bg-[#181130] px-2 py-0.5 rounded border border-amber-500/20 text-amber-300">
                        <i className="fa-solid fa-file-lines text-[9px]"></i>
                        <span>Songsterr Tab</span>
                      </span>
                    )}
                  </div>

                  {/* Available Instrument Tracks */}
                  {parsedTracks.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-4">
                      {parsedTracks.slice(0, 4).map((track, i) => (
                        <span
                          key={i}
                          className="text-[9px] px-1.5 py-0.5 bg-[#080511] text-slate-400 rounded border border-slate-800"
                        >
                          {track.replace(/\s*\|.*/, '')}
                        </span>
                      ))}
                      {parsedTracks.length > 4 && (
                        <span className="text-[9px] px-1.5 py-0.5 bg-[#080511] text-slate-500 rounded border border-slate-800">
                          +{parsedTracks.length - 4} more
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Bottom Action Footer */}
                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <i className="fa-brands fa-youtube text-red-500"></i>
                    <span>Tutorial Ready</span>
                  </span>

                  <span
                    className={`font-black uppercase tracking-wider text-[11px] flex items-center gap-1.5 transition-transform group-hover:translate-x-1 ${
                      isActive ? 'text-pink-400' : 'text-cyan-400'
                    }`}
                  >
                    <span>{isActive ? 'Practicing' : 'Practice Now'}</span>
                    <i className="fa-solid fa-arrow-right text-[10px]"></i>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
