# NXT STAGE MUSIC — Master Spec & Antigravity Prompt Pack

> **How to use this file:** Give this file to Antigravity (or save it in your repo root as `PLAN_FIRST.md`) and instruct the agent to follow the **Strict Guardrails** before making any code edits. Never run broad "redesign my site" prompts—execute one **Scoped Prompt** at a time.

---

## 1. Strict Guardrails (Mandatory for Every Prompt)

1. **Plan First, Code Second:** Before editing any file, output a text plan listing:
   - Exact files to be created or modified
   - Summary of changes per file
   - Any new npm/pip dependencies required
   Wait for explicit user approval before modifying code.
2. **Additive & Surgical Only:** Do NOT modify, refactor, restyle, or delete unrelated sections, components, layouts, or existing copy.
3. **Zero AI-Slop / Zero Fake Widgets:**
   - NO fake audio dashboards, BPM counters, dead preset buttons, frequency spectrum bars, faders, or decorative waveforms.
   - NO fake faculty/instructor placeholders (e.g., invented names).
   - NO physically impossible claims like `"0ms SYNC"` or `"zero audio lag"`—use **`"ultra-low-latency"`** or **`"real-time sync"`**.
   - NO Spline/WebGL 3D mascots or floating decorative widgets.
4. **Instant Page Navigation:**
   - Do NOT wrap the root layout in Framer Motion or page-transition providers.
   - Do NOT enable Next.js experimental View Transitions or 3D link-click animations. All link clicks must navigate instantaneously.
5. **Git Checkpoint First:** Before running any Antigravity prompt, save your clean state:
   ```bash
   git add -A && git commit -m "checkpoint before antigravity task"
   ```
   (If a pass goes wrong, run `git checkout -- .` to revert uncommitted changes immediately.)

---

## 2. Homepage Spec & Copy Direction (NXT STAGE MUSIC)

- **Brand Voice:** Authentic, working-musician-run Colorado rehearsal community—NOT a corporate franchise template.
- **Top Bar / Chrome:** Remove redundant cyber-dashboard status bars (`NXT STAGE MUSIC: ENROLLMENT ACTIVE`, `ACTIVE REHEARSAL STUDIOS`). Keep the navbar clean and spacious (`LESSONS`, `PRICING`, `Contact`, `LOG IN`, `SIGN UP`).
- **Hero Section:**
  - Remove any right-side `LIVE RIG` / `STAGE MONITOR` card, `128 BPM` badge, `0ms SYNC` label, frequency spectrum bars, and dead buttons.
  - Center the headline, motto, subtext, and primary CTA (`SIGN UP FOR YOUR FREE TRIAL`) cleanly over a moody, high-contrast real stage photo/loop (or clean dark gradient until real assets are placed in `/public/images`).
- **Three-Pillar Section (`OUR EDUCATIONAL METHOD`):**
  - Use CSS `lg:sticky` on the left heading column (`WE DON'T JUST TEACH NOTES. WE TEACH THE ECOSYSTEM OF MUSIC.`)—avoid GSAP `pin: true` to prevent layout shift and mobile jitter.
  - Use GSAP + ScrollTrigger on the right column to scrub a vertical progress line (`scaleY`) and smoothly reveal each pillar card tied to scroll position:
    - **Pillar 01 — Private Instruction:** Focused 1-on-1 sessions tied directly to real band repertoire, backing tracks, play-along drum tracks, and online vault access.
    - **Pillar 02 — Weekly Ensemble Labs:** Rehearsals in active Thornton, Westminster, and Broomfield studios with working musicians and remote ultra-low-latency Lutefish jams between sessions.
    - **Pillar 03 — The Live Stage:** Real Colorado venue showcases—up to 16 live shows a year.
  - Always clean up with `ctx.revert()` inside `useEffect` so route transitions stay instant.
- **Performance Pathways (Choose Your Band):**
  - Teen Rock (`AGES 13 - 17`): "No experience needed to start jamming."
  - All Stars (`AUDITION ONLY`): "Festival-ready sets & complex arrangements."
  - Adult Jam (`AGES 18+`): "Weeknight rehearsals for players who miss the stage."
