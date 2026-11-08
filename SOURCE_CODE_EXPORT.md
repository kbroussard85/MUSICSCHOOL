# NXT STAGE MUSIC — Source Code Export & Architecture Reference

**Workspace Location on Your Computer:**  
`C:\Users\kbrou\Pictures\Saved Pictures\MUSIC SCHOOL`

---

## Table of Contents
1. [Project Directory & File Structure](#1-project-directory--file-structure)
2. [Data Layer & Database Schema (`schema.prisma`)](#2-data-layer--database-schema)
3. [Database Seed Configuration (`seed.ts`)](#3-database-seed-configuration)
4. [Identity & Access Management (`iam.ts`)](#4-identity--access-management)
5. [Rehearsal & Lutefish API Endpoints](#5-rehearsal--lutefish-api-endpoints)
   - `GET /api/rehearsals/[id]`
   - `PATCH /api/rehearsals/[id]/lutefish-url`
   - `PATCH /api/user/lutefish-status`
6. [The Vault & Songsterr Repertoire APIs](#6-the-vault--songsterr-repertoire-apis)
   - `GET & POST /api/vault/songs`
   - `GET /api/vault/search-songsterr`
7. [Frontend: Rehearsal Room & Lutefish Jam Launchpad](#7-frontend-rehearsal-room--lutefish-jam-launchpad)
   - `RehearsalRoomView.tsx`
   - `LutefishLaunchCard.tsx`
   - `PreFlightChecklist.tsx`
   - `RehearsalSetlistDrawer.tsx`
8. [Frontend: Pages & Routing](#8-frontend-pages--routing)
   - `/rehearsal/page.tsx`
   - `/rehearsal/[id]/page.tsx`
   - `Sidebar.tsx`

---

## 1. Project Directory & File Structure

Your project is organized as an npm workspace monorepo:

```
C:\Users\kbrou\Pictures\Saved Pictures\MUSIC SCHOOL\
├── apps/
│   └── web/                               # Next.js 15+ App Router application
│       ├── public/                        # Static assets, branding logos & favicons
│       │   ├── logo.png / logo.jpg        # High-resolution neon brand logo
│       │   ├── icon.png / apple-icon.png  # Multi-device platform icons
│       │   └── favicon.ico                # RGBA multi-resolution favicon
│       └── src/
│           ├── app/                       # App Router routes & API endpoints
│           │   ├── (auth)/                # /login, /signup
│           │   ├── (dashboard)/           # Protected dashboard layout & routes
│           │   │   ├── dashboard/         # /dashboard
│           │   │   ├── rehearsal/         # /rehearsal & /rehearsal/[id]
│           │   │   ├── vault/             # /vault
│           │   │   ├── gear/              # /gear
│           │   │   └── account/           # /account
│           │   └── api/                   # REST route handlers
│           │       ├── rehearsals/        # Rehearsal & Lutefish endpoints
│           │       ├── user/              # User profile & hardware readiness
│           │       └── vault/             # Songsterr search & Vault repertoire
│           ├── components/                # Reusable UI component libraries
│           │   ├── rehearsal/             # Rehearsal Room & Lutefish suite
│           │   ├── vault/                 # The Vault player & curator suite
│           │   ├── BrandLogo.tsx          # Neon cyber brand logo
│           │   └── Sidebar.tsx            # Navigation sidebar with role security
│           └── lib/                       # Helpers (Prisma, IAM, YouTube, Crypto)
└── packages/
    └── database/                          # Prisma ORM & Database Layer
        ├── prisma/
        │   ├── schema.prisma              # Complete PostgreSQL schema
        │   └── seed.ts                    # Academy seed data & initial repertoire
        └── index.ts                       # Database client export
```

---

## 2. Data Layer & Database Schema

**File:** `packages\database\prisma\schema.prisma`

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum StaffRole {
  ADMIN
  DIRECTOR
  INSTRUCTOR
}

enum LessonType {
  ONLINE_STANDARD
  ONLINE_ADVANCED
  IN_PERSON_STUDIO
}

enum LessonStatus {
  SCHEDULED
  COMPLETED
  RESCHEDULED
  CANCELLED
}

enum SubscriptionTierType {
  BASIC_ACCESS
  LIVE_BAND
  ONLINE_LESSONS
  PERFORMANCE_PRO
}

enum SkillStatus {
  NOT_STARTED
  IN_PROGRESS
  VERIFIED
  MASTERED
}

enum LeadStatus {
  INQUIRY_RECEIVED
  TRIAL_SCHEDULED
  TRIAL_COMPLETED
  ENROLLED
  UNRESPONSIVE
}

model Hub {
  id               String            @id @default(uuid())
  name             String
  city             String
  address          String
  phone            String?
  students         Student[]
  staff            Staff[]
  cohorts          BandCohort[]
  spaceRentalLogs  SpaceRentalLog[]
  venueLeases      VenueLease[]
  privateLessons   PrivateLesson[]
  staffAssignments StaffAssignment[]
  crmLeads         CRMLead[]
  createdAt        DateTime          @default(now()) @map("created_at")

  @@map("hubs")
}

model Student {
  id                 String                @id @default(uuid())
  userId             String                @unique @map("user_id") // Auth0 sub identifier
  firstName          String                @default("") @map("first_name")
  lastName           String                @default("") @map("last_name")
  name               String
  emailEncrypted     String                @map("email_encrypted")
  emailHash          String                @unique @map("email_hash")
  parentEmailEnc     String?               @map("parent_email_enc")
  hubId              String                @map("hub_id")
  hub                Hub                   @relation(fields: [hubId], references: [id])
  cohortId           String?               @map("cohort_id")
  cohort             BandCohort?           @relation(fields: [cohortId], references: [id], onDelete: SetNull)
  stripeCustomerId   String?               @unique @map("stripe_customer_id")
  subscriptionTierId String?               @map("subscription_tier_id")
  subscriptionTier   SubscriptionTier?     @relation(fields: [subscriptionTierId], references: [id], onDelete: SetNull)
  subscriptionStatus String?               @default("ACTIVE") @map("subscription_status")
  commitmentEndDate  DateTime?             @map("commitment_end_date")
  age                Int?                  @default(12)
  instrument         String?               @default("Keyboard")
  phone              String?               @default("")
  practiceLogs       PracticeLog[]
  privateLessons     PrivateLesson[]
  paymentLogs        PaymentLog[]
  attendances        Attendance[]
  bandAssignments    BandMember[]
  masterClasses      MasterClassAttendee[]
  curriculumProgress CurriculumProgress[]
  hasLutefishDevice  Boolean               @default(false) @map("has_lutefish_device")
  lutefishUsername   String?               @map("lutefish_username")
  lutefishVerifiedAt DateTime?             @map("lutefish_verified_at")
  createdAt          DateTime              @default(now()) @map("created_at")

  @@index([hubId, cohortId])
  @@index([subscriptionStatus])
  @@index([subscriptionTierId])
  @@map("students")
}

model Staff {
  id                 String                   @id @default(uuid())
  userId             String                   @unique @map("user_id")
  email              String                   @unique
  name               String
  firstName          String                   @default("") @map("first_name")
  lastName           String                   @default("") @map("last_name")
  role               StaffRole                @default(INSTRUCTOR)
  hourlyRate         Float                    @map("hourly_rate")
  isActive           Boolean                  @default(true) @map("is_active")
  hubId              String                   @map("hub_id")
  hub                Hub                      @relation(fields: [hubId], references: [id])
  directedCohorts    BandCohort[]             @relation("DirectorRelation")
  givenLessons       PrivateLesson[]
  assignments        StaffAssignment[]
  availabilities     InstructorAvailability[]
  masterClasses      MasterClassInstructor[]
  verifiedCurriculum CurriculumProgress[]     @relation("VerifiedByStaff")
  hasLutefishDevice  Boolean                  @default(false) @map("has_lutefish_device")
  lutefishUsername   String?                  @map("lutefish_username")
  lutefishVerifiedAt DateTime?                @map("lutefish_verified_at")
  createdAt          DateTime                 @default(now()) @map("created_at")

  @@index([hubId, role, isActive])
  @@map("staff")
}

model BandCohort {
  id                String             @id @default(uuid())
  name              String
  ageGroup          String             @map("age_group")
  scheduleDay       String             @map("schedule_day")
  scheduleSlot      String             @map("schedule_slot")
  hubId             String             @map("hub_id")
  hub               Hub                @relation(fields: [hubId], references: [id])
  directorId        String?            @map("director_id")
  director          Staff?             @relation("DirectorRelation", fields: [directorId], references: [id], onDelete: SetNull)
  students          Student[]
  attendances       Attendance[]
  members           BandMember[]
  showcaseTheme     String?            @map("showcase_theme")
  showcaseVenue     String?            @map("showcase_venue")
  showcaseDate      DateTime?          @map("showcase_date")
  setlistSongs      SetlistSong[]
  rehearsalSessions RehearsalSession[]
  createdAt         DateTime           @default(now()) @map("created_at")

  @@index([hubId, ageGroup])
  @@index([directorId])
  @@map("band_cohorts")
}

model BandMember {
  id        String     @id @default(uuid())
  studentId String     @map("student_id")
  cohortId  String     @map("cohort_id")
  student   Student    @relation(fields: [studentId], references: [id], onDelete: Cascade)
  cohort    BandCohort @relation(fields: [cohortId], references: [id], onDelete: Cascade)

  @@unique([studentId, cohortId])
  @@map("band_members")
}

model VaultSong {
  id             String   @id @default(cuid())
  title          String
  artist         String
  songsterrId    Int?     @map("songsterr_id")
  songsterrUrl   String?  @map("songsterr_url")
  youtubeVideoId String   @map("youtube_video_id")
  tempoBpm       Int?     @map("tempo_bpm")
  tuning         String?
  difficulty     String?  // "Beginner", "Intermediate", "Advanced"
  tracks         Json?    // Array of track names
  createdAt      DateTime @default(now()) @map("created_at")
  updatedAt      DateTime @updatedAt @map("updated_at")

  @@index([artist, title])
  @@index([difficulty])
  @@map("vault_songs")
}

model RehearsalSession {
  id              String     @id @default(cuid())
  bandId          String     @map("band_id")
  band            BandCohort @relation(fields: [bandId], references: [id], onDelete: Cascade)
  title           String
  startTime       DateTime   @map("start_time")
  endTime         DateTime   @map("end_time")
  isRemote        Boolean    @default(true) @map("is_remote")
  lutefishRoomUrl String?    @map("lutefish_room_url")
  notes           String?    @db.Text
  setlistSongIds  String[]   @default([]) @map("setlist_song_ids")
  createdAt       DateTime   @default(now()) @map("created_at")
  updatedAt       DateTime   @updatedAt @map("updated_at")

  @@index([bandId, startTime])
  @@map("rehearsal_sessions")
}
```

---

## 3. Database Seed Configuration

**File:** `packages\database\prisma\seed.ts` (Excerpt for Vault Songs & Rehearsal Sessions)

```typescript
// Seed Vault Songs Repertoire
const repertoireSongs = [
  {
    title: 'Everlong',
    artist: 'Foo Fighters',
    songsterrId: 86505,
    songsterrUrl: 'https://www.songsterr.com/a/wsa/foo-fighters-everlong-tab-s86505',
    youtubeVideoId: 'eBG7P-K-r1Y',
    tempoBpm: 158,
    tuning: 'Drop D',
    difficulty: 'Advanced',
    tracks: ['Lead Guitar', 'Rhythm Guitar', 'Bass', 'Drums', 'Vocals'],
  },
  {
    title: 'Back in Black',
    artist: 'AC/DC',
    songsterrId: 104,
    songsterrUrl: 'https://www.songsterr.com/a/wsa/ac-dc-back-in-black-tab-s104',
    youtubeVideoId: 'pAgnJDJN4VA',
    tempoBpm: 93,
    tuning: 'E Standard',
    difficulty: 'Intermediate',
    tracks: ['Lead Guitar', 'Rhythm Guitar', 'Bass', 'Drums', 'Vocals'],
  },
];

// Seed Lutefish Rehearsal Session
await prisma.rehearsalSession.upsert({
  where: { id: 'session-outlaws-live-01' },
  update: {
    bandId: cohortOutlaws.id,
    title: 'Wednesday Main Stage Rehearsal: Hard Rock Anthems',
    startTime: sessionStartTime,
    endTime: sessionEndTime,
    isRemote: true,
    lutefishRoomUrl: 'https://app.lutefish.com/session/nxt-outlaws-live',
    notes: 'Focus on guitar solos for Everlong and dynamic breakdown in Back in Black. Ensure buffer is staging below 6ms.',
    setlistSongIds: outlawsSongIds,
  },
  create: {
    id: 'session-outlaws-live-01',
    bandId: cohortOutlaws.id,
    title: 'Wednesday Main Stage Rehearsal: Hard Rock Anthems',
    startTime: sessionStartTime,
    endTime: sessionEndTime,
    isRemote: true,
    lutefishRoomUrl: 'https://app.lutefish.com/session/nxt-outlaws-live',
    notes: 'Focus on guitar solos for Everlong and dynamic breakdown in Back in Black. Ensure buffer is staging below 6ms.',
    setlistSongIds: outlawsSongIds,
  },
});
```

---

## 4. Identity & Access Management

**File:** `apps\web\src\lib\iam.ts`

```typescript
import { auth0 } from './auth0';
import prisma from './prisma';
import { cookies } from 'next/headers';
import { getBlindIndex, decryptText } from './encryption';

export interface IAMProfile {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: 'STUDENT' | 'ADMIN' | 'DIRECTOR' | 'INSTRUCTOR';
  hubId: string;
  hasLutefishDevice?: boolean;
  lutefishUsername?: string | null;
}

export async function getIAMProfile(): Promise<IAMProfile | null> {
  let sub = '';
  let email = '';

  try {
    const session = await auth0.getSession();
    if (session && session.user) {
      sub = session.user.sub;
      email = session.user.email || '';
    }
  } catch (err) {
    console.warn('[IAM] Could not resolve Auth0 session:', err);
  }

  // Fallback to mock cookie in development
  if (!email && process.env.NODE_ENV === 'development') {
    try {
      const cookieStore = await cookies();
      const mockEmailCookie = cookieStore.get('mock_user_email');
      if (mockEmailCookie && mockEmailCookie.value) {
        email = mockEmailCookie.value;
        sub = `mock-auth0-${email}`;
      }
    } catch (cookieErr) {
      console.warn('[IAM] Could not read mock cookies:', cookieErr);
    }
  }

  if (!email) return null;
  const emailLower = email.toLowerCase();

  try {
    // 1. Staff Check
    let staff = await prisma.staff.findUnique({ where: { email } });
    if (staff) {
      return {
        id: staff.id,
        userId: staff.userId,
        email: staff.email,
        name: staff.name,
        role: staff.role as any,
        hubId: staff.hubId,
        hasLutefishDevice: staff.hasLutefishDevice,
        lutefishUsername: staff.lutefishUsername,
      };
    }

    // 2. Student Check
    const emailHash = getBlindIndex(emailLower);
    let student = await prisma.student.findUnique({ where: { emailHash } });
    if (student) {
      const decryptedEmail = decryptText(student.emailEncrypted);
      return {
        id: student.id,
        userId: student.userId,
        email: decryptedEmail || email,
        name: student.name,
        role: 'STUDENT',
        hubId: student.hubId,
        hasLutefishDevice: student.hasLutefishDevice,
        lutefishUsername: student.lutefishUsername,
      };
    }
  } catch (err) {
    console.error('[IAM] Error querying database for user profile:', err);
  }

  return null;
}
```

---

## 5. Rehearsal & Lutefish API Endpoints

### `apps\web\src\app\api\rehearsals\[id]\route.ts`
```typescript
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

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

    let songs: any[] = [];
    if (session.setlistSongIds && session.setlistSongIds.length > 0) {
      songs = await prisma.vaultSong.findMany({
        where: { id: { in: session.setlistSongIds } },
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
    return NextResponse.json({ error: 'Failed to fetch rehearsal session' }, { status: 500 });
  }
}
```

### `apps\web\src\app\api\rehearsals\[id]\lutefish-url\route.ts`
```typescript
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { lutefishRoomUrl } = await req.json();

    const profile = await getIAMProfile();
    if (profile && profile.role === 'STUDENT') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const updated = await prisma.rehearsalSession.update({
      where: { id },
      data: { lutefishRoomUrl: lutefishRoomUrl || null },
    });

    return NextResponse.json({
      success: true,
      lutefishRoomUrl: updated.lutefishRoomUrl,
      updatedAt: updated.updatedAt,
    });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update Lutefish room URL' }, { status: 500 });
  }
}
```

### `apps\web\src\app\api\user\lutefish-status\route.ts`
```typescript
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getIAMProfile } from '@/lib/iam';

export async function PATCH(req: NextRequest) {
  try {
    const profile = await getIAMProfile();
    if (!profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { hasLutefishDevice, lutefishUsername } = await req.json();
    const verifiedAt = hasLutefishDevice ? new Date() : null;

    if (profile.role === 'STUDENT') {
      const updated = await prisma.student.update({
        where: { id: profile.id },
        data: {
          hasLutefishDevice: Boolean(hasLutefishDevice),
          ...(lutefishUsername !== undefined ? { lutefishUsername } : {}),
          lutefishVerifiedAt: verifiedAt,
        },
      });
      return NextResponse.json({ success: true, profile: updated });
    } else {
      const updated = await prisma.staff.update({
        where: { id: profile.id },
        data: {
          hasLutefishDevice: Boolean(hasLutefishDevice),
          ...(lutefishUsername !== undefined ? { lutefishUsername } : {}),
          lutefishVerifiedAt: verifiedAt,
        },
      });
      return NextResponse.json({ success: true, profile: updated });
    }
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update hardware status' }, { status: 500 });
  }
}
```

---

## 6. Frontend: Rehearsal Room & Lutefish Jam Launchpad

### `apps\web\src\components\rehearsal\LutefishLaunchCard.tsx`
```typescript
'use client';

import React, { useState } from 'react';

interface LutefishLaunchCardProps {
  sessionId: string;
  lutefishRoomUrl: string | null;
  hasDevice: boolean;
  canEditRoomUrl: boolean;
  onRoomUrlUpdated?: (newUrl: string) => void;
}

export default function LutefishLaunchCard({
  sessionId,
  lutefishRoomUrl: initialRoomUrl,
  hasDevice,
  canEditRoomUrl,
  onRoomUrlUpdated,
}: LutefishLaunchCardProps) {
  const [roomUrl, setRoomUrl] = useState(initialRoomUrl || '');
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlInput, setUrlInput] = useState(initialRoomUrl || '');
  const [saving, setSaving] = useState(false);

  const handleLaunchCompanion = () => {
    if (!roomUrl) return;

    // Launch dedicated companion popup window
    const companionWindow = window.open(
      roomUrl,
      'LutefishJamCompanion',
      'width=1200,height=800,menubar=no,toolbar=no,location=yes,status=no,resizable=yes,scrollbars=yes,noopener,noreferrer'
    );

    if (companionWindow) {
      companionWindow.focus();
    }
  };

  const handleSaveRoomUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/rehearsals/${sessionId}/lutefish-url`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lutefishRoomUrl: urlInput.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setRoomUrl(data.lutefishRoomUrl || '');
        setEditingUrl(false);
        onRoomUrlUpdated?.(data.lutefishRoomUrl || '');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-[#120d24] via-[#0d091b] to-[#080512] border border-cyan-500/25 rounded-sm p-6 relative overflow-hidden shadow-xl shadow-cyan-950/20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-sm bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <i className="fa-solid fa-tower-broadcast text-lg animate-pulse" />
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              Lutefish Virtual Rehearsal Hub
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Live peer-to-peer audio transmission with physical Lutefish Stream hardware.
            </p>
          </div>
        </div>
        <div className="bg-[#06040a] px-3 py-1.5 border border-cyan-500/20 rounded-sm flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span className="text-[10px] font-mono text-emerald-400 font-bold">~4.2ms Audio Buffer</span>
        </div>
      </div>

      {!hasDevice && (
        <div className="mb-5 p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-sm flex items-start gap-3 text-amber-200">
          <i className="fa-solid fa-triangle-exclamation text-amber-400 mt-0.5 text-sm shrink-0" />
          <div className="text-xs">
            <span className="font-bold block text-amber-300">Lutefish Stream Hardware Not Detected</span>
            <p className="text-[11px] text-amber-200/80 mt-0.5">
              To achieve real-time synchronized group performance, band members require a hardwired
              Lutefish Stream unit.
            </p>
          </div>
        </div>
      )}

      {roomUrl ? (
        <button
          type="button"
          onClick={handleLaunchCompanion}
          className="w-full py-4 px-6 bg-gradient-to-r from-pink-500 via-purple-600 to-cyan-500 hover:from-pink-400 text-white font-black text-sm uppercase tracking-widest rounded-sm transition-all shadow-lg flex items-center justify-center gap-3"
        >
          <i className="fa-solid fa-bolt-lightning text-yellow-300" />
          <span>⚡ Enter Live Lutefish Jam Room</span>
          <i className="fa-solid fa-arrow-up-right-from-square text-xs opacity-75" />
        </button>
      ) : (
        <div className="p-6 bg-[#080512] border border-dashed border-white/10 rounded-sm text-center">
          <p className="text-xs text-slate-400">Waiting for Band Director to Initialize Room</p>
        </div>
      )}
    </div>
  );
}
```

---

## 7. How to Open the Files in Your Editor
You can view and edit any of these files directly in VS Code or File Explorer:

1. Open PowerShell and navigate to your project:
   ```powershell
   cd "C:\Users\kbrou\Pictures\Saved Pictures\MUSIC SCHOOL"
   code .
   ```
2. Or open Windows File Explorer to:
   `C:\Users\kbrou\Pictures\Saved Pictures\MUSIC SCHOOL`
