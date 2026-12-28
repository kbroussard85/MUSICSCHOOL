'use client';

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const PILLARS = [
  {
    number: '01',
    title: 'Pillar 01 — Private Instruction',
    titleClass: 'text-pink-500',
    dotClass: 'bg-pink-500 shadow-[0_0_12px_rgba(236,72,153,0.75)]',
    borderClass: 'border-pink-500/25',
    body: 'Focused 1-on-1 sessions tied directly to real band repertoire, backing tracks, play-along drum tracks, and online vault access.',
  },
  {
    number: '02',
    title: 'Pillar 02 — Weekly Ensemble Labs',
    titleClass: 'text-purple-400',
    dotClass: 'bg-purple-400 shadow-[0_0_12px_rgba(192,132,252,0.75)]',
    borderClass: 'border-purple-400/25',
    body: 'Rehearsals in active Thornton, Westminster, and Broomfield studios with working musicians and remote ultra-low-latency Lutefish jams between sessions.',
  },
  {
    number: '03',
    title: 'Pillar 03 — The Live Stage',
    titleClass: 'text-cyan-400',
    dotClass: 'bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.75)]',
    borderClass: 'border-cyan-400/25',
    body: 'Real Colorado venue showcases—up to 16 live shows a year.',
  },
];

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

    // CSS lg:sticky handles left-column pinning (no GSAP pin: true).
    // ctx.revert() ensures clean instant route transitions on unmount.
    const ctx = gsap.context(() => {
      gsap.fromTo(
        progressBar,
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          transformOrigin: 'top center',
          scrollTrigger: {
            trigger: rightCol,
            start: 'top 72%',
            end: 'bottom 58%',
            scrub: true,
            invalidateOnRefresh: true,
          },
        }
      );

      pillarRefs.current.forEach((card) => {
        if (!card) return;
        gsap.fromTo(
          card,
          { opacity: 0.25, y: 36 },
          {
            opacity: 1,
            y: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: card,
              start: 'top 88%',
              end: 'top 48%',
              scrub: true,
              invalidateOnRefresh: true,
            },
          }
        );
      });
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative z-10 py-20 border-t border-slate-200 bg-slate-50"
    >
      <div className="max-w-5xl mx-auto px-6">
        <div className="cyber-card p-8 md:p-12 border-pink-500/25 bg-[#0b0813]/95 shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left Column: CSS lg:sticky Heading & Method Overview */}
            <div className="lg:col-span-5 lg:sticky lg:top-28">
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
                  Nxt Stage Music focuses on the community experience and was specifically created to bring musicians together. We understand that the next stage of development in learning an instrument is playing and performing with other musicians. Our program is a hybrid-learning, performance-based system that provides coached rehearsals and multiple live performances, while also granting access to a massive vault of online lesson material, including videos, tabs, sheet music, masterclasses, and more. Our upgraded package includes online ultra-low-latency one-on-one or group lessons and jam sessions using Lutefish hardware.
                </p>
              </div>
            </div>

            {/* Right Column: Vertical Progress Bar + GSAP Scrubbed Pillars 01-03 */}
            <div ref={rightColRef} className="lg:col-span-7 relative pl-7 md:pl-9">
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

              <div className="space-y-12 lg:space-y-24 py-2 lg:py-6">
                {PILLARS.map((pillar, index) => (
                  <div
                    key={pillar.number}
                    ref={(el) => {
                      pillarRefs.current[index] = el;
                    }}
                    className={`relative p-6 md:p-8 rounded-xl bg-[#06040a]/85 border ${pillar.borderClass} will-change-transform`}
                  >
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
