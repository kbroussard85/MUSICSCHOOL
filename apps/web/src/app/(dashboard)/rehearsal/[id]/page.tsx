import React from 'react';
import { notFound, redirect } from 'next/navigation';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';
import RehearsalRoomView, { RehearsalSessionData } from '@/components/rehearsal/RehearsalRoomView';

interface RehearsalPageProps {
  params: Promise<{ id: string }>;
}

export default async function RehearsalSessionPage({ params }: RehearsalPageProps) {
  const profile = await getIAMProfile();
  if (!profile) {
    redirect('/login');
  }

  const { id } = await params;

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
    notFound();
  }

  // Fetch setlist songs
  let songs: any[] = [];
  if (session.setlistSongIds && session.setlistSongIds.length > 0) {
    songs = await prisma.vaultSong.findMany({
      where: { id: { in: session.setlistSongIds } },
      orderBy: { title: 'asc' },
    });
  }

  // Serialize dates for Client Component
  const serializedSession: RehearsalSessionData = {
    ...session,
    startTime: session.startTime.toISOString(),
    endTime: session.endTime.toISOString(),
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
    band: {
      ...session.band,
      director: session.band.director
        ? {
            ...session.band.director,
            lutefishVerifiedAt: session.band.director.lutefishVerifiedAt?.toISOString() || null,
          }
        : null,
      members: session.band.members.map((m) => ({
        ...m,
        student: {
          ...m.student,
          lutefishVerifiedAt: m.student.lutefishVerifiedAt?.toISOString() || null,
        },
      })),
    },
    songs: songs.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
  };

  return <RehearsalRoomView initialSession={serializedSession} profile={profile} />;
}
