'use client';

import React, { useMemo, useState } from 'react';
import type { NeckCalibration, NeckPoint } from '@/lib/transcriber/types';
import { computeLogFretNormalized } from '@/lib/transcriber/scoreUtils';

interface NeckCalibratorProps {
  enabled: boolean;
  calibration: NeckCalibration | null;
  onChange: (cal: NeckCalibration) => void;
  onClose: () => void;
}

const FRET_MARKERS = [0, 3, 5, 7, 9, 12, 15, 17, 19, 24];

export default function NeckCalibrator({
  enabled,
  calibration,
  onChange,
  onClose,
}: NeckCalibratorProps) {
  const [draftNut, setDraftNut] = useState<NeckPoint | null>(null);

  const fretTicks = useMemo(() => {
    const active = calibration;
    if (!active) return [];
    const vx = active.bridge.x - active.nut.x;
    const vy = active.bridge.y - active.nut.y;
    return FRET_MARKERS.map((fret) => {
      const t = computeLogFretNormalized(fret, active.maxFret || 24);
      return {
        fret,
        x: active.nut.x + vx * t,
        y: active.nut.y + vy * t,
      };
    });
  }, [calibration]);

  if (!enabled) return null;

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const pt: NeckPoint = {
      x: Number(Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))).toFixed(4)),
      y: Number(Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))).toFixed(4)),
    };

    if (!draftNut) {
      setDraftNut(pt);
    } else {
      onChange({
        nut: draftNut,
        bridge: pt,
        maxFret: 24,
      });
      setDraftNut(null);
    }
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col">
      {/* Calibration Banner */}
      <div className="bg-[#06040a]/90 border-b border-cyan-500/35 px-3 py-1.5 flex items-center justify-between text-[10px] font-mono">
        <span className="text-cyan-300 font-bold uppercase tracking-wider">
          {!draftNut
            ? 'Step 1/2: Click the Guitar Nut (Fret 0)'
            : 'Step 2/2: Click the 24th Fret / Bridge'}
        </span>
        <div className="flex items-center gap-2">
          {draftNut && (
            <button
              type="button"
              onClick={() => setDraftNut(null)}
              className="px-2 py-0.5 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 bg-pink-500/20 border border-pink-500/50 text-pink-300 hover:text-white cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>

      {/* Interactive 2-Click SVG Overlay */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        onClick={handleClick}
        className="w-full flex-1 cursor-crosshair bg-black/25"
      >
        {/* Existing Calibration Vector */}
        {calibration && !draftNut && (
          <>
            <line
              x1={calibration.nut.x * 100}
              y1={calibration.nut.y * 100}
              x2={calibration.bridge.x * 100}
              y2={calibration.bridge.y * 100}
              stroke="#00f0ff"
              strokeWidth="0.7"
              strokeDasharray="1.8 1"
            />
            {fretTicks.map((tk) => (
              <g key={tk.fret}>
                <circle
                  cx={tk.x * 100}
                  cy={tk.y * 100}
                  r={tk.fret === 0 || tk.fret === 12 || tk.fret === 24 ? 1.5 : 0.9}
                  fill={tk.fret === 0 ? '#ff007f' : tk.fret === 12 ? '#ffea00' : '#00f0ff'}
                />
                <text
                  x={tk.x * 100}
                  y={tk.y * 100 - 2.2}
                  textAnchor="middle"
                  fontSize="2.8"
                  fill="#f8fafc"
                  fontWeight="700"
                >
                  {tk.fret}
                </text>
              </g>
            ))}
          </>
        )}

        {/* Draft Nut Point */}
        {draftNut && (
          <circle
            cx={draftNut.x * 100}
            cy={draftNut.y * 100}
            r="2"
            fill="#ff007f"
            stroke="#fff"
            strokeWidth="0.5"
          />
        )}
      </svg>
    </div>
  );
}
