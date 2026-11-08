import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';
import { extractYouTubeId } from '@/lib/youtube';

/**
 * GET /api/vault/songs
 * Returns all repertoire songs from the Vault, with optional search and difficulty filtering.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');
    const difficulty = searchParams.get('difficulty');
    const tuning = searchParams.get('tuning');

    const where: any = {};

    if (q && q.trim()) {
      const term = q.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { artist: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (difficulty && difficulty !== 'all') {
      where.difficulty = { equals: difficulty, mode: 'insensitive' };
    }

    if (tuning && tuning !== 'all') {
      where.tuning = { contains: tuning, mode: 'insensitive' };
    }

    const songs = await prisma.vaultSong.findMany({
      where,
      orderBy: [
        { artist: 'asc' },
        { title: 'asc' },
      ],
    });

    return NextResponse.json({ songs });
  } catch (err: any) {
    console.error('[Vault Songs API] Failed to fetch songs:', err);
    return NextResponse.json(
      { error: 'Failed to retrieve repertoire songs', songs: [] },
      { status: 500 }
    );
  }
}

/**
 * POST /api/vault/songs
 * Allows Admins, Directors, and Instructors to curate and add a new song to the Vault.
 */
export async function POST(request: Request) {
  const profile = await getIAMProfile();
  if (
    !profile ||
    (profile.role !== 'ADMIN' &&
      profile.role !== 'DIRECTOR' &&
      profile.role !== 'INSTRUCTOR')
  ) {
    return NextResponse.json(
      { error: 'Unauthorized: Only staff can curate repertoire songs' },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const {
      title,
      artist,
      songsterrId,
      songsterrUrl,
      youtubeUrl,
      youtubeVideoId,
      tempoBpm,
      tuning,
      difficulty,
      tracks,
    } = body;

    if (!title || !artist) {
      return NextResponse.json(
        { error: 'Song title and artist are required fields' },
        { status: 400 }
      );
    }

    // Resolve and validate YouTube ID
    const rawYoutube = youtubeVideoId || youtubeUrl || '';
    const cleanYoutubeId = extractYouTubeId(rawYoutube);

    if (!cleanYoutubeId) {
      return NextResponse.json(
        {
          error:
            'A valid YouTube video URL or 11-character video ID is required (e.g. https://www.youtube.com/watch?v=...)',
        },
        { status: 400 }
      );
    }

    // Parse integer songsterrId and tempoBpm if provided
    const parsedSongsterrId =
      typeof songsterrId === 'number'
        ? songsterrId
        : songsterrId
        ? parseInt(songsterrId, 10)
        : null;

    const parsedTempo =
      typeof tempoBpm === 'number'
        ? tempoBpm
        : tempoBpm
        ? parseInt(tempoBpm, 10)
        : null;

    const newSong = await prisma.vaultSong.create({
      data: {
        title: title.trim(),
        artist: artist.trim(),
        songsterrId: Number.isNaN(parsedSongsterrId) ? null : parsedSongsterrId,
        songsterrUrl: songsterrUrl ? songsterrUrl.trim() : null,
        youtubeVideoId: cleanYoutubeId,
        tempoBpm: Number.isNaN(parsedTempo) ? null : parsedTempo,
        tuning: tuning ? tuning.trim() : 'E Standard',
        difficulty: difficulty || 'Intermediate',
        tracks: Array.isArray(tracks) ? tracks : ['Lead Guitar', 'Bass', 'Drums', 'Vocals'],
      },
    });

    return NextResponse.json({ status: 'success', data: newSong }, { status: 201 });
  } catch (err: any) {
    console.error('[Vault Songs API] Failed to create song:', err);
    return NextResponse.json(
      { error: err.message || 'Internal server error while saving song' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/vault/songs?id={id}
 * Allows staff to remove a song from the repertoire catalog.
 */
export async function DELETE(request: Request) {
  const profile = await getIAMProfile();
  if (
    !profile ||
    (profile.role !== 'ADMIN' &&
      profile.role !== 'DIRECTOR' &&
      profile.role !== 'INSTRUCTOR')
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Missing song id parameter' }, { status: 400 });
    }

    await prisma.vaultSong.delete({
      where: { id },
    });

    return NextResponse.json({ status: 'success' });
  } catch (err: any) {
    console.error('[Vault Songs API] Failed to delete song:', err);
    return NextResponse.json(
      { error: 'Internal server error while deleting song' },
      { status: 500 }
    );
  }
}
