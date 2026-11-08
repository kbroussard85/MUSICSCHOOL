'use client';

import React, { useState, useEffect } from 'react';

interface PreFlightChecklistProps {
  sessionId: string;
  hasDevice: boolean;
  onDeviceStatusChanged?: (hasDevice: boolean) => void;
}

interface ChecklistState {
  ethernet: boolean;
  audioInterface: boolean;
  headphones: boolean;
  streamDevice: boolean;
}

const CHECKLIST_ITEMS = [
  {
    id: 'ethernet' as keyof ChecklistState,
    title: 'Cat6 Hardwired Ethernet Connected',
    badge: 'Mandatory',
    desc: 'Wi-Fi induces packet jitter and buffer underruns. Direct Ethernet to router/switch is required.',
    icon: 'fa-network-wired',
  },
  {
    id: 'headphones' as keyof ChecklistState,
    title: 'Wired Studio Headphones (No Bluetooth)',
    badge: 'Mandatory',
    desc: 'Bluetooth adds 120-200ms latency. Use closed-back wired 3.5mm or 1/4" studio headphones.',
    icon: 'fa-headphones',
  },
  {
    id: 'audioInterface' as keyof ChecklistState,
    title: 'Instrument / Mic Input Gain Staged',
    badge: 'Audio Stage',
    desc: 'Connect to interface input 1 or Lutefish Stream input. Ensure peak signals do not clip (below 0dB).',
    icon: 'fa-sliders',
  },
  {
    id: 'streamDevice' as keyof ChecklistState,
    title: 'Lutefish Stream Hardware Online',
    badge: 'Hardware Sync',
    desc: 'Physical Lutefish Stream unit powered on, LED indicator solid green, synchronized to room.',
    icon: 'fa-microchip',
  },
];

