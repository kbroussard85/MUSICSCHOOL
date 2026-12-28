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
