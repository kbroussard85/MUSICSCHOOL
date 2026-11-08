import React from 'react';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';
import VaultPageClient from './VaultPageClient';
import VaultAdminClient from './VaultAdminClient';

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function VaultPage({ searchParams }: PageProps) {
  const profile = await getIAMProfile();
  if (!profile) return null;

  const params = await searchParams;
  const search = typeof params.search === 'string' ? params.search : undefined;
  const category = typeof params.category === 'string' ? params.category : undefined;
  const type = typeof params.type === 'string' ? params.type : undefined;

  let whereClause: any = {};

  if (search) {
    whereClause.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { artist: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } }
    ];
  }

  if (category && category !== 'all') {
    whereClause.category = category;
  }

  if (type && type !== 'all') {
    whereClause.type = type;
  }

  const items = await prisma.vaultItem.findMany({
    where: whereClause,
    orderBy: { title: 'asc' }
  });

  const songs = await prisma.vaultSong.findMany({
    orderBy: [
      { artist: 'asc' },
      { title: 'asc' }
    ]
  });

  const formattedItems = items.map(item => ({
    id: item.id,
    title: item.title,
    artist: item.artist || '',
    type: item.type,
    category: item.category,
    url: item.url,
    thumbnail: item.thumbnail || '',
    description: item.description || ''
  }));

  const formattedSongs = songs.map(song => ({
    id: song.id,
    title: song.title,
    artist: song.artist,
    songsterrId: song.songsterrId,
    songsterrUrl: song.songsterrUrl,
    youtubeVideoId: song.youtubeVideoId,
    tempoBpm: song.tempoBpm,
    tuning: song.tuning,
    difficulty: song.difficulty,
    tracks: song.tracks,
    createdAt: song.createdAt.toISOString()
  }));

  const isAdminOrDirector = profile.role === 'ADMIN' || profile.role === 'DIRECTOR' || profile.role === 'INSTRUCTOR';

  if (isAdminOrDirector) {
    return (
      <VaultAdminClient 
        initialItems={formattedItems}
        initialSongs={formattedSongs}
        initialSearch={search || ''}
        initialCategory={category || 'all'}
        initialType={type || 'all'}
      />
    );
  }

  return (
    <VaultPageClient 
      initialItems={formattedItems} 
      initialSongs={formattedSongs}
      initialSearch={search || ''}
      initialCategory={category || 'all'}
      initialType={type || 'all'}
    />
  );
}
