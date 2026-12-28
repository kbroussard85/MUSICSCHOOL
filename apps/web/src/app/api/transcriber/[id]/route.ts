import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';
import { Prisma } from '@prisma/client';
import { scorePayloadToMusicXml } from '@/lib/transcriber/musicxml';
import type { NeckCalibration, TranscriptionScorePayload } from '@/lib/transcriber/types';

function canAccess(profile: { id: string; role: string }, ownerUserId: string) {
  return (
    profile.id === ownerUserId ||
    profile.role === 'ADMIN' ||
    profile.role === 'DIRECTOR' ||
    profile.role === 'INSTRUCTOR'
  );
}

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

// GET /api/transcriber/[id]
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getIAMProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    let row = await prisma.transcriptionScore.findUnique({ where: { id } });
    if (!row) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (!canAccess(profile, row.ownerUserId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // If still processing, optionally refresh from the local Python worker
    if (
      (row.status === 'QUEUED' || row.status === 'PROCESSING') &&
      row.workerJobId
    ) {
      const workerUrl = (process.env.TRANSCRIBER_WORKER_URL || 'http://127.0.0.1:8000').replace(
        /\/$/,
        ''
      );
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1500);
        const res = await fetch(`${workerUrl}/status/${encodeURIComponent(row.workerJobId)}`, {
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (res.ok) {
          const job = await res.json();
          const nextStatus =
            job.status === 'READY' || job.status === 'FAILED' || job.status === 'PROCESSING'
              ? job.status
              : row.status;
          const resultPayload = job.result as TranscriptionScorePayload | undefined;
          row = await prisma.transcriptionScore.update({
            where: { id: row.id },
            data: {
              status: nextStatus,
              progress: typeof job.progress === 'number' ? Math.round(job.progress) : row.progress,
              stageMessage: typeof job.stageMessage === 'string' ? job.stageMessage : row.stageMessage,
              errorMessage: typeof job.error === 'string' ? job.error : row.errorMessage,
              ...(resultPayload
                ? {
                    scoreJson: resultPayload as unknown as Prisma.InputJsonValue,
                    musicXml:
                      typeof job.musicXml === 'string'
                        ? job.musicXml
                        : scorePayloadToMusicXml(resultPayload),
                  }
                : {}),
            },
          });
        }
      } catch {
        // Worker offline — return cached database state
      }
    }

    return NextResponse.json({ status: 'success', data: serializeRecord(row) });
  } catch (err) {
    console.error('[Transcriber GET id] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PATCH /api/transcriber/[id]
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getIAMProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const existing = await prisma.transcriptionScore.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (!canAccess(profile, existing.ownerUserId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const data: Prisma.TranscriptionScoreUpdateInput = {};

    if (typeof body.title === 'string' && body.title.trim()) {
      data.title = body.title.trim();
    }
    if (typeof body.syncOffsetMs === 'number' && Number.isFinite(body.syncOffsetMs)) {
      data.syncOffsetMs = Math.round(body.syncOffsetMs);
    }
    if (body.neckCalibration !== undefined) {
      const cal = body.neckCalibration as NeckCalibration | null;
      data.neckCalibration = cal
        ? (cal as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull;
    }
    if (body.scoreJson !== undefined) {
      const score = body.scoreJson as TranscriptionScorePayload | null;
      data.scoreJson = score
        ? (score as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull;
      data.musicXml = score ? scorePayloadToMusicXml(score) : null;
      if (score) {
        data.status = 'READY';
        data.progress = 100;
        data.stageMessage = 'Saved';
      }
    }

    const updated = await prisma.transcriptionScore.update({
      where: { id },
      data,
    });

    return NextResponse.json({ status: 'success', data: serializeRecord(updated) });
  } catch (err) {
    console.error('[Transcriber PATCH id] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE /api/transcriber/[id]
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await getIAMProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const existing = await prisma.transcriptionScore.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (!canAccess(profile, existing.ownerUserId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.transcriptionScore.delete({ where: { id } });
    return NextResponse.json({ status: 'success' });
  } catch (err) {
    console.error('[Transcriber DELETE id] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
