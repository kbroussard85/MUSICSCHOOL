import { NextResponse } from 'next/server';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { scorePayloadToMusicXml } from '@/lib/transcriber/musicxml';
import type { TranscriptionScorePayload } from '@/lib/transcriber/types';

function verifySecret(authHeader: string | null): boolean {
  const expected = process.env.TRANSCRIBER_WEBHOOK_SECRET;
  if (!expected || !authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const provided = authHeader.slice('Bearer '.length).trim();
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// POST /api/transcriber/webhook — receives async completion updates from Python FastAPI worker
export async function POST(request: Request) {
  if (!verifySecret(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const scoreId = typeof body.scoreId === 'string' ? body.scoreId : null;
    const workerJobId = typeof body.jobId === 'string' ? body.jobId : null;

    if (!scoreId && !workerJobId) {
      return NextResponse.json(
        { error: 'Missing scoreId or jobId' },
        { status: 400 }
      );
    }

    const existing = scoreId
      ? await prisma.transcriptionScore.findUnique({ where: { id: scoreId } })
      : await prisma.transcriptionScore.findUnique({ where: { workerJobId: workerJobId! } });

    if (!existing) {
      return NextResponse.json({ error: 'Score record not found' }, { status: 404 });
    }

    const allowedStatus = ['QUEUED', 'PROCESSING', 'READY', 'FAILED'] as const;
    const nextStatus = allowedStatus.includes(body.status) ? body.status : existing.status;
    const scorePayload = body.result as TranscriptionScorePayload | undefined;

    const updated = await prisma.transcriptionScore.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        progress: typeof body.progress === 'number' ? Math.max(0, Math.min(100, Math.round(body.progress))) : existing.progress,
        stageMessage: typeof body.stageMessage === 'string' ? body.stageMessage : existing.stageMessage,
        errorMessage: typeof body.error === 'string' ? body.error : existing.errorMessage,
        ...(scorePayload
          ? {
              scoreJson: scorePayload as unknown as Prisma.InputJsonValue,
              musicXml:
                typeof body.musicXml === 'string'
                  ? body.musicXml
                  : scorePayloadToMusicXml(scorePayload),
            }
          : {}),
      },
    });

    return NextResponse.json({ status: 'success', id: updated.id });
  } catch (err) {
    console.error('[Transcriber Webhook] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
