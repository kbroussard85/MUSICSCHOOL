'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { IAMProfile } from '@/lib/iam';
import PreFlightChecklist from './PreFlightChecklist';
import LutefishLaunchCard from './LutefishLaunchCard';
import RehearsalSetlistDrawer from './RehearsalSetlistDrawer';
import { VaultSongItem } from '@/components/vault/VaultSongList';

export interface RehearsalSessionData {
  id: string;
  bandId: string;
  title: string;
  startTime: string | Date;
  endTime: string | Date;
  isRemote: boolean;
  lutefishRoomUrl: string | null;
  notes: string | null;
  setlistSongIds: string[];
  createdAt: string | Date;
  updatedAt: string | Date;
  band: {
    id: string;
    name: string;
    ageGroup: string;
    scheduleDay: string;
    scheduleSlot: string;
    director: {
      id: string;
      name: string;
      role: string;
      hasLutefishDevice: boolean;
      lutefishUsername: string | null;
      lutefishVerifiedAt: string | null;
    } | null;
    members: Array<{
      id: string;
      instrument?: string | null;
      student: {
        id: string;
        name: string;
        instrument: string | null;
        hasLutefishDevice: boolean;
        lutefishUsername: string | null;
        lutefishVerifiedAt: string | null;
      };
    }>;
  };
  songs: VaultSongItem[];
}

interface RehearsalRoomViewProps {
  initialSession: RehearsalSessionData;
  profile: IAMProfile;
}

