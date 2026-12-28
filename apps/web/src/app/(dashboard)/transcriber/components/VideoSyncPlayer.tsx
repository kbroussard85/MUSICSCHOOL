'use client';

import React, { useEffect, useRef } from 'react';
import type { NeckCalibration } from '@/lib/transcriber/types';
import { extractYouTubeVideoId } from '@/lib/transcriber/scoreUtils';
import NeckCalibrator from './NeckCalibrator';

interface YouTubePlayerLike {
  getCurrentTime: () => number;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: (e: { target: YouTubePlayerLike }) => void;
          };
        }
      ) => YouTubePlayerLike;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface VideoSyncHandle {
  getTimeMs: () => number;
  seekMs: (ms: number) => void;
  setPlaying: (playing: boolean) => void;
  setRate: (rate: number) => void;
}

interface VideoSyncPlayerProps {
  youtubeUrl: string | null;
  localVideoUrl: string | null;
  syncOffsetMs: number;
  calibrating: boolean;
  neckCalibration: NeckCalibration | null;
  onCalibrationChange: (cal: NeckCalibration) => void;
  onCloseCalibration: () => void;
  onLocalVideoSelected: (file: File) => void;
  videoHandleRef: React.MutableRefObject<VideoSyncHandle>;
  videoElementRef?: React.RefObject<HTMLVideoElement | null>;
}

export default function VideoSyncPlayer({
  youtubeUrl,
  localVideoUrl,
  syncOffsetMs,
  calibrating,
  neckCalibration,
  onCalibrationChange,
  onCloseCalibration,
  onLocalVideoSelected,
  videoHandleRef,
  videoElementRef,
}: VideoSyncPlayerProps) {
  const internalVideoRef = useRef<HTMLVideoElement>(null);
  const htmlVideoRef = videoElementRef ?? internalVideoRef;
  const ytContainerRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YouTubePlayerLike | null>(null);
  const syncOffsetRef = useRef<number>(syncOffsetMs);

  useEffect(() => {
    syncOffsetRef.current = syncOffsetMs;
  }, [syncOffsetMs]);

  const ytVideoId = youtubeUrl ? extractYouTubeVideoId(youtubeUrl) : null;

  // Wire unified imperative clock handle
  useEffect(() => {
    videoHandleRef.current = {
      getTimeMs: () => {
        if (localVideoUrl && htmlVideoRef.current) {
          return htmlVideoRef.current.currentTime * 1000 + syncOffsetRef.current;
        }
        if (ytPlayerRef.current) {
          try {
            return ytPlayerRef.current.getCurrentTime() * 1000 + syncOffsetRef.current;
          } catch {
            return 0;
          }
        }
        return 0;
      },
      seekMs: (ms: number) => {
        const targetSec = Math.max(0, (ms - syncOffsetRef.current) / 1000);
        if (localVideoUrl && htmlVideoRef.current) {
          htmlVideoRef.current.currentTime = targetSec;
        } else if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.seekTo(targetSec, true);
          } catch {
            // ignore
          }
        }
      },
      setPlaying: (playing: boolean) => {
        if (localVideoUrl && htmlVideoRef.current) {
          if (playing) {
            htmlVideoRef.current.play().catch(() => {});
          } else {
            htmlVideoRef.current.pause();
          }
        } else if (ytPlayerRef.current) {
          try {
            if (playing) ytPlayerRef.current.playVideo();
            else ytPlayerRef.current.pauseVideo();
          } catch {
            // ignore
          }
        }
      },
      setRate: (rate: number) => {
        if (localVideoUrl && htmlVideoRef.current) {
          htmlVideoRef.current.playbackRate = rate;
          htmlVideoRef.current.preservesPitch = true;
        } else if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.setPlaybackRate(rate);
          } catch {
            // ignore
          }
        }
      },
    };
  }, [localVideoUrl, ytVideoId, videoHandleRef, htmlVideoRef]);

  // Lazy-load YouTube IFrame API only when a YouTube URL is active
  useEffect(() => {
    if (!ytVideoId || localVideoUrl || !ytContainerRef.current) return;

    let cancelled = false;
    const mountPlayer = () => {
      if (cancelled || !window.YT?.Player || !ytContainerRef.current) return;
      ytPlayerRef.current?.destroy();
      ytPlayerRef.current = new window.YT.Player(ytContainerRef.current, {
        videoId: ytVideoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
        },
      });
    };

    if (window.YT?.Player) {
      mountPlayer();
    } else {
      const existing = document.getElementById('yt-iframe-api');
      if (!existing) {
        const script = document.createElement('script');
        script.id = 'yt-iframe-api';
        script.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(script);
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        mountPlayer();
      };
    }

    return () => {
      cancelled = true;
      ytPlayerRef.current?.destroy();
      ytPlayerRef.current = null;
    };
  }, [ytVideoId, localVideoUrl]);

  return (
    <div className="relative w-full aspect-video bg-[#06040a] rounded-xl border border-cyan-500/25 overflow-hidden shadow-2xl">
      {localVideoUrl ? (
        <video
          ref={htmlVideoRef}
          src={localVideoUrl}
          controls
          playsInline
          className="w-full h-full object-contain bg-black"
        />
      ) : ytVideoId ? (
        <div ref={ytContainerRef} className="w-full h-full" />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 cyber-grid-overlay">
          <div className="w-12 h-12 rounded-xl bg-pink-500/15 border border-pink-500/35 flex items-center justify-center text-pink-400">
            <i className="fa-solid fa-film text-lg" />
          </div>
          <div>
            <p className="font-heading text-sm font-black uppercase tracking-wider text-white">
              Load Video for Sync &amp; Neck Calibration
            </p>
            <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
              Drop a local video file (instant <code className="text-cyan-300">URL.createObjectURL</code>) or launch a YouTube URL from New Transcription.
            </p>
          </div>
          <label className="px-4 py-2 cyber-btn-cyan text-[10px] font-black uppercase tracking-widest cursor-pointer mt-1">
            Load Local Video
            <input
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onLocalVideoSelected(file);
              }}
            />
          </label>
        </div>
      )}

      {/* 2-Click Neck Calibration Overlay */}
      <NeckCalibrator
        enabled={calibrating}
        calibration={neckCalibration}
        onChange={onCalibrationChange}
        onClose={onCloseCalibration}
      />
    </div>
  );
}