- **What Makes Us Different:**
  - Clean 3-column static cards for Online Vault Access, Weekly Ensemble Labs, and Remote Lutefish Jams.
  - Replace all `"zero-latency"` / `"zero audio lag"` copy with `"ultra-low-latency"` / `"real-time, near-instant sync"`.
- **Credibility & Real Humans:**
  - Replace generic `"certified coaches"` phrasing with `"touring pros"` / `"active bandleaders"` / `"working musicians"`.

---

## 3. Video-to-Tab Transcription App (Technical Fix Spec)

Stack: Local self-hosted Next.js frontend + Python uvicorn FastAPI worker (zero paid external APIs).

### A. Diagnosing Pipeline Stalls
- **Stalling at 10%:** Check `ffmpeg -version` is available on Windows PATH; first-run model downloads can stall silently; CPU-bound Demucs on a 60s clip can take 1–3+ minutes. Provide a UI toggle to skip Demucs for already-isolated guitar tracks.
- **Stalling at 75%:** Sample every 5th frame (`frame_idx % 5 == 0`) and downscale width to 640px before MediaPipe inference; use Tasks API (`HandLandmarker`); ensure NumPy 2.x guards for `madmom`; update job status to `"error"` with traceback message on any exception.

### B. Guitar Stem Isolation (Fix Bad Note Detection)
- Use Demucs 6-stem (`htdemucs_6s`)—NOT 4-stem `htdemucs`.
- Pass only `guitar.wav` to pitch/note detection.
- Apply an 80 Hz – 5 kHz bandpass filter to strip sub-bass rumble and cymbal bleed.
- Add UI toggle: Full Mix (Isolate Guitar with Demucs 6-stem) vs Already Isolated Guitar Track (Fast Mode).

### C. alphaTab Video-Synced Playhead & Auto-Scroll
- Enable `enablePlayer: true`, `enableCursor: true`, `enableAnimatedBeatCursor: true`, `scrollMode: alphaTab.ScrollMode.Continuous`, `scrollElement: scrollContainerRef.current`.
- Sync `api.timePosition = video.currentTime * 1000` inside a `requestAnimationFrame` loop while playing.

### D. Optional Web Tab Reference Lookup (Known Songs)
- Optional Song / Artist (Reference Lookup) input (e.g., `"Slipknot! - Grateful Dead"`).
- Fetch public web/tab reference prior via Songsterr / DuckDuckGo HTML before aligning against the isolated `htdemucs_6s` guitar stem; fall back to pure audio+vision pipeline when blank.

---

## 4. Scoped Prompts

### Prompt 1 — Homepage De-Slop & Copy Cleanup
1. Remove redundant top status bar (`NXT STAGE MUSIC: ENROLLMENT ACTIVE` / `ACTIVE REHEARSAL STUDIOS`).
2. Keep hero centered with no fake widgets.
3. Replace `"zero-latency"` / `"zero audio lag"` with `"ultra-low-latency"` / `"real-time, near-instant sync"`.
4. Replace `"certified coaches"` with `"touring pros"` / `"active bandleaders"`.
5. Ensure exact proof points on Teen Rock, All Stars, and Adult Jam.

### Prompt 2 — Add Scroll-Choreographed Three-Pillar Section
- CSS `lg:sticky` left heading column (NO GSAP `pin: true`).
- GSAP ScrollTrigger scrubbed `scaleY` progress rail + Pillar 01/02/03 reveal, cleaned up via `ctx.revert()`.

### Prompt 3 — Fix Transcription Pipeline Stalls & Add Guitar Stem Isolation
- Demucs 6-stem (`htdemucs_6s`), 80 Hz – 5 kHz bandpass, `isolate_guitar: bool = True` toggle, MediaPipe `frame_idx % 5 == 0` + 640px downscale, full exception tracebacks setting job status to `"error"`.

### Prompt 4 — Add alphaTab Synced Cursor, Auto-Scroll & Song Reference Field
- `alphaTab` cursor + continuous auto-scroll synced to `video.currentTime * 1000`, optional Song / Artist web tab reference lookup.
