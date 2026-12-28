# Plan-First Architecture & Review Workflow

Before modifying or creating any source files, draft the complete strategy, component breakdown, and exact code/diffs in this file and **wait for explicit user approval**.

## Workflow Rules

1. **Architect First, Wait for Approval** — Do not edit application code or install packages until the user explicitly approves the draft plan below.
2. **Hard Efficiency & Loading Rules**
   - Prefer **zero-dependency native CSS and browser APIs** over external animation libraries.
   - Animate **GPU-composited `transform` and `opacity` only** (no layout thrashing, no box-shadow/blur animations on scroll).
   - Gate scroll listeners with **`IntersectionObserver`** so off-screen sections execute **zero JavaScript**.
   - Mutate styles directly via DOM refs (**zero React state re-renders** during scroll).
   - **No root layout animation wrappers** and **no page-to-page transitions** — keep all link clicks instant.
   - **No fake widgets**, 3D WebGL/Spline scenes, floating mascots, fake audio meters, BPM widgets, or unsolicited sound effects.
   - Respect `prefers-reduced-motion: reduce`.
3. **Verification & Diff Review** — After approved changes, verify with `git diff`, TypeScript (`tsc --noEmit`), ESLint, and desktop/mobile browser inspection before committing.

---

# Active Draft Plan: Three-Pillar Scroll-Choreographed Storytelling

**Status:** `IMPLEMENTED LOCALLY (UNCOMMITTED — READY FOR REVIEW)`

## 1. Goal & Non-Goals

### Goal
Add a single, ultra-lightweight scroll-choreographed storytelling effect to the existing **"OUR EDUCATIONAL METHOD" (Three-Pillar)** section **only**:
1. Pin the left-side heading (`"WE DON'T JUST TEACH NOTES. WE TEACH THE ECOSYSTEM OF MUSIC."` and overview copy) on desktop (`>= 768px`) while the user scrolls through Pillar 1, Pillar 2, and Pillar 3 on the right.
2. Smoothly fade and slide each Pillar into focus tied directly to scroll position, with a clean vertical progress bar filling as they scroll.

### Non-Goals / Untouched
- Zero new npm dependencies (no GSAP needed).
- Do **not** touch Hero, `<Header />`, Choose Your Band, What Makes Us Different, Our Locations, `<Footer />`, `layout.tsx`, `package.json`, or any existing copy.
- Do **not** add 3D WebGL/Spline scenes, floating mascots, fake audio meters, decorative UI widgets, page transitions, or root layout wrappers.

## 2. Why Zero-Dependency Native CSS + Scoped `rAF` (vs. GSAP)

| Criteria | Native CSS `sticky` + Scoped `rAF` (Recommended) | GSAP + ScrollTrigger |
| :--- | :--- | :--- |
| Added bundle size | **0 KB** (no new package) | ~28 KB gzipped |
| Pinning mechanism | Native CSS `md:sticky md:top-28` (compositor-thread, zero pin-spacers, zero CLS) | JS scroll pin + wrapper DOM nodes |
| Off-screen JS cost | **0 JS** (listener attaches only while section is intersecting via `IntersectionObserver`) | Active ScrollTrigger resize/scroll bookkeeping |
| React re-renders on scroll | **0** (direct ref mutations to `transform` / `opacity`) | 0 |
| Hydration & build overhead | Minimal | Extra package install & parse time |

> Note: CSS `position: sticky` requires ancestors not to use `overflow-x: hidden`. Switching `overflow-x: hidden` → `overflow-x: clip` in `page.tsx` line 9 and `globals.css` line 37 keeps **identical horizontal overflow clipping** with zero side effects while unlocking native compositor-thread sticky positioning.

## 3. Exact Files to Touch (Once Approved)

