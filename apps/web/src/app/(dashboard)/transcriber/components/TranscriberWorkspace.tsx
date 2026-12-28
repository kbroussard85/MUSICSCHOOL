'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type {
  DurationValue,
  GuitarStringNumber,
  NeckCalibration,
  ScoreEvent,
  TechniqueTag,
  TranscriptionRecordDTO,
  TranscriptionScorePayload,
} from '@/lib/transcriber/types';
import {
  fretToMidi,
  parseTuningToMidi,
  recalculateScoreTimings,
  stepDuration,
  swapStringPreservePitch,
  toggleTechnique,
} from '@/lib/transcriber/scoreUtils';
import { scorePayloadToMusicXml } from '@/lib/transcriber/musicxml';
import VideoSyncPlayer, { type VideoSyncHandle } from './VideoSyncPlayer';
import AudioEngine, { type AudioClockHandle } from './AudioEngine';
import ShorthandBar from './ShorthandBar';
import TabKeyboardEditor from './TabKeyboardEditor';

const AlphaTabView = dynamic(() => import('./AlphaTabView'), {
  ssr: false,
  loading: () => (
    <div className="bg-[#0b0813]/95 border border-cyan-500/20 rounded-xl p-6 text-center text-xs font-mono text-slate-400">
      Lazy-loading alphaTab renderer...
    </div>
  ),
});

interface TranscriberWorkspaceProps {
  initialScores: TranscriptionRecordDTO[];
  sampleScore: TranscriptionScorePayload;
  sampleMusicXml: string;
  dbReady: boolean;
}

