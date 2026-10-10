"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/gsap";

/**
 * Minimalist line-art figure performing a slow shoulder-flexion exercise —
 * the kind of gentle, guided movement at the heart of physiotherapy.
 * Pastel blobs drift behind, a dashed arc traces the range of motion,
 * and a small readout shows the live flexion angle.
 */
export default function PhysioFigure({ className = "" }: { className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const degRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const armL = root.querySelector("[data-arm-l]");
    const armR = root.querySelector("[data-arm-r]");
    const arc = root.querySelector("[data-arc]");
    const figure = root.querySelector("[data-figure]");
    const readout = { v: 0 };
    const setDeg = () => {
      if (degRef.current) degRef.current.textContent = `${Math.round(readout.v)}°`;
    };

    // Calm breathing — the whole figure gently expands and settles.
    gsap.to(figure, {
      scale: 1.025,
      transformOrigin: "50% 90%",
      duration: 3.2,
      yoyo: true,
      repeat: -1,
      ease: "sine.inOut",
    });

    // Shoulder flexion loop: rest → overhead → hold → rest.
    const tl = gsap.timeline({ repeat: -1, defaults: { ease: "sine.inOut" } });
    tl.fromTo(
      arc,
      { opacity: 0 },
      { opacity: 1, duration: 1.2 },
      0.4,
    );
    tl.to(
      armL,
      { rotation: -160, svgOrigin: "120 108", duration: 2.6 },
      0,
    );
    tl.to(
      armR,
      { rotation: 160, svgOrigin: "120 108", duration: 2.6 },
      0,
    );
    tl.to(readout, { v: 160, duration: 2.6, onUpdate: setDeg }, 0);
    tl.to({}, { duration: 1.0 }); // hold at the top
    tl.to(arc, { opacity: 0, duration: 1.2 }, "<");
    tl.to(
      [armL, armR],
      { rotation: 0, duration: 2.6, onUpdate: undefined },
      "<",
    );
    tl.to(readout, { v: 0, duration: 2.6, onUpdate: setDeg }, "<");
    tl.to({}, { duration: 1.2 }); // rest

    return () => {
      tl.kill();
    };
  }, []);

  return (
    <div ref={rootRef} className={`relative ${className}`} aria-hidden="true">
      {/* pastel blobs */}
      <div className="absolute left-[4%] top-[8%] h-44 w-44 rounded-full bg-[#ffd9c2]/70 blur-3xl dark:bg-[#7a4a2e]/40 animate-blob-drift" />
      <div className="absolute right-[6%] top-[38%] h-56 w-56 rounded-full bg-[#d7e9f7]/80 blur-3xl dark:bg-[#2c4a63]/40 animate-blob-drift-2" />
      <div className="absolute bottom-[6%] left-[22%] h-40 w-40 rounded-full bg-[#ddd6f5]/70 blur-3xl dark:bg-[#4a3f6e]/40 animate-blob-drift" />

      {/* floating mini shapes */}
      <svg viewBox="0 0 24 24" className="absolute left-[10%] top-[16%] h-5 w-5 text-[#f0a988] dark:text-[#b97f5e] animate-float-soft" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <path d="M12 4v16M4 12h16" />
      </svg>
      <div className="absolute right-[12%] top-[12%] h-4 w-4 rounded-full bg-[#a9cdb4] dark:bg-[#4c6b55] animate-float-soft-2" />
      <div className="absolute bottom-[18%] right-[8%] h-7 w-7 rounded-full border-[3px] border-[#c3b3ee] dark:border-[#6a5c9e] animate-float-soft" />
      <div className="absolute bottom-[30%] left-[6%] h-3 w-3 rounded-full bg-[#8fb8dd] dark:bg-[#4a6a8c] animate-float-soft-2" />

      {/* the figure */}
      <svg
        viewBox="0 0 240 420"
        className="relative mx-auto h-[440px] w-auto text-[#23403d] dark:text-[#dcebe8] sm:h-[500px]"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
      >
        {/* range-of-motion arc */}
        <path
          data-arc
          d="M 66 256 A 156 156 0 0 1 174 256"
          stroke="#e8a87c"
          strokeWidth="3"
          strokeDasharray="7 9"
          opacity="0"
        />
        <g data-figure strokeWidth="11">
          {/* head */}
          <circle cx="120" cy="48" r="25" fill="#fbd9c2" />
          {/* neck + torso */}
          <path d="M120 76 L120 94" />
          <path d="M120 94 C120 150 120 200 120 248" />
          {/* left arm */}
          <g data-arm-l>
            <path d="M120 108 C100 130 90 155 84 182" />
            <path d="M84 182 C80 205 76 228 72 252" />
          </g>
          {/* right arm */}
          <g data-arm-r>
            <path d="M120 108 C140 130 150 155 156 182" />
            <path d="M156 182 C160 205 164 228 168 252" />
          </g>
          {/* legs */}
          <path d="M120 248 C110 285 102 315 98 348" />
          <path d="M98 348 L96 392" />
          <path d="M96 392 L120 392" strokeWidth="9" />
          <path d="M120 248 C130 285 138 315 142 348" />
          <path d="M142 348 L144 392" />
          <path d="M144 392 L120 392" strokeWidth="9" />
        </g>
        {/* soft ground shadow */}
        <ellipse cx="120" cy="404" rx="52" ry="8" fill="currentColor" opacity="0.1" stroke="none" />
      </svg>

      {/* live readout chip */}
      <div className="absolute bottom-[10%] left-1/2 -translate-x-1/2">
        <div className="flex items-center gap-2 rounded-full border border-[#23403d]/10 bg-white/70 px-4 py-2 shadow-soft backdrop-blur dark:border-white/10 dark:bg-white/[0.06]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#e8a87c]" />
          <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.18em] text-[#23403d]/70 dark:text-white/60">
            Shoulder flexion · <span ref={degRef}>0°</span>
          </p>
        </div>
      </div>
    </div>
  );
}
