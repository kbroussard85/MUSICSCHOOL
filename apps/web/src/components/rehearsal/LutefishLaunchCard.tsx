'use client';

import React, { useState } from 'react';

interface LutefishLaunchCardProps {
  sessionId: string;
  lutefishRoomUrl: string | null;
  hasDevice: boolean;
  canEditRoomUrl: boolean;
  onRoomUrlUpdated?: (newUrl: string) => void;
}

export default function LutefishLaunchCard({
  sessionId,
  lutefishRoomUrl: initialRoomUrl,
  hasDevice,
  canEditRoomUrl,
  onRoomUrlUpdated,
}: LutefishLaunchCardProps) {
  const [roomUrl, setRoomUrl] = useState(initialRoomUrl || '');
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlInput, setUrlInput] = useState(initialRoomUrl || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleLaunchCompanion = () => {
    if (!roomUrl) return;

    // Launch dedicated companion window as specified
    const companionWindow = window.open(
      roomUrl,
      'LutefishJamCompanion',
      'width=1200,height=800,menubar=no,toolbar=no,location=yes,status=no,resizable=yes,scrollbars=yes,noopener,noreferrer'
    );

    if (companionWindow) {
      companionWindow.focus();
    }
  };

  const handleSaveRoomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch(`/api/rehearsals/${sessionId}/lutefish-url`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lutefishRoomUrl: urlInput.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update Lutefish room URL');
      }

      setRoomUrl(data.lutefishRoomUrl || '');
      setEditingUrl(false);
      setSuccessMsg('Lutefish Room URL updated successfully!');
      onRoomUrlUpdated?.(data.lutefishRoomUrl || '');
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error updating room link');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-[#120d24] via-[#0d091b] to-[#080512] border border-cyan-500/25 rounded-sm p-6 relative overflow-hidden shadow-xl shadow-cyan-950/20">
      {/* Decorative neon backdrop glow */}
      <div className="absolute -top-16 -right-16 w-56 h-56 bg-gradient-to-br from-pink-500/10 to-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Meta Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-sm bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <i className="fa-solid fa-tower-broadcast text-lg animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                Lutefish Virtual Rehearsal Hub
              </h2>
              <span className="text-[9px] uppercase px-2 py-0.5 bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-extrabold tracking-widest rounded-xs">
                Ultra-Low Latency
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Live peer-to-peer audio transmission with physical Lutefish Stream hardware.
            </p>
          </div>
        </div>

        {/* Latency & Hardware Stats Pill */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="bg-[#06040a] px-3 py-1.5 border border-cyan-500/20 rounded-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-[10px] font-mono text-emerald-400 font-bold">
              ~4.2ms Audio Buffer
            </span>
          </div>
        </div>
      </div>

      {/* Warning Notice if user does not have registered hardware */}
      {!hasDevice && (
        <div className="mb-5 p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-sm flex items-start gap-3 text-amber-200">
          <i className="fa-solid fa-triangle-exclamation text-amber-400 mt-0.5 text-sm shrink-0" />
          <div className="text-xs">
            <span className="font-bold block text-amber-300">
              Lutefish Stream Hardware Not Detected
            </span>
            <p className="text-[11px] text-amber-200/80 mt-0.5">
              To achieve real-time synchronized group performance, band members require a hardwired
              Lutefish Stream unit. If you already have your unit connected, check off the pre-flight
              hardware item below or register your device.
            </p>
          </div>
        </div>
      )}

      {/* Main Launch Area */}
      <div className="flex flex-col gap-4">
        {roomUrl ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-2">
                <i className="fa-solid fa-signal text-emerald-400" />
                <span className="font-semibold text-slate-200">Live Session Active</span>
                <span className="text-[10px] text-slate-500 font-mono truncate max-w-xs sm:max-w-md">
                  ({roomUrl})
                </span>
              </span>
              <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-mono font-bold">
                Online
              </span>
            </div>

            {/* Launch Companion Window CTA */}
            <button
              type="button"
              onClick={handleLaunchCompanion}
              className="w-full py-4 px-6 bg-gradient-to-r from-pink-500 via-purple-600 to-cyan-500 hover:from-pink-400 hover:via-purple-500 hover:to-cyan-400 text-white font-black text-sm uppercase tracking-widest rounded-sm transition-all shadow-lg shadow-pink-500/25 hover:shadow-cyan-500/30 flex items-center justify-center gap-3 group border border-white/20"
            >
              <i className="fa-solid fa-bolt-lightning text-yellow-300 group-hover:scale-125 transition-transform" />
              <span>⚡ Enter Live Lutefish Jam Room</span>
              <i className="fa-solid fa-arrow-up-right-from-square text-xs opacity-75 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </button>
            <p className="text-[11px] text-center text-slate-400">
              Opens the Lutefish session in a dedicated companion window (1200x800) so you can keep
              your chord charts and repertoire open without audio dropout.
            </p>
          </div>
        ) : (
          <div className="p-6 bg-[#080512] border border-dashed border-white/10 rounded-sm text-center flex flex-col items-center justify-center gap-2">
            <div className="w-12 h-12 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-400 text-xl mb-1">
              <i className="fa-solid fa-satellite-dish animate-pulse" />
            </div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">
              Waiting for Band Director to Initialize Room
            </h4>
            <p className="text-[11px] text-slate-400 max-w-md">
              The room link has not been published for this session yet. Complete your pre-flight
              hardware checklist while waiting for the director to go live.
            </p>
          </div>
        )}

        {/* Director / Staff In-Place Room Link Configuration */}
        {canEditRoomUrl && (
          <div className="mt-2 pt-4 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 font-bold flex items-center gap-1.5">
                <i className="fa-solid fa-user-shield text-pink-400" />
                Director Room Controls
              </span>
              <button
                type="button"
                onClick={() => setEditingUrl(!editingUrl)}
                className="text-[10px] text-cyan-400 hover:text-cyan-300 font-mono underline"
              >
                {editingUrl ? 'Cancel Edit' : roomUrl ? 'Change Room URL' : '+ Set Room URL'}
              </button>
            </div>

            {editingUrl && (
              <form onSubmit={handleSaveRoomUrl} className="mt-3 flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  placeholder="https://app.lutefish.com/session/nxt-..."
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  required
                  className="flex-1 bg-[#06040a] border border-cyan-500/30 text-white text-xs px-3 py-2 rounded-sm focus:outline-none focus:border-cyan-400 font-mono"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-gradient-to-r from-pink-500 to-purple-600 hover:brightness-110 text-white text-xs font-black uppercase tracking-wider rounded-sm transition-all disabled:opacity-50 shrink-0"
                >
                  {saving ? 'Saving...' : 'Update Room'}
                </button>
              </form>
            )}

            {errorMsg && (
              <p className="text-[11px] text-pink-400 mt-2 font-mono flex items-center gap-1">
                <i className="fa-solid fa-circle-exclamation" /> {errorMsg}
              </p>
            )}

            {successMsg && (
              <p className="text-[11px] text-emerald-400 mt-2 font-mono flex items-center gap-1">
                <i className="fa-solid fa-circle-check" /> {successMsg}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