export default function TranscriberWorkspace({
  initialScores,
  sampleScore,
  sampleMusicXml,
  dbReady,
}: TranscriberWorkspaceProps) {
  const [savedScores, setSavedScores] = useState<TranscriptionRecordDTO[]>(initialScores);
  const [activeRecordId, setActiveRecordId] = useState<string>('sample');
  const [score, setScore] = useState<TranscriptionScorePayload>(sampleScore);
  const [musicXml, setMusicXml] = useState<string>(sampleMusicXml);

  // History stacks for Undo / Redo
  const [undoStack, setUndoStack] = useState<TranscriptionScorePayload[]>([]);
  const [redoStack, setRedoStack] = useState<TranscriptionScorePayload[]>([]);

  // Selection state
  const [selectedMeasureIdx, setSelectedMeasureIdx] = useState<number>(0);
  const [selectedEventIdx, setSelectedEventIdx] = useState<number>(0);
  const [selectedString, setSelectedString] = useState<GuitarStringNumber>(3);

  // Transport, Loop & Video Sync state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playheadMs, setPlayheadMs] = useState<number>(0);
  const [rate, setRate] = useState<number>(1);
  const [loopStartIdx, setLoopStartIdx] = useState<number>(0);
  const [loopEndIdx, setLoopEndIdx] = useState<number>(Math.max(0, sampleScore.measures.length - 1));
  const [speedTrainerEnabled, setSpeedTrainerEnabled] = useState<boolean>(false);
  const [trainerStepPct, setTrainerStepPct] = useState<number>(5);
  const [trainerTargetPct, setTrainerTargetPct] = useState<number>(100);
  const [syncOffsetMs, setSyncOffsetMs] = useState<number>(0);

  // Media, Pipeline Options & Calibration
  const [youtubeUrl, setYoutubeUrl] = useState<string | null>(null);
  const [localVideoFile, setLocalVideoFile] = useState<File | null>(null);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [isolateGuitar, setIsolateGuitar] = useState<boolean>(true);
  const [songReference, setSongReference] = useState<string>('');
  const [calibrating, setCalibrating] = useState<boolean>(false);
  const [neckCalibration, setNeckCalibration] = useState<NeckCalibration | null>(
    sampleScore.neckCalibration ?? null
  );
  const [workerJob, setWorkerJob] = useState<{
    jobId: string;
    status: string;
    progress: number;
    stageMessage: string;
    error?: string | null;
  } | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState<boolean>(false);

  // New Job modal & notifications
  const [newJobOpen, setNewJobOpen] = useState<boolean>(false);
  const [jobTitle, setJobTitle] = useState<string>('');
  const [jobYoutubeUrl, setJobYoutubeUrl] = useState<string>('');
  const [jobSongReference, setJobSongReference] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const clockDisplayRef = useRef<HTMLSpanElement>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoHandleRef = useRef<VideoSyncHandle>({
    getTimeMs: () => 0,
    seekMs: () => {},
    setPlaying: () => {},
    setRate: () => {},
  });
  const audioHandleRef = useRef<AudioClockHandle>({
    getTimeMs: () => 0,
    seekMs: () => {},
    isPlaying: () => false,
  });

  // Clean up object URL when replaced or unmounted
  useEffect(() => {
    return () => {
      if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
    };
  }, [localVideoUrl]);

  // Low-frequency UI cursor sync (~12 Hz) only while playing so ShorthandBar highlights live
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setPlayheadMs(audioHandleRef.current.getTimeMs());
    }, 80);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  }, []);

  const workerBaseUrl = (
    process.env.NEXT_PUBLIC_TRANSCRIBER_WORKER_URL || 'http://127.0.0.1:8000'
  ).replace(/\/$/, '');

  const activeJobId = workerJob?.jobId ?? null;
  const activeJobStatus = workerJob?.status ?? null;

  // Poll local Python worker status while a local video job is queued/processing
  useEffect(() => {
    if (!activeJobId) return;
    if (activeJobStatus !== 'QUEUED' && activeJobStatus !== 'PROCESSING') return;

    let cancelled = false;

    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`${workerBaseUrl}/status/${encodeURIComponent(activeJobId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;

        setWorkerJob({
          jobId: activeJobId,
          status: data.status,
          progress: typeof data.progress === 'number' ? data.progress : 0,
          stageMessage: typeof data.stageMessage === 'string' ? data.stageMessage : '',
          error: typeof data.error === 'string' ? data.error : null,
        });

        if (data.status === 'READY' && data.result) {
          const resultScore = data.result as TranscriptionScorePayload;
          setScore(resultScore);
          setMusicXml(
            typeof data.musicXml === 'string'
              ? data.musicXml
              : scorePayloadToMusicXml(resultScore)
          );
          setSelectedMeasureIdx(0);
          setSelectedEventIdx(0);
          setLoopStartIdx(0);
          setLoopEndIdx(Math.max(0, resultScore.measures.length - 1));
          showToast('Local transcription complete — loaded into tab studio!');
        } else if (data.status === 'FAILED' || data.status === 'error') {
          showToast(data.error?.split('\n')[0] || 'Worker transcription failed — check Terminal 1 logs.');
        }
      } catch {
        if (!cancelled) {
          setWorkerJob((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'FAILED',
                  stageMessage: 'Lost connection to worker',
                  error: `Cannot reach ${workerBaseUrl}. Check that uvicorn is running.`,
                }
              : null
          );
        }
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeJobId, activeJobStatus, workerBaseUrl, showToast]);

  const handleTranscribeLocalVideo = async () => {
    if (!localVideoFile) {
      showToast('Load a local video file first.');
      return;
    }

    setUploadingVideo(true);
    try {
      const formData = new FormData();
      formData.append('file', localVideoFile);
      formData.append('title', localVideoFile.name.replace(/\.[^/.]+$/, '') || 'Local Video Study');
      formData.append('isolateGuitar', String(isolateGuitar));
      if (songReference.trim()) {
        formData.append('songReference', songReference.trim());
      }
      if (neckCalibration) {
        formData.append('neckCalibration', JSON.stringify(neckCalibration));
      }

      const res = await fetch(`${workerBaseUrl}/transcribe-file`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Worker HTTP ${res.status}: ${errText}`);
      }

      const job = await res.json();
      setWorkerJob({
        jobId: job.jobId,
        status: job.status || 'QUEUED',
        progress: typeof job.progress === 'number' ? job.progress : 0,
        stageMessage: job.stageMessage || 'Uploaded — starting pipeline',
        error: null,
      });
      showToast('Video uploaded to local Python worker — watch Terminal 1 for live logs!');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `Could not reach ${workerBaseUrl}/transcribe-file`;
      setWorkerJob({
        jobId: 'error',
        status: 'FAILED',
        progress: 0,
        stageMessage: 'Worker offline',
        error: `${msg} (Make sure uvicorn is running on ${workerBaseUrl})`,
      });
      showToast(`Worker unreachable at ${workerBaseUrl}`);
    } finally {
      setUploadingVideo(false);
    }
  };

  const tuningMidi = useMemo(() => parseTuningToMidi(score.tuning), [score.tuning]);

  const commitScore = useCallback((nextScore: TranscriptionScorePayload) => {
    const timed = recalculateScoreTimings(nextScore);
    setUndoStack((prev) => [...prev.slice(-29), score]);
    setRedoStack([]);
    setScore(timed);
    setMusicXml(scorePayloadToMusicXml(timed));
  }, [score]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, score]);
    setScore(prev);
    setMusicXml(scorePayloadToMusicXml(prev));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, score]);
    setScore(next);
    setMusicXml(scorePayloadToMusicXml(next));
  };

  const activeMeasure = score.measures[selectedMeasureIdx] ?? score.measures[0];

  const updateEvent = (
    measureIdx: number,
    eventIdx: number,
    updater: (ev: ScoreEvent) => ScoreEvent
  ) => {
    const nextMeasures = score.measures.map((m, mIdx) => {
      if (mIdx !== measureIdx) return m;
      return {
        ...m,
        events: m.events.map((ev, eIdx) => (eIdx === eventIdx ? updater(ev) : ev)),
      };
    });
    commitScore({ ...score, measures: nextMeasures });
  };

  const handleSetFret = (eventIdx: number, stringNum: GuitarStringNumber, fret: number) => {
    updateEvent(selectedMeasureIdx, eventIdx, (ev) => {
      const clampedFret = Math.max(0, Math.min(24, fret));
      const existingIdx = ev.notes.findIndex((n) => n.string === stringNum);
      const nextNotes = [...ev.notes];
      if (existingIdx >= 0) {
        nextNotes[existingIdx] = {
          ...nextNotes[existingIdx],
          fret: clampedFret,
          midiPitch: fretToMidi(stringNum, clampedFret, tuningMidi),
        };
      } else {
        nextNotes.push({
          string: stringNum,
          fret: clampedFret,
          midiPitch: fretToMidi(stringNum, clampedFret, tuningMidi),
          velocity: 0.88,
          techniques: [],
          confidence: 1,
        });
      }
      return { ...ev, isRest: false, notes: nextNotes };
    });
  };

  const handleDeleteNote = (eventIdx: number, stringNum: GuitarStringNumber) => {
    updateEvent(selectedMeasureIdx, eventIdx, (ev) => {
      const nextNotes = ev.notes.filter((n) => n.string !== stringNum);
      return { ...ev, isRest: nextNotes.length === 0, notes: nextNotes };
    });
  };

  const handleSwapString = (
    eventIdx: number,
    stringNum: GuitarStringNumber,
    direction: -1 | 1
  ) => {
    const targetString = (stringNum + direction) as GuitarStringNumber;
    if (targetString < 1 || targetString > 6) return;
    const ev = activeMeasure.events[eventIdx];
    const existing = ev?.notes.find((n) => n.string === stringNum);
    if (!existing) return;

    const swapped = swapStringPreservePitch(existing, targetString, tuningMidi);
    if (!swapped) {
      showToast(`Pitch out of fret range (0–24) on string ${targetString}`);
      return;
    }

    updateEvent(selectedMeasureIdx, eventIdx, (curEv) => ({
      ...curEv,
      notes: curEv.notes
        .filter((n) => n.string !== stringNum && n.string !== targetString)
        .concat(swapped),
    }));
    setSelectedString(targetString);
  };

  const handleSetDuration = (eventIdx: number, duration: DurationValue) => {
    updateEvent(selectedMeasureIdx, eventIdx, (ev) => ({ ...ev, duration }));
  };

  const handleStepDuration = (eventIdx: number, delta: -1 | 1) => {
    updateEvent(selectedMeasureIdx, eventIdx, (ev) => ({
      ...ev,
      duration: stepDuration(ev.duration, delta),
    }));
  };

  const handleToggleTechnique = (
    eventIdx: number,
    stringNum: GuitarStringNumber,
    tag: TechniqueTag
  ) => {
    updateEvent(selectedMeasureIdx, eventIdx, (ev) => ({
      ...ev,
      notes: ev.notes.map((n) => {
        if (n.string !== stringNum) return n;
        const techniques = toggleTechnique(n.techniques, tag);
        return {
          ...n,
          techniques,
          ...(tag === 'bend' && techniques.includes('bend') && !n.bendCents
            ? { bendCents: 200 }
            : {}),
        };
      }),
    }));
  };

  const handleLoadRecord = (id: string) => {
    setActiveRecordId(id);
    if (id === 'sample') {
      setScore(sampleScore);
      setMusicXml(sampleMusicXml);
      setSyncOffsetMs(0);
      setYoutubeUrl(null);
      setNeckCalibration(sampleScore.neckCalibration ?? null);
      setSelectedMeasureIdx(0);
      setSelectedEventIdx(0);
      setLoopStartIdx(0);
      setLoopEndIdx(Math.max(0, sampleScore.measures.length - 1));
      return;
    }
    const found = savedScores.find((r) => r.id === id);
    if (!found) return;
    setSyncOffsetMs(found.syncOffsetMs);
    setYoutubeUrl(found.sourceUrl);
    setNeckCalibration(found.neckCalibration);
    if (found.scoreJson) {
      setScore(found.scoreJson);
      setMusicXml(found.musicXml || scorePayloadToMusicXml(found.scoreJson));
      setLoopStartIdx(0);
      setLoopEndIdx(Math.max(0, found.scoreJson.measures.length - 1));
    }
    setSelectedMeasureIdx(0);
    setSelectedEventIdx(0);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        title: score.title,
        syncOffsetMs,
        neckCalibration,
        scoreJson: { ...score, syncOffsetMs, neckCalibration },
      };

      if (activeRecordId === 'sample') {
        const res = await fetch('/api/transcriber', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, sourceType: 'sample' }),
        });
        if (!res.ok) throw new Error('Save failed (ensure DB schema is pushed)');
        const json = await res.json();
        const created = json.data as TranscriptionRecordDTO;
        setSavedScores((prev) => [created, ...prev]);
        setActiveRecordId(created.id);
        showToast('Saved new score to database');
      } else {
        const res = await fetch(`/api/transcriber/${activeRecordId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error('Update failed');
        const json = await res.json();
        const updated = json.data as TranscriptionRecordDTO;
        setSavedScores((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        showToast('Changes saved to PostgreSQL');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save right now');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/transcriber', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: jobTitle.trim() || 'YouTube Transcription',
          sourceType: jobYoutubeUrl.trim() ? 'youtube' : 'sample',
          sourceUrl: jobYoutubeUrl.trim() || null,
          neckCalibration,
          isolateGuitar,
          songReference: jobSongReference.trim() || null,
          dispatchWorker: Boolean(jobYoutubeUrl.trim()),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not create job');
      const created = json.data as TranscriptionRecordDTO;
      setSavedScores((prev) => [created, ...prev]);
      setActiveRecordId(created.id);
      if (jobYoutubeUrl.trim()) setYoutubeUrl(jobYoutubeUrl.trim());
      if (jobSongReference.trim()) setSongReference(jobSongReference.trim());
      setNewJobOpen(false);
      setJobTitle('');
      setJobYoutubeUrl('');
      setJobSongReference('');
      showToast(
        json.workerNote ||
          (json.workerDispatched
            ? 'Dispatched to local Python FastAPI worker!'
            : 'Created study score')
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create job');
    } finally {
      setSaving(false);
    }
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Studio Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-cyan-500/20 pb-5">
        <div>
          <span className="text-[10px] font-mono font-black uppercase tracking-[0.24em] text-pink-500 block mb-1">
            Nxt Stage Music &bull; AI Transcription Lab
          </span>
          <h1 className="font-heading text-2xl md:text-3xl font-black uppercase tracking-wide text-white">
            Guitar Transcriber &amp; Tab Studio
          </h1>
          {!dbReady && (
            <p className="text-[10px] font-mono text-amber-300 mt-1">
              Running offline sample mode — run <code className="text-white">npm run db:push</code> when Postgres is ready to persist scores.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeRecordId}
            onChange={(e) => handleLoadRecord(e.target.value)}
            className="bg-[#0b0813] border border-cyan-500/30 px-3 py-2 text-xs font-mono text-slate-100"
            aria-label="Select transcription score"
          >
            <option value="sample">Solo Study #1 (Built-in Sample)</option>
            {savedScores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} [{s.status}]
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setNewJobOpen(true)}
            className="px-3.5 py-2 cyber-btn-cyan text-[10px] font-black uppercase tracking-wider cursor-pointer"
          >
            + New Job
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-4 py-2 cyber-btn-pink text-[10px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>

          <button
            type="button"
            onClick={() =>
              downloadFile(musicXml, `${score.title.replace(/\s+/g, '_')}.musicxml`, 'application/xml')
            }
            className="px-3 py-2 border border-slate-700 bg-[#0b0813] hover:border-cyan-400 text-[10px] font-mono uppercase text-slate-300 cursor-pointer"
          >
            MusicXML
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(JSON.stringify(score, null, 2), `${score.title.replace(/\s+/g, '_')}.json`, 'application/json')
            }
            className="px-3 py-2 border border-slate-700 bg-[#0b0813] hover:border-cyan-400 text-[10px] font-mono uppercase text-slate-300 cursor-pointer"
          >
            JSON
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-xs font-mono text-cyan-200">
          {toast}
        </div>
      )}

      {/* Main Split Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Pane: Video Sync, Neck Calibrator & Signalsmith Audio Engine */}
        <div className="xl:col-span-5 space-y-4">
          <VideoSyncPlayer
            youtubeUrl={youtubeUrl}
            localVideoUrl={localVideoUrl}
            syncOffsetMs={syncOffsetMs}
            calibrating={calibrating}
            neckCalibration={neckCalibration}
            onCalibrationChange={(cal) => {
              setNeckCalibration(cal);
              setScore((prev) => ({ ...prev, neckCalibration: cal }));
              showToast('Neck calibration updated (nut → fret 24)');
            }}
            onCloseCalibration={() => setCalibrating(false)}
            onLocalVideoSelected={(file) => {
              if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
              setLocalVideoFile(file);
              setLocalVideoUrl(URL.createObjectURL(file));
              setYoutubeUrl(null);
              setWorkerJob(null);
            }}
            videoHandleRef={videoHandleRef}
            videoElementRef={htmlVideoRef}
          />

          {/* Calibration, Guitar Isolation, Tab Reference & Sync Offset Bar */}
          <div className="bg-[#0b0813]/95 border border-cyan-500/20 rounded-xl p-3.5 space-y-3 text-[10px] font-mono">
            {/* Stem Isolation Mode + Optional Song Reference */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsolateGuitar(true)}
                className={`px-2.5 py-1.5 border text-left uppercase font-bold cursor-pointer ${
                  isolateGuitar
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-[#06040a] text-slate-400 hover:text-white'
                }`}
              >
                Full Mix (Demucs 6-Stem)
              </button>
              <button
                type="button"
                onClick={() => setIsolateGuitar(false)}
                className={`px-2.5 py-1.5 border text-left uppercase font-bold cursor-pointer ${
                  !isolateGuitar
                    ? 'border-pink-500 bg-pink-500/20 text-pink-200'
                    : 'border-slate-700 bg-[#06040a] text-slate-400 hover:text-white'
                }`}
              >
                Isolated Guitar (Fast Mode)
              </button>
            </div>

            <div>
              <label className="block text-[9px] uppercase tracking-wider text-slate-400 mb-1">
                Song / Artist (Optional Web Tab Reference)
              </label>
              <input
                type="text"
                value={songReference}
                onChange={(e) => setSongReference(e.target.value)}
                placeholder="e.g., Slipknot! - Grateful Dead"
                className="w-full bg-[#06040a] border border-slate-700 px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalibrating((v) => !v)}
                  className={`px-3 py-1.5 border uppercase font-bold cursor-pointer ${
                    calibrating
                      ? 'border-pink-500 bg-pink-500/25 text-white'
                      : 'border-cyan-500/35 bg-[#06040a] text-cyan-300 hover:border-pink-500/50'
                  }`}
                >
                  {calibrating ? 'Close Neck Calibrator' : 'Calibrate Neck (2-Click)'}
                </button>

                {localVideoFile && (
                  <>
                    <button
                      type="button"
                      disabled={
                        uploadingVideo ||
                        workerJob?.status === 'QUEUED' ||
                        workerJob?.status === 'PROCESSING'
                      }
                      onClick={() => void handleTranscribeLocalVideo()}
                      className="px-3.5 py-1.5 cyber-btn-pink uppercase font-black tracking-wider cursor-pointer disabled:opacity-50"
                    >
                      {uploadingVideo
                        ? 'Uploading...'
                        : workerJob?.status === 'QUEUED' || workerJob?.status === 'PROCESSING'
                        ? `Transcribing ${workerJob.progress}%`
                        : 'Transcribe Video'}
                    </button>

                    <label className="px-2.5 py-1.5 border border-slate-700 bg-[#06040a] text-slate-300 hover:text-white uppercase cursor-pointer">
                      Replace
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
                          setLocalVideoFile(file);
                          setLocalVideoUrl(URL.createObjectURL(file));
                          setYoutubeUrl(null);
                          setWorkerJob(null);
                        }}
                      />
                    </label>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-400 uppercase">Sync Offset:</span>
                <input
                  type="number"
                  step={25}
                  value={syncOffsetMs}
                  onChange={(e) => setSyncOffsetMs(Number(e.target.value) || 0)}
                  className="w-20 bg-[#06040a] border border-slate-700 px-2 py-1 text-right text-cyan-300"
                />
                <span className="text-slate-500">ms</span>
              </div>
            </div>

            {workerJob && (
              <div className="pt-2 border-t border-cyan-500/15 space-y-1.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span
                    className={
                      workerJob.status === 'FAILED' || workerJob.status === 'error'
                        ? 'text-rose-400 font-bold'
                        : workerJob.status === 'READY'
                        ? 'text-emerald-400 font-bold'
                        : 'text-cyan-300 font-bold'
                    }
                  >
                    {workerJob.stageMessage || workerJob.status}
                  </span>
                  <span className="text-slate-400">{workerJob.progress}%</span>
                </div>
                <div className="h-1.5 w-full bg-[#06040a] rounded overflow-hidden border border-slate-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      workerJob.status === 'FAILED' || workerJob.status === 'error'
                        ? 'bg-rose-500'
                        : workerJob.status === 'READY'
                        ? 'bg-emerald-400'
                        : 'bg-gradient-to-r from-[#ff007f] via-[#9d00ff] to-[#00f0ff]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, workerJob.progress))}%` }}
                  />
                </div>
                {workerJob.error && (
                  <pre className="text-[10px] text-rose-300 whitespace-pre-wrap break-words max-h-32 overflow-y-auto bg-[#06040a] p-2 rounded border border-rose-500/30">
                    {workerJob.error}
                  </pre>
                )}
              </div>
            )}
          </div>

          <AudioEngine
            measures={score.measures}
            isPlaying={isPlaying}
            onPlayStateChange={setIsPlaying}
            rate={rate}
            onRateChange={setRate}
            loopStartIdx={loopStartIdx}
            loopEndIdx={loopEndIdx}
            onLoopRangeChange={(s, e) => {
              setLoopStartIdx(s);
              setLoopEndIdx(e);
            }}
            speedTrainerEnabled={speedTrainerEnabled}
            onSpeedTrainerToggle={setSpeedTrainerEnabled}
            trainerStepPct={trainerStepPct}
            onTrainerStepChange={setTrainerStepPct}
            trainerTargetPct={trainerTargetPct}
            onTrainerTargetChange={setTrainerTargetPct}
            onSeekVideo={(ms) => videoHandleRef.current.seekMs(ms)}
            onVideoRate={(r) => videoHandleRef.current.setRate(r)}
            onVideoPlay={(p) => videoHandleRef.current.setPlaying(p)}
            clockDisplayRef={clockDisplayRef}
            audioHandleRef={audioHandleRef}
          />
        </div>

        {/* Right Pane: Measure Selector, Shorthand Rhythm, alphaTab & Tracker Keyboard Editor */}
        <div className="xl:col-span-7 space-y-4">
          {/* Measure Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {score.measures.map((m, idx) => (
              <button
                key={m.index}
                type="button"
                onClick={() => {
                  setSelectedMeasureIdx(idx);
                  setSelectedEventIdx(0);
                }}
                className={`px-3 py-1.5 text-[10px] font-mono font-bold uppercase border cursor-pointer ${
                  idx === selectedMeasureIdx
                    ? 'border-[#00f0ff] bg-[#00f0ff]/20 text-white'
                    : 'border-slate-800 bg-[#0b0813] text-slate-400 hover:text-white'
                }`}
              >
                Bar {idx + 1} ({m.timeSignature[0]}/{m.timeSignature[1]})
              </button>
            ))}
          </div>

          {activeMeasure && (
            <>
              <ShorthandBar
                measure={activeMeasure}
                selectedEventId={activeMeasure.events[selectedEventIdx]?.id ?? null}
                activeBeatMs={playheadMs}
                onSelectEvent={(mIdx, eIdx) => {
                  setSelectedMeasureIdx(mIdx);
                  setSelectedEventIdx(eIdx);
                }}
              />

              <AlphaTabView
                musicXml={musicXml}
                playheadMs={playheadMs}
                syncOffsetMs={syncOffsetMs}
                videoRef={htmlVideoRef}
              />

              {score.referenceInfo && (
                <div className="px-3.5 py-2 rounded-xl bg-purple-500/10 border border-purple-500/30 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="text-purple-200">
                    Reference Prior ({score.referenceInfo.source}):{' '}
                    <strong className="text-white">{score.referenceInfo.matchedTitle}</strong>
                    {score.referenceInfo.matchedArtist ? ` — ${score.referenceInfo.matchedArtist}` : ''}
                  </span>
                  {score.referenceInfo.referenceUrl && (
                    <a
                      href={score.referenceInfo.referenceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-cyan-300 hover:underline uppercase font-bold"
                    >
                      Open Reference ↗
                    </a>
                  )}
                </div>
              )}

              <TabKeyboardEditor
                measure={activeMeasure}
                selectedEventIdx={selectedEventIdx}
                selectedString={selectedString}
                onSelectCell={(eIdx, str) => {
                  setSelectedEventIdx(eIdx);
                  setSelectedString(str);
                }}
                onSetFret={handleSetFret}
                onDeleteNote={handleDeleteNote}
                onSwapString={handleSwapString}
                onSetDuration={handleSetDuration}
                onStepDuration={handleStepDuration}
                onToggleTechnique={handleToggleTechnique}
                onUndo={handleUndo}
                onRedo={handleRedo}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
              />
            </>
          )}
        </div>
      </div>

      {/* New Transcription Job Modal */}
      {newJobOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#0b0813] border border-cyan-500/35 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-black uppercase text-white">
                New Transcription Job
              </h2>
              <button
                type="button"
                onClick={() => setNewJobOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Submit a YouTube URL to dispatch to your self-hosted FastAPI worker (<code className="text-cyan-300">transcriber-worker</code>), or leave blank to clone a fresh blank study.
            </p>
            <form onSubmit={(e) => void handleCreateJob(e)} className="space-y-3">
              <div>
                <label className="block text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., Eruption Tap Study"
                  className="w-full bg-[#06040a] border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  YouTube URL (optional)
                </label>
                <input
                  type="url"
                  value={jobYoutubeUrl}
                  onChange={(e) => setJobYoutubeUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full bg-[#06040a] border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[9px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  Song / Artist (Web Tab Reference, optional)
                </label>
                <input
                  type="text"
                  value={jobSongReference}
                  onChange={(e) => setJobSongReference(e.target.value)}
                  placeholder="e.g., Slipknot! - Grateful Dead"
                  className="w-full bg-[#06040a] border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewJobOpen(false)}
                  className="flex-1 py-2.5 border border-slate-700 text-slate-300 text-[10px] font-black uppercase cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 cyber-btn-pink text-[10px] font-black uppercase cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Creating...' : 'Create Job'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
