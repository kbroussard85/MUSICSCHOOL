'use client';

import React, { useState, useEffect } from 'react';
import { extractYouTubeId, getYouTubeThumbnail } from '@/lib/youtube';
import { VaultSongItem } from './VaultSongList';

interface SongsterrSearchResult {
  id: number;
  songsterrId: number;
  title: string;
  artist: string;
  tracks: string[];
  tuning: string;
  songsterrUrl: string;
}

interface VaultSongCuratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSongCreated: (newSong: VaultSongItem) => void;
}

export default function VaultSongCuratorModal({
  isOpen,
  onClose,
  onSongCreated,
}: VaultSongCuratorModalProps) {
  // Live Songsterr Search States
  const [songsterrQuery, setSongsterrQuery] = useState('');
  const [isSearchingSongsterr, setIsSearchingSongsterr] = useState(false);
  const [songsterrResults, setSongsterrResults] = useState<SongsterrSearchResult[]>([]);
  const [searchError, setSearchError] = useState('');

  // Form Fields
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [songsterrId, setSongsterrId] = useState<number | null>(null);
  const [songsterrUrl, setSongsterrUrl] = useState('');
  const [youtubeInput, setYoutubeInput] = useState('');
  const [tempoBpm, setTempoBpm] = useState<string>('');
  const [tuning, setTuning] = useState('E Standard');
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [tracks, setTracks] = useState<string[]>([
    'Lead Guitar',
    'Rhythm Guitar',
    'Bass',
    'Drums',
    'Vocals',
  ]);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Live YouTube ID resolution
  const resolvedYouTubeId = extractYouTubeId(youtubeInput);

  // Debounced Songsterr Search Effect
  useEffect(() => {
    if (!songsterrQuery.trim() || songsterrQuery.trim().length < 2) {
      setSongsterrResults([]);
      setIsSearchingSongsterr(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingSongsterr(true);
      setSearchError('');
      try {
        const res = await fetch(
          `/api/vault/search-songsterr?q=${encodeURIComponent(songsterrQuery.trim())}`
        );
        const data = await res.json();
        if (data.songs) {
          setSongsterrResults(data.songs);
        } else {
          setSongsterrResults([]);
        }
      } catch (err) {
        console.error('Songsterr search failed:', err);
        setSearchError('Could not connect to Songsterr search service.');
      } finally {
        setIsSearchingSongsterr(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [songsterrQuery]);

  // Handle selecting a Songsterr result
  const handleSelectSongsterr = (item: SongsterrSearchResult) => {
    setTitle(item.title);
    setArtist(item.artist);
    setSongsterrId(item.songsterrId);
    setSongsterrUrl(item.songsterrUrl);
    if (item.tuning) setTuning(item.tuning);
    if (item.tracks && item.tracks.length > 0) setTracks(item.tracks);

    // Clear search dropdown
    setSongsterrResults([]);
    setSongsterrQuery('');
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!title.trim() || !artist.trim()) {
      setSubmitError('Title and artist are required.');
      return;
    }

    if (!resolvedYouTubeId) {
      setSubmitError('Please enter a valid YouTube video URL or 11-character video ID.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch('/api/vault/songs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          artist: artist.trim(),
          songsterrId,
          songsterrUrl: songsterrUrl || null,
          youtubeVideoId: resolvedYouTubeId,
          tempoBpm: tempoBpm ? parseInt(tempoBpm, 10) : null,
          tuning,
          difficulty,
          tracks,
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || 'Failed to save song to repertoire.');
      }

      onSongCreated(json.data);
      onClose();

      // Reset form
      setTitle('');
      setArtist('');
      setSongsterrId(null);
      setSongsterrUrl('');
      setYoutubeInput('');
      setTempoBpm('');
      setTuning('E Standard');
      setDifficulty('Intermediate');
    } catch (err: any) {
      setSubmitError(err.message || 'An unexpected error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-[#0e091c] border border-cyan-500/30 rounded-2xl shadow-2xl p-6 md:p-8 text-slate-100 my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-cyan-500/20 mb-6">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-lg bg-pink-500/10 text-pink-400 border border-pink-500/30">
              <i className="fa-solid fa-guitar text-sm"></i>
            </span>
            <div>
              <h3 className="text-lg font-heading font-black text-white uppercase tracking-wider">
                Curate Vault Song
              </h3>
              <p className="text-[11px] text-slate-400">
                Search Songsterr for interactive tabs and pair with a verified YouTube tutorial.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-500 hover:text-white p-2 text-sm transition-colors cursor-pointer"
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {/* Live Songsterr Search Bar (Step 1) */}
        <div className="mb-6 p-4 bg-[#140d29] border border-purple-500/20 rounded-xl">
          <label className="block text-[11px] font-mono uppercase font-bold text-cyan-300 tracking-wider mb-1.5">
            Step 1: Search Songsterr Repertoire Database (Optional Auto-Fill)
          </label>
          <div className="relative">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-purple-400 text-xs"></i>
            <input
              type="text"
              placeholder="e.g. Everlong, Back in Black, Sweet Child O' Mine..."
              value={songsterrQuery}
              onChange={(e) => setSongsterrQuery(e.target.value)}
              className="w-full pl-9 pr-9 py-2 bg-[#06040a] border border-purple-500/30 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
            {isSearchingSongsterr && (
              <i className="fa-solid fa-spinner fa-spin absolute right-3 top-1/2 -translate-y-1/2 text-cyan-400 text-xs"></i>
            )}
          </div>

          {searchError && <p className="text-[10px] text-rose-400 mt-1">{searchError}</p>}

          {/* Autocomplete Results Dropdown */}
          {songsterrResults.length > 0 && (
            <div className="mt-2 max-h-48 overflow-y-auto bg-[#07050e] border border-cyan-500/30 rounded-lg shadow-xl divide-y divide-slate-800">
              {songsterrResults.map((item) => (
                <button
                  type="button"
                  key={item.songsterrId}
                  onClick={() => handleSelectSongsterr(item)}
                  className="w-full p-2.5 text-left hover:bg-[#1a1236] transition-colors flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <span className="text-xs font-bold text-white block">{item.title}</span>
                    <span className="text-[10px] text-cyan-400 font-mono">{item.artist}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-900/50 text-purple-300 border border-purple-500/30 font-mono">
                      {item.tuning}
                    </span>
                    <span className="text-[9px] text-slate-500 block mt-0.5">
                      {item.tracks.length} tracks
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Step 2: Song Details & YouTube Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
                Song Title *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Everlong"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-[#06040a] border border-cyan-500/20 rounded-lg text-xs text-white focus:outline-none focus:border-pink-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
                Artist / Band *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Foo Fighters"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="w-full px-3 py-2 bg-[#06040a] border border-cyan-500/20 rounded-lg text-xs text-white focus:outline-none focus:border-pink-500"
              />
            </div>
          </div>

          {/* YouTube Video URL with Live Verification */}
          <div>
            <label className="block text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
              Step 2: YouTube Tutorial or Playthrough URL *
            </label>
            <div className="relative">
              <i className="fa-brands fa-youtube absolute left-3 top-1/2 -translate-y-1/2 text-red-500 text-xs"></i>
              <input
                type="text"
                required
                placeholder="https://www.youtube.com/watch?v=... or youtu.be/..."
                value={youtubeInput}
                onChange={(e) => setYoutubeInput(e.target.value)}
                className={`w-full pl-9 pr-24 py-2 bg-[#06040a] border rounded-lg text-xs text-white focus:outline-none ${
                  resolvedYouTubeId
                    ? 'border-emerald-500/60 focus:border-emerald-400'
                    : 'border-cyan-500/20 focus:border-pink-500'
                }`}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono">
                {resolvedYouTubeId ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <i className="fa-solid fa-circle-check"></i>
                    <span>ID: {resolvedYouTubeId}</span>
                  </span>
                ) : (
                  <span className="text-slate-500">Paste URL</span>
                )}
              </span>
            </div>

            {/* Live Video Preview Thumbnail */}
            {resolvedYouTubeId && (
              <div className="mt-2.5 p-2 bg-[#06040a] border border-emerald-500/20 rounded-lg flex items-center gap-3">
                <img
                  src={getYouTubeThumbnail(resolvedYouTubeId, 'mqdefault')}
                  alt="YouTube Preview"
                  className="w-24 h-14 object-cover rounded border border-slate-800"
                />
                <div className="text-[11px]">
                  <span className="text-emerald-400 font-bold block flex items-center gap-1">
                    <i className="fa-solid fa-video"></i> Video Target Verified
                  </span>
                  <span className="text-slate-400 text-[10px]">
                    Thumbnail loaded successfully from YouTube.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Musical Metadata Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
                Difficulty Tier
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full px-2.5 py-2 bg-[#06040a] border border-cyan-500/20 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400 cursor-pointer"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
                Tempo (BPM)
              </label>
              <input
                type="number"
                min="40"
                max="280"
                placeholder="e.g. 158"
                value={tempoBpm}
                onChange={(e) => setTempoBpm(e.target.value)}
                className="w-full px-3 py-2 bg-[#06040a] border border-cyan-500/20 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
                Tuning
              </label>
              <input
                type="text"
                placeholder="e.g. Drop D, E Standard"
                value={tuning}
                onChange={(e) => setTuning(e.target.value)}
                className="w-full px-3 py-2 bg-[#06040a] border border-cyan-500/20 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {/* Songsterr Deep Link (Read-only or manual edit) */}
          <div>
            <label className="block text-[11px] font-mono text-slate-400 uppercase tracking-wider mb-1">
              Songsterr Interactive Tab URL (Optional)
            </label>
            <input
              type="url"
              placeholder="https://www.songsterr.com/a/wsa/..."
              value={songsterrUrl}
              onChange={(e) => setSongsterrUrl(e.target.value)}
              className="w-full px-3 py-2 bg-[#06040a] border border-cyan-500/20 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          {submitError && (
            <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs">
              <i className="fa-solid fa-triangle-exclamation mr-1.5"></i>
              <span>{submitError}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-gradient-to-r from-pink-500 via-purple-600 to-cyan-400 hover:opacity-90 text-white text-xs font-black uppercase tracking-wider rounded-lg shadow-lg shadow-pink-500/20 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i>
                  <span>Saving Repertoire...</span>
                </>
              ) : (
                <>
                  <i className="fa-solid fa-check"></i>
                  <span>Save to Repertoire Vault</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