export default function RehearsalRoomView({
  initialSession,
  profile,
}: RehearsalRoomViewProps) {
  const [session, setSession] = useState<RehearsalSessionData>(initialSession);
  const [userHasDevice, setUserHasDevice] = useState<boolean>(
    profile.hasLutefishDevice ?? false
  );
  const [countdownText, setCountdownText] = useState<string>('');
  const [sessionStatus, setSessionStatus] = useState<'UPCOMING' | 'LIVE' | 'PAST'>('UPCOMING');

  const canEditRoomUrl =
    profile.role === 'ADMIN' ||
    profile.role === 'DIRECTOR' ||
    profile.role === 'INSTRUCTOR';

  // Live timer countdown
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date().getTime();
      const start = new Date(session.startTime).getTime();
      const end = new Date(session.endTime).getTime();

      if (now < start) {
        setSessionStatus('UPCOMING');
        const diff = start - now;
        const mins = Math.floor(diff / (1000 * 60));
        const hours = Math.floor(mins / 60);
        const remMins = mins % 60;
        if (hours > 0) {
          setCountdownText(`Starts in ${hours}h ${remMins}m`);
        } else {
          setCountdownText(`Starts in ${mins}m`);
        }
      } else if (now >= start && now <= end) {
        setSessionStatus('LIVE');
        const diff = end - now;
        const mins = Math.floor(diff / (1000 * 60));
        setCountdownText(`Live • ${mins}m remaining`);
      } else {
        setSessionStatus('PAST');
        setCountdownText('Session Concluded');
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 15000);
    return () => clearInterval(interval);
  }, [session.startTime, session.endTime]);

  const handleRoomUrlUpdated = (newUrl: string) => {
    setSession((prev) => ({
      ...prev,
      lutefishRoomUrl: newUrl,
    }));
  };

  const handleDeviceStatusChanged = (hasDevice: boolean) => {
    setUserHasDevice(hasDevice);
  };

  // Calculate readiness of band members
  const members = session.band?.members || [];
  const readyMembersCount = members.filter((m) => m.student.hasLutefishDevice).length;
  const totalRosterCount = members.length;

  return (
    <div className="flex-1 flex flex-col bg-[#06040a] min-h-screen text-slate-100 font-sans">
      {/* Top Breadcrumb & Status Ribbon */}
      <div className="border-b border-cyan-500/15 bg-[#0b0814]/80 backdrop-blur-md px-6 py-4 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="w-8 h-8 rounded-sm bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white hover:border-cyan-500/40 transition-all"
              title="Return to Dashboard"
            >
              <i className="fa-solid fa-arrow-left text-xs" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-black tracking-widest text-pink-400">
                  {session.band?.name || 'Cohort Rehearsal'}
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-[10px] uppercase font-bold text-slate-400">
                  {session.band?.ageGroup} Cohort
                </span>
              </div>
              <h1 className="text-lg md:text-xl font-black text-white tracking-tight">
                {session.title}
              </h1>
            </div>
          </div>

          {/* Right Status Badges */}
          <div className="flex items-center gap-3">
            <div
              className={`px-3 py-1.5 rounded-sm border text-xs font-black uppercase tracking-wider flex items-center gap-2 ${
                sessionStatus === 'LIVE'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 shadow-sm shadow-emerald-500/20'
                  : sessionStatus === 'UPCOMING'
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-white/5 border-white/10 text-slate-400'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  sessionStatus === 'LIVE'
                    ? 'bg-emerald-400 animate-ping'
                    : sessionStatus === 'UPCOMING'
                    ? 'bg-cyan-400 animate-pulse'
                    : 'bg-slate-500'
                }`}
              />
              <span>{countdownText}</span>
            </div>

            <div className="hidden sm:flex items-center gap-2 bg-[#06040a] px-3 py-1.5 border border-white/10 rounded-sm text-xs font-mono text-slate-300">
              <i className="fa-regular fa-clock text-pink-400 text-xs" />
              <span>{session.band?.scheduleSlot || 'Rehearsal Block'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="max-w-7xl mx-auto w-full px-6 py-6 flex flex-col gap-6">
        {/* Session Director Notes (if present) */}
        {session.notes && (
          <div className="p-4 bg-purple-950/20 border border-purple-500/30 rounded-sm flex items-start gap-3">
            <i className="fa-solid fa-clipboard-list text-purple-400 text-base mt-0.5 shrink-0" />
            <div>
              <span className="text-[10px] uppercase font-black tracking-widest text-purple-300 block">
                Director Session Brief
              </span>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">{session.notes}</p>
            </div>
          </div>
        )}

        {/* 2-Column Dashboard: Band Roster on Left, Lutefish Launch + Pre-Flight on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Band Roster & Hardware Readiness (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <div className="bg-[#0b0814] border border-cyan-500/20 rounded-sm p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-white/5 pb-3">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-users text-cyan-400 text-xs" />
                  <h3 className="text-xs font-black uppercase tracking-widest text-cyan-300">
                    Band Roster & Readiness
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {readyMembersCount}/{totalRosterCount} Ready
                </span>
              </div>

              {/* Band Director */}
              {session.band?.director && (
                <div className="p-3 bg-[#120d24] border border-purple-500/25 rounded-sm flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center font-black text-xs text-white">
                      {session.band.director.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">
                          {session.band.director.name}
                        </span>
                        <span className="text-[8px] bg-pink-500/20 text-pink-400 border border-pink-500/30 px-1 py-0.2 rounded-xs uppercase font-extrabold">
                          Director
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 block">
                        Band Leader & Audio Supervisor
                      </span>
                    </div>
                  </div>

                  <span
                    className={`text-[9px] uppercase px-2 py-0.5 rounded-xs font-mono font-bold border flex items-center gap-1 ${
                      session.band.director.hasLutefishDevice
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                    }`}
                  >
                    <i
                      className={`fa-solid ${
                        session.band.director.hasLutefishDevice ? 'fa-check' : 'fa-hourglass-start'
                      } text-[8px]`}
                    />
                    {session.band.director.hasLutefishDevice ? 'Host Ready' : 'Pending'}
                  </span>
                </div>
              )}

              {/* Member List */}
              <div className="flex flex-col gap-2">
                {members.length > 0 ? (
                  members.map((member) => {
                    const student = member.student;
                    const isReady = student.hasLutefishDevice;
                    const instrument = member.instrument || student.instrument || 'Musician';

                    return (
                      <div
                        key={member.id}
                        className="p-3 bg-[#0f0b1d] border border-white/5 rounded-sm flex items-center justify-between hover:border-cyan-500/20 transition-all"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-[11px] font-black text-slate-200">
                            {student.name.charAt(0)}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-slate-200 block">
                              {student.name}
                            </span>
                            <span className="text-[10px] text-cyan-400 font-mono">
                              {instrument}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`text-[9px] uppercase px-2 py-0.5 rounded-xs font-mono font-bold border flex items-center gap-1 ${
                            isReady
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                              : 'bg-white/5 border-white/10 text-slate-500'
                          }`}
                        >
                          <i
                            className={`fa-solid ${
                              isReady ? 'fa-circle-check text-emerald-400' : 'fa-circle text-slate-600'
                            } text-[8px]`}
                          />
                          {isReady ? 'Hardware Ready' : 'Not Connected'}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-[11px] text-slate-500 text-center py-4">
                    No members assigned to this cohort.
                  </p>
                )}
              </div>

              {/* Hardware Spec Explainer */}
              <div className="p-3 bg-[#06040a] border border-white/5 rounded-sm text-[11px] text-slate-400 flex flex-col gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <i className="fa-solid fa-bolt text-yellow-400" />
                  Lutefish Stream Protocol
                </span>
                <p className="text-[10px] text-slate-400 leading-normal">
                  Band audio streams point-to-point without going through central cloud servers,
                  yielding acoustic latency comparable to standing 6 feet from an amplifier.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Lutefish Launch Card + Pre-Flight Hardware Checklist (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            <LutefishLaunchCard
              sessionId={session.id}
              lutefishRoomUrl={session.lutefishRoomUrl}
              hasDevice={userHasDevice}
              canEditRoomUrl={canEditRoomUrl}
              onRoomUrlUpdated={handleRoomUrlUpdated}
            />

            <PreFlightChecklist
              sessionId={session.id}
              hasDevice={userHasDevice}
              onDeviceStatusChanged={handleDeviceStatusChanged}
            />
          </div>
        </div>

        {/* Bottom Section: Setlist & Practice Engine Repertoire */}
        <RehearsalSetlistDrawer songs={session.songs || []} />
      </div>
    </div>
  );
}
