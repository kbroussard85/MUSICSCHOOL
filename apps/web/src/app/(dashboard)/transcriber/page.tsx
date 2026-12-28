import React from 'react';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';
import type { NeckCalibration, TranscriptionRecordDTO, TranscriptionScorePayload } from '@/lib/transcriber/types';
import { SAMPLE_TRANSCRIPTION_MUSICXML, SAMPLE_TRANSCRIPTION_SCORE } from '@/lib/transcriber/sampleScore';
import TranscriberWorkspace from './components/TranscriberWorkspace';

export const dynamic = 'force-dynamic';

export default async function TranscriberPage() {
  const profile = await getIAMProfile();
  if (!profile) return null;

  const isStaff =
    profile.role === 'ADMIN' ||
    profile.role === 'DIRECTOR' ||
    profile.role === 'INSTRUCTOR';

  let savedScores: TranscriptionRecordDTO[] = [];
  let dbReady = true;

  try {
    const rows = await prisma.transcriptionScore.findMany({
      where: isStaff ? undefined : { ownerUserId: profile.id },
      orderBy: { updatedAt: 'desc' },
      take: 30,
    });
    savedScores = rows.map((row) => ({
      id: row.id,
      title: row.title,
      sourceType:
        row.sourceType === 'youtube' || row.sourceType === 'local'
          ? row.sourceType
          : 'sample',
      sourceUrl: row.sourceUrl,
      youtubeVideoId: row.youtubeVideoId,
      workerJobId: row.workerJobId,
      status: row.status,
      progress: row.progress,
      stageMessage: row.stageMessage,
      errorMessage: row.errorMessage,
      syncOffsetMs: row.syncOffsetMs,
      tuning: row.tuning,
      neckCalibration: (row.neckCalibration ?? null) as NeckCalibration | null,
      scoreJson: (row.scoreJson ?? null) as TranscriptionScorePayload | null,
      musicXml: row.musicXml,
      ownerUserId: row.ownerUserId,
      vaultSongId: row.vaultSongId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  } catch {
    // Database migration/push hasn't been executed yet — studio still runs with the built-in sample score
    dbReady = false;
  }

  return (
    <TranscriberWorkspace
      initialScores={savedScores}
      sampleScore={SAMPLE_TRANSCRIPTION_SCORE}
      sampleMusicXml={SAMPLE_TRANSCRIPTION_MUSICXML}
      dbReady={dbReady}
    />
  );
}