| Action | File | Change |
| :--- | :--- | :--- |
| **Create** | `apps/web/src/components/ThreePillarSection.tsx` | Self-contained client component with native sticky left heading, vertical scroll progress rail, and scroll-scrubbed Pillar 1 / 2 / 3 cards (100% verbatim copy and colors) |
| **Modify** | `apps/web/src/app/page.tsx` | (1) Line 9: `overflow-x-hidden` → `overflow-x-clip`; (2) Add `import ThreePillarSection from "@/components/ThreePillarSection";`; (3) Replace lines 343–391 (`{/* The Ecosystem of Music Section */}`) with `<ThreePillarSection />` |
| **Modify** | `apps/web/src/app/globals.css` | Line 37 (`body`): `overflow-x: hidden;` → `overflow-x: clip;` |

## 4. Exact Proposed Code & Diffs

### A. Create `apps/web/src/components/ThreePillarSection.tsx`

```tsx
'use client';

import React, { useEffect, useRef } from 'react';

const PILLARS = [
  {
    number: '01',
    title: 'Pillar 1: Private Instruction',
    titleClass: 'text-pink-500',
    dotClass: 'bg-pink-500 shadow-[0_0_12px_rgba(236,72,153,0.75)]',
    borderClass: 'border-pink-500/25',
    body: 'World-class technical instruction tailored to your goals. Learn scales, posture, and mechanics from certified coaches.',
  },
  {
    number: '02',
    title: 'Pillar 2: Weekly Rehearsals',
    titleClass: 'text-purple-400',
    dotClass: 'bg-purple-400 shadow-[0_0_12px_rgba(192,132,252,0.75)]',
    borderClass: 'border-purple-400/25',
    body: 'Step out of the bedroom. Collaborate with other players to master band setups, timing, and dynamic chemistry.',
  },
  {
    number: '03',
    title: 'Pillar 3: The Live Stage',
    titleClass: 'text-cyan-400',
    dotClass: 'bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.75)]',
    borderClass: 'border-cyan-400/25',
    body: 'Culminate your training by performing real, ticketed showcases at local venues. Build stage confidence under spotlights.',
  },
];

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export default function ThreePillarSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const rightColRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const pillarRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const section = sectionRef.current;
    const rightCol = rightColRef.current;
    const progressBar = progressBarRef.current;
    if (!section || !rightCol || !progressBar) return;

    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (prefersReduced) {
      progressBar.style.transform = 'scaleY(1)';
      pillarRefs.current.forEach((card) => {
        if (!card) return;
        card.style.opacity = '1';
        card.style.transform = 'translate3d(0, 0, 0)';
      });
      return;
    }

    let rafId = 0;
    let listening = false;

    const update = () => {
      rafId = 0;
      const vh = window.innerHeight || 900;

      // Vertical progress bar fill tied directly to right column scroll position
      const rightRect = rightCol.getBoundingClientRect();
      const startY = vh * 0.72;
      const endY = vh * 0.58 - rightRect.height;
      const barProgress = clamp01((startY - rightRect.top) / Math.max(1, startY - endY));
      progressBar.style.transform = `scaleY(${barProgress.toFixed(4)})`;

      // Smooth fade + slide per Pillar tied directly to viewport scroll position
      const revealStart = vh * 0.9;
      const revealEnd = vh * 0.48;
      const revealRange = Math.max(1, revealStart - revealEnd);

      pillarRefs.current.forEach((card) => {
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const p = clamp01((revealStart - rect.top) / revealRange);
        const eased = 1 - Math.pow(1 - p, 2); // light ease-out
        const opacity = 0.25 + eased * 0.75;
        const y = (1 - eased) * 32;
        card.style.opacity = opacity.toFixed(3);
        card.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      });
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    const startListening = () => {
      if (listening) return;
      listening = true;
      window.addEventListener('scroll', scheduleUpdate, { passive: true });
      window.addEventListener('resize', scheduleUpdate, { passive: true });
      scheduleUpdate();
    };

    const stopListening = () => {
      if (!listening) return;
      listening = false;
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    // Set initial frame immediately so SSR/paint matches scroll position
    update();

    // Gate scroll listener so off-screen scrolling runs zero JS
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          startListening();
        } else {
          stopListening();
          // Ensure final values stay accurate after exiting viewport
          update();
        }
      },
      { rootMargin: '200px 0px 200px 0px' }
    );

    observer.observe(section);

    return () => {
      observer.disconnect();
      stopListening();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative z-10 py-20 border-t border-slate-200 bg-slate-50"
    >
      <div className="max-w-5xl mx-auto px-6">
        <div className="cyber-card p-8 md:p-12 border-pink-500/25 bg-[#0b0813]/95 shadow-2xl">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-12 items-start">
            {/* Left Column: Native CSS Sticky Heading & Method Overview */}
            <div className="md:col-span-5 md:sticky md:top-28">
              <span className="text-[10px] font-black uppercase tracking-widest text-pink-500 cyber-badge-pink px-3 py-1 block w-fit mb-6">
                Our Educational Method
              </span>

              <h3 className="font-heading text-2xl md:text-3xl font-black text-slate-100 uppercase tracking-wider mb-6 leading-tight">
                We don&apos;t just teach notes. <br />
                <span className="bg-gradient-to-r from-pink-500 via-purple-400 to-cyan-400 bg-clip-text text-transparent">
                  We teach the ecosystem of music.
                </span>
              </h3>

              <div className="space-y-4 text-xs md:text-sm text-slate-300 leading-relaxed font-semibold uppercase tracking-wider">
                <p>
                  Our three-pillar approach ensures you graduate from bedroom practice to center stage
                </p>
                <p className="text-slate-400 font-medium normal-case tracking-normal">
                  Nxt Stage Music focuses on the community experience and was specifically created to bring musicians together. We understand that the next stage of development in learning an instrument is playing and performing with other musicians. Our program is a hybrid-learning, performance-based system that provides coached rehearsals and multiple live performances, while also granting access to a massive vault of online lesson material, including videos, tabs, sheet music, masterclasses, and more. Our upgraded package includes online zero-latency one-on-one or group lessons and jam sessions using Lutefish hardware.
                </p>
              </div>
            </div>

            {/* Right Column: Vertical Scroll Progress Bar + Scrubbed Pillars 1-3 */}
            <div ref={rightColRef} className="md:col-span-7 relative pl-7 md:pl-9">
              {/* Vertical Progress Rail */}
              <div
                aria-hidden="true"
                className="absolute left-1.5 top-2 bottom-2 w-[2px] bg-slate-800 rounded-full overflow-hidden"
              >
                <div
                  ref={progressBarRef}
                  className="w-full h-full bg-gradient-to-b from-pink-500 via-purple-400 to-cyan-400 origin-top will-change-transform"
                  style={{ transform: 'scaleY(0)' }}
                />
              </div>

              <div className="space-y-12 md:space-y-24 py-2 md:py-6">
                {PILLARS.map((pillar, index) => (
                  <div
                    key={pillar.number}
                    ref={(el) => {
                      pillarRefs.current[index] = el;
                    }}
                    className={`relative p-6 md:p-8 rounded-xl bg-[#06040a]/85 border ${pillar.borderClass} will-change-transform`}
                  >
                    {/* Rail Node Dot */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[29px] md:-left-[37px] top-8 w-3 h-3 rounded-full ${pillar.dotClass}`}
                    />
                    <span className="block font-mono text-[10px] tracking-[0.22em] text-slate-500 uppercase mb-2">
                      Step {pillar.number}
                    </span>
                    <span
                      className={`block ${pillar.titleClass} uppercase font-black mb-3 text-xs md:text-sm tracking-wider`}
                    >
                      {pillar.title}
                    </span>
                    <p className="text-[11px] md:text-xs font-mono text-slate-300 leading-relaxed uppercase tracking-wide">
                      {pillar.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
```

### B. Diff for `apps/web/src/app/page.tsx`

```diff
 import Link from 'next/link';
 import Header from '../components/Header';
 import Footer from '../components/Footer';
+import ThreePillarSection from '@/components/ThreePillarSection';

 export default function LandingPage() {
   return (
-    <div className="min-h-screen text-[#f1ecff] font-sans antialiased overflow-x-hidden relative bg-[#06040a]">
+    <div className="min-h-screen text-[#f1ecff] font-sans antialiased overflow-x-clip relative bg-[#06040a]">
```

And lines 343–391:
```diff
-      {/* The Ecosystem of Music Section */}
-      <section className="relative z-10 py-20 border-t border-slate-200 bg-slate-50">
-        ...
-      </section>
+      {/* The Ecosystem of Music Section */}
+      <ThreePillarSection />
```

### C. Diff for `apps/web/src/app/globals.css`

```diff
   color: var(--foreground);
   font-family: var(--font-sans), sans-serif;
-  overflow-x: hidden;
+  overflow-x: clip;
 }
```

## 5. Verification Plan

1. Run `npx tsc --noEmit` inside `apps/web`.
2. Run ESLint on `apps/web/src/components/ThreePillarSection.tsx` and `apps/web/src/app/page.tsx`.
3. Inspect exact changes with `git diff`.
4. Verify live on `http://localhost:3000/`:
   - **Desktop (`1440×900`)**: Left heading pins cleanly while scrolling through Pillars 1 → 2 → 3; vertical progress bar fills from `0` to `1`; each Pillar smoothly fades and slides into focus.
   - **Mobile (`390×844`)**: Stacks cleanly without pinning collisions or horizontal overflow.
   - Confirm Hero, `<Header />`, Choose Your Band, What Makes Us Different, Our Locations, `<Footer />`, and instant navigation are untouched.

## 6. Approval Gate

- [x] User reviewed `PLAN_FIRST.md`
- [x] User approved implementation (local review before commit)

---

# Active Draft Plan: AI Guitar Transcriber & Tab Studio

**Status:** `IMPLEMENTED LOCALLY (UNCOMMITTED — READY FOR REVIEW)` — all 3 phases scaffolded locally with zero commits.

## 0. User-Confirmed Decisions & Local Environment

- **Rollout**: Both halves side-by-side in one phased plan (Shared JSON Contract → Python FastAPI `transcriber-worker` → Next.js `/transcriber` UI).
- **Persistence**: Existing **PostgreSQL + Prisma** (`packages/database/prisma/schema.prisma`) with a new `TranscriptionScore` model storing both structured `scoreJson` and `musicXml` (works seamlessly whether `DATABASE_URL` points to local Postgres or Supabase Postgres).
- **Route**: Authenticated dashboard route at `apps/web/src/app/(dashboard)/transcriber/`, linked right under **The Vault** in `apps/web/src/components/Sidebar.tsx`.
- **Detected Local Environment**:
  - `Python 3.12.10` installed.
  - `ffmpeg`, `yt-dlp`, and `nvidia-smi` are **not yet on `PATH`**. The worker will auto-detect `cuda` → `mps` → `cpu` and include exact Windows setup instructions (`winget install Gyan.FFmpeg yt-dlp.yt-dlp`).

---

## 1. Monorepo Folder Structure (Target Architecture)

```text
transcriber-worker/                        # Self-hosted Python FastAPI microservice
├── main.py                                # POST /transcribe, GET /status/{job_id}, POST /calibrate/{job_id}, GET /health
├── schemas.py                             # Pydantic v2 mirror of the shared TypeScript JSON contract
├── audio_pipeline.py                      # yt-dlp + FFmpeg → Demucs (htdemucs_6s) → pitch/onset backend → beat/meter grid
├── vision_pipeline.py                     # OpenCV + MediaPipe Hands (onset-synced) + 2-point logarithmic neck calibration
├── fusion.py                              # Pitch contour + hand landmarks → nuance tags → Score JSON
├── musicxml_export.py                     # Score JSON → Guitar MusicXML (strings, frets, bends, vibrato, slides, taps)
├── requirements.txt                       # FastAPI, uvicorn, pydantic, librosa, soundfile, opencv-python, mediapipe, optional heavy ML extras
└── README.md                              # Windows/Mac/Linux GPU+CPU install guide & env vars

packages/database/prisma/
└── schema.prisma                          # Add TranscriptionStatus enum + TranscriptionScore model

apps/web/src/
├── lib/transcriber/
│   ├── types.ts                           # Single-source-of-truth TypeScript contract
│   ├── musicxml.ts                        # Browser/server Score JSON → MusicXML generator (keeps alphaTab live on edit)
│   └── sampleScore.ts                     # Built-in "Solo Study #1" score (works immediately before starting Python worker)
├── app/api/transcriber/
│   ├── route.ts                           # GET list / POST create job & trigger Python worker
│   ├── [id]/route.ts                      # GET / PATCH (persist edits & calibration) / DELETE
│   └── webhook/route.ts                   # POST callback from Python worker (Bearer TRANSCRIBER_WEBHOOK_SECRET)
├── app/(dashboard)/transcriber/
│   ├── page.tsx                           # Server Component: IAM gate, loads saved scores + sample score
│   └── components/
│       ├── TranscriberWorkspace.tsx       # Client shell: split Video + Tab + Transport + Job launcher
│       ├── VideoSyncPlayer.tsx            # Local <video> (URL.createObjectURL) & YouTube IFrame rAF clock + syncOffsetMs
│       ├── NeckCalibrator.tsx             # 2-click line overlay on frame 1 (nut → high fret)
│       ├── AudioEngine.tsx                # Signalsmith Stretch WASM AudioWorklet + Speed Trainer loop (60% → 100%)
│       ├── ShorthandBar.tsx               # Lightweight live SVG rhythm beams, stems & counts (1 e & a) above each measure
│       ├── AlphaTabView.tsx               # Lazy-loaded @coderline/alphatab renderer + live playhead cursor
│       └── TabKeyboardEditor.tsx          # Tracker-style keyboard editor (arrows, 0–24, Shift+Up/Down, 1–6/+/-, B/V/H/T/S)
├── components/Sidebar.tsx                 # Add "Transcriber" nav item right below "The Vault"
└── proxy.ts                               # Allow static WASM / AudioWorklet / SoundFont assets without auth middleware overhead
```

---

## 2. Phase 1 — Shared Data Contract, Prisma Model & API Routes

### A. Prisma Schema Addition (`packages/database/prisma/schema.prisma`)

```prisma
enum TranscriptionStatus {
  QUEUED
  PROCESSING
  READY
  FAILED
}

model TranscriptionScore {
  id               String              @id @default(cuid())
  title            String
  sourceType       String              @map("source_type") // "youtube" | "local" | "sample"
  sourceUrl        String?             @map("source_url")
  youtubeVideoId   String?             @map("youtube_video_id")
  workerJobId      String?             @unique @map("worker_job_id")
  status           TranscriptionStatus @default(QUEUED)
  progress         Int                 @default(0)
  stageMessage     String?             @map("stage_message")
  errorMessage     String?             @map("error_message") @db.Text
  syncOffsetMs     Int                 @default(0) @map("sync_offset_ms")
  tuning           String              @default("E2 A2 D3 G3 B3 E4")
  neckCalibration  Json?               @map("neck_calibration") // { nut: {x,y}, bridge: {x,y}, scaleFrets: 24 }
  scoreJson        Json?               @map("score_json")
  musicXml         String?             @map("music_xml") @db.Text
  ownerUserId      String              @map("owner_user_id")
  vaultSongId      String?             @map("vault_song_id")
  createdAt        DateTime            @default(now()) @map("created_at")
  updatedAt        DateTime            @updatedAt @map("updated_at")

  @@index([ownerUserId, createdAt])
  @@index([status])
  @@map("transcription_scores")
}
```

### B. Shared JSON Data Contract (`apps/web/src/lib/transcriber/types.ts` ↔ `transcriber-worker/schemas.py`)

```ts
export type TechniqueTag =
  | 'bend'
  | 'vibrato'
  | 'hammer_on'
  | 'pull_off'
  | 'tap'
  | 'sweep'
  | 'slide'
  | 'alt_pick';

export type DurationValue = 1 | 2 | 4 | 8 | 16 | 32; // whole .. 32nd

export interface NeckPoint {
  x: number; // normalized 0..1 relative to video frame width
  y: number; // normalized 0..1 relative to video frame height
}

export interface NeckCalibration {
  nut: NeckPoint;
  bridge: NeckPoint;
  maxFret: number; // default 24
}

export interface ScoreNote {
  string: 1 | 2 | 3 | 4 | 5 | 6; // 1 = high E, 6 = low E
  fret: number;                  // 0..24
  midiPitch: number;
  velocity: number;              // 0..1
  bendCents?: number;            // e.g. 100 (half step) or 200 (whole step)
  techniques: TechniqueTag[];
  confidence?: number;           // 0..1 from fusion engine
}

export interface ScoreEvent {
  id: string;
  beatOffset: number;            // 0-indexed offset inside measure in quarter-note beats
  duration: DurationValue;
  dotted?: boolean;
  isRest?: boolean;
  startMs: number;
  endMs: number;
  notes: ScoreNote[];
}

export interface ScoreMeasure {
  index: number;
  timeSignature: [number, number]; // e.g. [4, 4], [7, 8], [5, 4]
  bpm: number;
  startMs: number;
  endMs: number;
  events: ScoreEvent[];
}

export interface TranscriptionScorePayload {
  title: string;
  syncOffsetMs: number;
  tuning: string[];              // 6 entries low→high: ["E2","A2","D3","G3","B3","E4"]
  neckCalibration?: NeckCalibration | null;
  measures: ScoreMeasure[];
}
```

### C. Next.js API Routes
- **`GET /api/transcriber`**: Authenticated (`getIAMProfile()`); returns the user's saved scores (Admins/Directors/Instructors can view all shared scores).
- **`POST /api/transcriber`**: Validates payload (`title`, `sourceType`, optional `sourceUrl`, `neckCalibration`), creates a `TranscriptionScore` row (`QUEUED`), forwards job + webhook callback URL to `TRANSCRIBER_WORKER_URL/transcribe` if configured (returns clean `503` guidance if the local Python worker isn't running).
- **`GET / PATCH / DELETE /api/transcriber/[id]`**: Owner or staff access; `PATCH` persists `scoreJson`, `musicXml`, `syncOffsetMs`, and `neckCalibration` edits.
- **`POST /api/transcriber/webhook`**: Verifies `Authorization: Bearer ${TRANSCRIBER_WEBHOOK_SECRET}` using `crypto.timingSafeEqual`; updates `status`, `progress`, `stageMessage`, `scoreJson`, and `musicXml` when the worker reports completion or failure.

### D. New Environment Variables (documented in `.env.example`)
- `TRANSCRIBER_WORKER_URL="http://127.0.0.1:8000"`
- `TRANSCRIBER_WEBHOOK_SECRET="change-me-shared-secret"`

---

## 3. Phase 2 — Self-Hosted Python FastAPI Worker (`transcriber-worker/`)

### Endpoints (`main.py`)
- `GET /health` — reports active compute device (`cuda` / `mps` / `cpu`), installed backends (`demucs`, `basic_pitch`, `fretnet`, `muscriptor`, `beat_this`, `madmom`, `mediapipe`, `ffmpeg`, `yt-dlp`).
- `POST /transcribe` — accepts `{ jobId, sourceUrl | localPath, neckCalibration, webhookUrl, callbackToken }`, runs pipeline in a background task, immediately returns `202 Accepted` with `{ jobId, status: "QUEUED" }`.
- `GET /status/{job_id}` — returns current `{ jobId, status, progress, stageMessage, result?, error? }`.
- `POST /calibrate/{job_id}` — updates the 2-point neck line and re-runs fast vision/fusion mapping without re-running Demucs audio separation.

### Audio Pipeline (`audio_pipeline.py`)
1. **Ingest & Split**: `yt-dlp` (if YouTube URL) + `ffmpeg` → `audio.wav` (`44.1 kHz`, mono/stereo) and `video.mp4` (`30 fps`).
2. **Stem Isolation**: `demucs` (`htdemucs_6s`) → isolates the `guitar` stem (gracefully falls back to full mix if `demucs` extra is not installed).
3. **Note Onsets, Offsets & Pitch Contours (Pluggable Backend)**:
   - Env var `TRANSCRIBER_MODEL=auto|basic_pitch|fretnet|muscriptor`.
   - `basic-pitch` (`spotify/basic-pitch`) runs locally on CPU/GPU and works smoothly with Python 3.12 as the default starter backend.
   - Clean adapter hooks for **FretNet** (`guitar-transcription-continuous`) and **MuScriptor** so you can swap to higher-accuracy continuous string/fret models without touching `fusion.py` or `main.py`.
4. **Beat Grid, Tempo Map & Variable Time Signatures**:
   - `beat_this` / `madmom` adapters for variable meters (`7/8`, `5/4`, tempo changes) with a `librosa.beat.beat_track` fallback so the worker runs out of the box.

### Vision Pipeline (`vision_pipeline.py`)
1. Uses **OpenCV + MediaPipe Hands** (`static_image_mode=False, max_num_hands=2`).
2. Samples frames **synced strictly to detected note onsets** (plus brief post-onset windows) so CPU runs stay fast instead of processing every redundant frame.
3. Projects fretting-hand landmarks onto the user's 2-point **Neck Calibration** line using the real guitar logarithmic fret formula:
   $$d(n) = L \cdot \left(1 - 2^{-n/12}\right)$$
   mapping normalized position directly to fret zone `0–24`.
4. Tracks picking-hand trajectory across onset windows:
   - Right hand crosses onto fretboard during onset → `tap`.
   - Continuous diagonal vector across adjacent strings with overlapping decay → `sweep`.
   - Alternating up/down vector at pick zone → `alt_pick`.

### Fusion & Nuance Post-Processor (`fusion.py` + `musicxml_export.py`)
- **Bend**: Continuous $f_0$ rise of `+100` to `+200+` cents after onset with no new pick transient.
- **Vibrato**: Periodic $f_0$ modulation at `4–7 Hz` during sustain tail.
- **Legato (`hammer_on` / `pull_off`)**: Pitch jump between consecutive notes with low percussive onset energy.
- **Tapping / Sweeping**: Directly applied from MediaPipe picking-hand flags.
- Exports validated `ScorePayload` JSON (via Pydantic v2) **and** Guitar MusicXML with `<technical><string>` / `<fret>` / `<bend>` / `<hammer-on>` / `<pull-off>` / `<slide>` tags.

---

## 4. Phase 3 — Next.js `/transcriber` Frontend (Performance-First)

### Loading & Efficiency Guarantees
- **Zero impact on `/`, `/dashboard`, `/vault`**: `@coderline/alphatab`, `signalsmith-stretch`, and YouTube IFrame API are loaded **only inside `/transcriber`** via `next/dynamic({ ssr: false })` and dynamic `import()`.
- **Static assets** (alphaTab font/worker & Signalsmith WASM AudioWorklet) copied to `apps/web/public/transcriber/` and excluded from Auth0 middleware matching in `proxy.ts` so they cache cleanly with zero latency.
- **Single `requestAnimationFrame` transport clock** shared across `VideoSyncPlayer`, `AudioEngine`, `ShorthandBar`, and `AlphaTabView` — **zero React re-renders per animation frame** (cursor position updates via DOM refs/direct API calls).

### Component Breakdown (`apps/web/src/app/(dashboard)/transcriber/components/`)
1. **`TranscriberWorkspace.tsx`**: Split dark-stage layout matching Nxt Stage Music's palette (`#06040a`, `#0b0813`, `#ff007f`, `#00f0ff`, `#9d00ff`):
   - Top bar: score selector (includes built-in **"Solo Study #1"** + saved Prisma scores), New Transcription drawer (YouTube URL / local file), Sync Offset (`-500ms`..`+500ms`), and Save button (`PATCH /api/transcriber/[id]`).
   - Left pane: `VideoSyncPlayer` + toggleable `NeckCalibrator` overlay + `AudioEngine` Speed Trainer controls.
   - Right pane: `ShorthandBar` synced directly above `AlphaTabView` + focused `TabKeyboardEditor` strip.
2. **`VideoSyncPlayer.tsx`**:
   - Local video: instant `URL.createObjectURL(file)` in HTML5 `<video>`.
   - YouTube stream: YouTube IFrame API synced via `player.getCurrentTime() * 1000 + syncOffsetMs`.
3. **`NeckCalibrator.tsx`**:
   - Lightweight SVG overlay on frame 1 where the user clicks twice (nut → high fret/bridge) to place the calibration line, displaying normalized `{ nut, bridge }` coordinates and saving to Prisma/worker.
4. **`AudioEngine.tsx`**:
   - Web Audio API + **Signalsmith Stretch WASM** `AudioWorklet` for clean pitch-locked slowdown (`50%`–`100%`).
   - **Speed Trainer Loop**: user selects start/end bars, start %, step % (e.g., `+5%`), and target % (e.g., `100%`). Each loop wrap increments tempo automatically while locking pitch.
   - Graceful fallback if user hasn't dropped a local audio file yet (synthesizes a silent master clock / optional video audio playback rate sync).
5. **`ShorthandBar.tsx`**:
   - Pure lightweight SVG rhythm strip directly above each measure showing stems, beams, rests, dots, and counts (`1 e & a`) computed live from `measure.events`. Updates instantaneously on every duration edit.
6. **`AlphaTabView.tsx`**:
   - Lazy-loaded `@coderline/alphatab` wrapper consuming MusicXML generated by `lib/transcriber/musicxml.ts`.
   - Exposes seek-on-click, loop-range highlight, and live cursor tracking driven by the shared `rAF` clock.
7. **`TabKeyboardEditor.tsx`**:
   - `ArrowLeft / ArrowRight`: move across beats/events.
   - `ArrowUp / ArrowDown`: move across strings `1–6`.
   - `0–24`: overwrite fret number (multi-digit timed buffer, e.g., `1` then `2` → fret `12`).
   - `Shift + ArrowUp / ArrowDown`: move note to adjacent string while **auto-calculating the pitch-equivalent fret** (`nextFret = oldMidi - tuningMidi[nextString]`, clamped `0..24`).
   - `1–6` or `+` / `-`: change rhythmic duration (`whole`..`32nd`) and immediately re-beam `ShorthandBar` + regenerate MusicXML.
   - `B` / `V` / `H` / `T` / `S`: toggle `bend`, `vibrato`, `hammer_on`, `tap`, or `slide`.
   - `Backspace` / `Delete`: clear note / toggle rest.
   - Undo (`Ctrl+Z`) / Redo (`Ctrl+Y`).

---

## 5. Phase 4 — Verification Plan

1. **Prisma & Shared Contract**:
   - Run `npm run db:validate` and `npm run db:generate` (and `db:push` only once you confirm DB connectivity).
   - Confirm TypeScript types (`types.ts`) and Pydantic v2 schemas (`schemas.py`) accept identical sample JSON (`Solo Study #1`).
2. **Python Worker**:
   - Run `python -m py_compile transcriber-worker/*.py` and a self-test verifying `/health`, Pydantic schema round-trip, nuance classifier rules (bend/vibrato/legato/tap/sweep), and MusicXML export.
3. **Next.js App**:
   - Run `npx tsc --noEmit`, ESLint on all new/modified files, and `npm run build --workspace=web -- --webpack`.
   - Verify `/` and `/dashboard` bundle size stays unaffected by `alphaTab` / `signalsmith-stretch`.
4. **Live Browser Check (`http://localhost:3000/transcriber`)**:
   - Confirm `"Solo Study #1"` renders in `ShorthandBar` + `AlphaTabView` with zero console errors.
   - Test keyboard editor: arrow navigation, `0–24` fret overwrite, `Shift+Up/Down` pitch-equivalent fret recalculation, `1–6` / `+`/`-` live re-beaming, and `B/V/H/T/S` technique toggles.
   - Test `NeckCalibrator` 2-click line placement and `AudioEngine` Speed Trainer state progression.

---

## 6. Approval Gate

Pick how you'd like to proceed (no files created or modified yet):
- [ ] **Approve Phase 1 only** (Prisma model + shared TS/Python types + MusicXML helper + sample score + API routes)
- [ ] **Approve Phase 2 only** (`transcriber-worker/` FastAPI scaffold)
- [ ] **Approve Phase 3 only** (Next.js `/transcriber` UI + Sidebar link using built-in `"Solo Study #1"`)
- [x] **Approve all 3 phases** to build end-to-end locally before any commits
