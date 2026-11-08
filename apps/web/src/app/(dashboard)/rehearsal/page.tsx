import React from 'react';
import { redirect } from 'next/navigation';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';
import Link from 'next/link';

export default async function RehearsalIndexPage() {
  const profile = await getIAMProfile();
  if (!profile) {
    redirect('/login');
  }

  let targetSessionId: string | null = null;

  try {
    // 1. If user is student, check their cohort
    if (profile.role === 'STUDENT') {
      const student = await prisma.student.findUnique({
        where: { id: profile.id },
        select: { cohortId: true },
      });

      if (student?.cohortId) {
        const cohortSession = await prisma.rehearsalSession.findFirst({
          where: { bandId: student.cohortId },
          orderBy: { startTime: 'desc' },
          select: { id: true },
        });
        if (cohortSession) {
          targetSessionId = cohortSession.id;
        }
      }
    }

    // 2. If user is staff/director, check their directed cohorts
    if (!targetSessionId && (profile.role === 'DIRECTOR' || profile.role === 'INSTRUCTOR')) {
      const directedCohort = await prisma.bandCohort.findFirst({
        where: { directorId: profile.id },
        select: { id: true },
      });

      if (directedCohort) {
        const cohortSession = await prisma.rehearsalSession.findFirst({
          where: { bandId: directedCohort.id },
          orderBy: { startTime: 'desc' },
          select: { id: true },
        });
        if (cohortSession) {
          targetSessionId = cohortSession.id;
        }
      }
    }

    // 3. Fallback: find any active or most recent session in the database
    if (!targetSessionId) {
      const anySession = await prisma.rehearsalSession.findFirst({
        orderBy: { startTime: 'desc' },
        select: { id: true },
      });
      if (anySession) {
        targetSessionId = anySession.id;
      }
    }
  } catch (error) {
    console.error('[RehearsalIndexPage] Error resolving session:', error);
  }

  if (targetSessionId) {
    redirect(`/rehearsal/${targetSessionId}`);
  }

  // Fallback UI if no sessions exist in database
  return (
    <div className="flex-1 flex flex-col items-center justify-center min-h-[60vh] text-center p-6">
      <div className="w-16 h-16 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 text-2xl mb-4">
        <i className="fa-solid fa-tower-broadcast animate-pulse" />
      </div>
      <h2 className="text-xl font-black uppercase tracking-wider text-white">
        No Rehearsal Sessions Scheduled
      </h2>
      <p className="text-sm text-slate-400 max-w-md mt-2 leading-relaxed">
        There are currently no active virtual rehearsals for your cohort. Check your band rehearsal
        calendar or practice repertoire inside The Vault.
      </p>
      <div className="flex items-center gap-4 mt-6">
        <Link
          href="/dashboard"
          className="px-5 py-2.5 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-black uppercase tracking-wider rounded-sm transition-all border border-white/10"
        >
          Back to Dashboard
        </Link>
        <Link
          href="/vault"
          className="px-5 py-2.5 bg-gradient-to-r from-pink-500 to-purple-600 hover:brightness-110 text-white text-xs font-black uppercase tracking-wider rounded-sm transition-all shadow-md shadow-pink-500/20"
        >
          Open The Vault
        </Link>
      </div>
    </div>
  );
}
