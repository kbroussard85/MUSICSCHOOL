import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';
import { Prisma } from '@prisma/client';
import {
  extractYouTubeVideoId,
  STANDARD_TUNING_NAMES,
} from '@/lib/transcriber/scoreUtils';
import { scorePayloadToMusicXml } from '@/lib/transcriber/musicxml';
import { SAMPLE_TRANSCRIPTION_SCORE } from '@/lib/transcriber/sampleScore';
import type { NeckCalibration, TranscriptionScorePayload } from '@/lib/transcriber/types';

function serializeRecord(row: {
  id: string;
  title: string;
  sourceType: string;
  sourceUrl: string | null;
  youtubeVideoId: string | null;
  workerJobId: string | null;
  status: string;
  progress: number;
  stageMessage: string | null;
  errorMessage: string | null;
  syncOffsetMs: number;
  tuning: string;
  neckCalibration: unknown;
  scoreJson: unknown;
  musicXml: string | null;
  ownerUserId: string;
  vaultSongId: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// GET /api/transcriber — list current user's scores (staff roles can see all)
export async function GET() {
  const profile = await getIAMProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const isStaff =
    profile.role === 'ADMIN' ||
    profile.role === 'DIRECTOR' ||
    profile.role === 'INSTRUCTOR';

  try {
    const rows = await prisma.transcriptionScore.findMany({
      where: isStaff ? undefined : { ownerUserId: profile.id },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
    return NextResponse.json({
      status: 'success',
      data: rows.map(serializeRecord),
    });
  } catch (err) {
    console.error('[Transcriber GET] Error:', err);
    return NextResponse.json(
      { error: 'Transcription table unavailable. Run `npm run db:push` after syncing schema.' },
      { status: 503 }
    );
  }
}

// POST /api/transcriber — create a score or dispatch a job to the Python FastAPI worker
export async function POST(request: Request) {
  const profile = await getIAMProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const title = typeof body.title === 'string' && body.title.trim()
      ? body.title.trim()
      : 'Untitled Study';
    const sourceType: 'youtube' | 'local' | 'sample' =
      body.sourceType === 'youtube' || body.sourceType === 'local'
        ? body.sourceType
        : 'sample';
    const sourceUrl =
      typeof body.sourceUrl === 'string' && body.sourceUrl.trim()
        ? body.sourceUrl.trim()
        : null;
    const youtubeVideoId = sourceUrl ? extractYouTubeVideoId(sourceUrl) : null;
    const neckCalibration = (body.neckCalibration ?? null) as NeckCalibration | null;
    const dispatchWorker = Boolean(body.dispatchWorker && sourceType === 'youtube' && sourceUrl);

    const incomingScore = (body.scoreJson ??
      (sourceType === 'sample' ? { ...SAMPLE_TRANSCRIPTION_SCORE, title } : null)) as
      | TranscriptionScorePayload
      | null;

    const musicXml = incomingScore ? scorePayloadToMusicXml(incomingScore) : null;

    const created = await prisma.transcriptionScore.create({
      data: {
        title,
        sourceType,
        sourceUrl,
        youtubeVideoId,
        status: dispatchWorker ? 'QUEUED' : incomingScore ? 'READY' : 'QUEUED',
        progress: incomingScore ? 100 : 0,
        stageMessage: dispatchWorker
          ? 'Waiting for transcription worker...'
          : incomingScore
          ? 'Ready'
          : 'Awaiting audio/video processing',
        syncOffsetMs: typeof body.syncOffsetMs === 'number' ? Math.round(body.syncOffsetMs) : 0,
        tuning:
          typeof body.tuning === 'string' && body.tuning.trim()
            ? body.tuning.trim()
            : STANDARD_TUNING_NAMES.join(' '),
        neckCalibration: neckCalibration
          ? (neckCalibration as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        scoreJson: incomingScore
          ? (incomingScore as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        musicXml,
        ownerUserId: profile.id,
        vaultSongId: typeof body.vaultSongId === 'string' ? body.vaultSongId : null,
      },
    });

    let workerDispatched = false;
    let workerNote: string | null = null;

    if (dispatchWorker && sourceUrl) {
      const workerUrl = (process.env.TRANSCRIBER_WORKER_URL || 'http://127.0.0.1:8000').replace(
        /\/$/,
        ''
      );
      const origin = request.headers.get('origin') || 'http://localhost:3000';
      const webhookUrl = `${origin}/api/transcriber/webhook`;

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const workerRes = await fetch(`${workerUrl}/transcribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jobId: created.id,
            scoreId: created.id,
            title,
            sourceUrl,
            neckCalibration,
            isolateGuitar: typeof body.isolateGuitar === 'boolean' ? body.isolateGuitar : true,
            songReference:
              typeof body.songReference === 'string' && body.songReference.trim()
                ? body.songReference.trim()
                : null,
            webhookUrl,
            callbackToken: process.env.TRANSCRIBER_WEBHOOK_SECRET || '',
          }),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (workerRes.ok) {
          const workerData = await workerRes.json();
          const workerJobId = typeof workerData.jobId === 'string' ? workerData.jobId : created.id;
          const updated = await prisma.transcriptionScore.update({
            where: { id: created.id },
            data: {
              workerJobId,
              status: 'PROCESSING',
              progress: 5,
              stageMessage: 'Dispatched to Python worker',
            },
          });
          workerDispatched = true;
          return NextResponse.json({
            status: 'success',
            workerDispatched,
            workerNote: null,
            data: serializeRecord(updated),
          });
        } else {
          workerNote = `Worker returned HTTP ${workerRes.status}. Start FastAPI worker on ${workerUrl} and retry.`;
        }
      } catch {
        workerNote = `Local Python worker is offline at ${workerUrl}. Score saved in queue — start transcriber-worker to process it.`;
      }
    }

    return NextResponse.json({
      status: 'success',
      workerDispatched,
      workerNote,
      data: serializeRecord(created),
    });
  } catch (err) {
    console.error('[Transcriber POST] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
