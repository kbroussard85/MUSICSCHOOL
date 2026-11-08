import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    if (!id) {
      return NextResponse.json({ error: 'Session ID is required' }, { status: 400 });
    }

    const session = await prisma.rehearsalSession.findUnique({
      where: { id },
      include: {
        band: {
          include: {
            director: {
              select: {
                id: true,
                name: true,
                role: true,
                hasLutefishDevice: true,
                lutefishUsername: true,
                lutefishVerifiedAt: true,
              },
            },
            members: {
              include: {
                student: {
                  select: {
                    id: true,
                    name: true,
                    instrument: true,
                    hasLutefishDevice: true,
                    lutefishUsername: true,
                    lutefishVerifiedAt: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!session) {
      return NextResponse.json({ error: 'Rehearsal session not found' }, { status: 404 });
    }

    // Resolve setlist songs from VaultSong model
    let songs: any[] = [];
    if (session.setlistSongIds && session.setlistSongIds.length > 0) {
      songs = await prisma.vaultSong.findMany({
        where: {
          id: { in: session.setlistSongIds },
        },
        orderBy: { title: 'asc' },
      });
    }

    return NextResponse.json({
      session: {
        ...session,
        songs,
      },
    });
  } catch (error) {
    console.error('[API /api/rehearsals/[id]] Error:', error);
    return NextResponse.json({ error: 'Failed to fetch rehearsal session' }, { status: 500 });
  }
}