export default function PreFlightChecklist({
  sessionId,
  hasDevice,
  onDeviceStatusChanged,
}: PreFlightChecklistProps) {
  const storageKey = `nxt_preflight_${sessionId}`;

  const [checklist, setChecklist] = useState<ChecklistState>({
    ethernet: false,
    audioInterface: false,
    headphones: false,
    streamDevice: false,
  });

  const [savingDevice, setSavingDevice] = useState(false);
  const [deviceOwned, setDeviceOwned] = useState(hasDevice);

  useEffect(() => {
    setDeviceOwned(hasDevice);
  }, [hasDevice]);

  // Load saved state from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setChecklist(JSON.parse(saved));
      }
    } catch (e) {
      console.warn('Could not read preflight checklist from localStorage:', e);
    }
  }, [storageKey]);

  const toggleCheck = (id: keyof ChecklistState) => {
    const nextState = {
      ...checklist,
      [id]: !checklist[id],
    };
    setChecklist(nextState);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextState));
    } catch (e) {
      console.warn('Could not write preflight checklist to localStorage:', e);
    }
  };

  const completedCount = Object.values(checklist).filter(Boolean).length;
  const totalCount = CHECKLIST_ITEMS.length;
  const isFullyReady = completedCount === totalCount;
  const percentage = Math.round((completedCount / totalCount) * 100);

  const toggleDeviceStatus = async () => {
    setSavingDevice(true);
    const newStatus = !deviceOwned;
    try {
      const res = await fetch('/api/user/lutefish-status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hasLutefishDevice: newStatus }),
      });
      if (res.ok) {
        setDeviceOwned(newStatus);
        if (newStatus && !checklist.streamDevice) {
          toggleCheck('streamDevice');
        }
        onDeviceStatusChanged?.(newStatus);
      }
    } catch (err) {
      console.error('Error toggling device status:', err);
    } finally {
      setSavingDevice(false);
    }
  };

  return (
    <div className="bg-[#0e0a1a] border border-cyan-500/20 rounded-sm p-5 flex flex-col gap-5 relative overflow-hidden">
      {/* Decorative cyber grid accent */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 rounded-full blur-2xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            <h3 className="text-xs font-black uppercase tracking-widest text-cyan-300">
              Pre-Flight Hardware Checklist
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Complete calibration before entering the low-latency Lutefish audio stream.
          </p>
        </div>

        {/* Readiness Meter */}
        <div className="flex items-center gap-3 bg-[#080611] px-3.5 py-2 border border-white/10 rounded-sm">
          <div className="text-right">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
              Readiness
            </span>
            <span
              className={`text-xs font-black tracking-wider ${
                isFullyReady ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {completedCount} / {totalCount} CHECKED
            </span>
          </div>
          <div className="w-10 h-10 rounded-full border-2 border-white/10 flex items-center justify-center font-black text-xs relative">
            <svg className="w-10 h-10 absolute inset-0 -rotate-90" viewBox="0 0 36 36">
              <path
                className="text-white/10"
                strokeWidth="3.5"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className={isFullyReady ? 'text-emerald-400' : 'text-cyan-400'}
                strokeDasharray={`${percentage}, 100`}
                strokeWidth="3.5"
                strokeLinecap="round"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
            <span className="text-[10px] text-slate-200">{percentage}%</span>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-[#151026] h-1.5 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            isFullyReady
              ? 'bg-gradient-to-r from-emerald-500 to-cyan-400 shadow-md shadow-emerald-500/50'
              : 'bg-gradient-to-r from-cyan-500 to-pink-500'
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Checklist Items */}
      <div className="flex flex-col gap-3">
        {CHECKLIST_ITEMS.map((item) => {
          const isChecked = checklist[item.id];
          return (
            <div
              key={item.id}
              onClick={() => toggleCheck(item.id)}
              className={`p-3.5 border transition-all cursor-pointer rounded-sm flex items-start gap-3.5 select-none ${
                isChecked
                  ? 'bg-emerald-950/20 border-emerald-500/40 text-slate-200'
                  : 'bg-[#120e24]/70 border-white/5 hover:border-cyan-500/30 text-slate-400'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-sm flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                  isChecked
                    ? 'bg-emerald-500 text-black shadow-sm shadow-emerald-500/40'
                    : 'border border-slate-600 bg-[#080611]'
                }`}
              >
                {isChecked && <i className="fa-solid fa-check text-[11px] font-black" />}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-xs font-bold tracking-wide ${
                      isChecked ? 'text-white line-through opacity-85' : 'text-slate-200'
                    }`}
                  >
                    {item.title}
                  </span>
                  <span
                    className={`text-[9px] uppercase px-1.5 py-0.5 rounded-xs font-semibold ${
                      item.badge === 'Mandatory'
                        ? 'bg-pink-500/20 text-pink-400 border border-pink-500/30'
                        : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                    }`}
                  >
                    {item.badge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  {item.desc}
                </p>
              </div>

              <i
                className={`fa-solid ${item.icon} text-sm self-center ${
                  isChecked ? 'text-emerald-400' : 'text-slate-600'
                }`}
              />
            </div>
          );
        })}
      </div>

      {/* Hardware Profile Sync Quick-Action */}
      <div className="pt-2 border-t border-white/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[#0a0715] p-3 rounded-sm border border-cyan-500/10">
        <div className="flex items-center gap-2.5">
          <i
            className={`fa-solid ${
              deviceOwned ? 'fa-circle-check text-emerald-400' : 'fa-circle-exclamation text-amber-400'
            } text-sm`}
          />
          <div>
            <span className="text-[11px] font-bold text-slate-200 block">
              Lutefish Hardware Profile Status
            </span>
            <span className="text-[10px] text-slate-400">
              {deviceOwned
                ? 'Your student profile is registered with Lutefish Stream hardware.'
                : 'Not flagged as having a Lutefish Stream unit.'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleDeviceStatus}
          disabled={savingDevice}
          className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-sm transition-all border shrink-0 ${
            deviceOwned
              ? 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
              : 'bg-gradient-to-r from-pink-500 to-purple-600 hover:brightness-110 text-white border-pink-400/40 shadow-sm shadow-pink-500/20'
          }`}
        >
          {savingDevice
            ? 'Updating...'
            : deviceOwned
            ? 'Unregister Device'
            : 'Register Lutefish Device'}
        </button>
      </div>
    </div>
  );
}
