"use client";

// Shared shell for the account-recovery pages (forgot / reset / verify):
// same pastel system as signup — ambient background, glow orbs, glass card.

import { useRef } from "react";
import Link from "next/link";
import { fraunces } from "@/lib/fonts";
import { gsap, useGSAP } from "@/lib/gsap";
import Logo from "@/components/Logo";
import AmbientBackground from "@/components/AmbientBackground";
import ThemeToggle from "@/components/theme/ThemeToggle";

export default function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        gsap.set("[data-reveal]", { opacity: 1, y: 0 });
        return;
      }
      gsap.fromTo(
        "[data-reveal]",
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.9, stagger: 0.09, ease: "power3.out", delay: 0.15 },
      );
      gsap.utils.toArray<HTMLElement>("[data-drift]").forEach((el, i) => {
        gsap.to(el, {
          x: i % 2 === 0 ? 46 : -38,
          y: i % 2 === 0 ? -30 : 42,
          duration: 11 + i * 3.5,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
        });
      });
    },
    { scope: rootRef },
  );

  return (
    <div ref={rootRef} className="relative min-h-svh bg-ivory text-ink dark:bg-abyss-950 dark:text-[#edf7f5]">
      <AmbientBackground />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div data-drift className="absolute -left-24 top-[8%] h-[26rem] w-[26rem] rounded-full bg-mint-300/50 blur-3xl dark:bg-mint-400/15" />
        <div data-drift className="absolute -right-28 top-[30%] h-[30rem] w-[30rem] rounded-full bg-amber-200/70 blur-3xl dark:bg-amber-200/10" />
        <div data-drift className="absolute -bottom-32 left-[22%] h-[24rem] w-[24rem] rounded-full bg-rose-200/60 blur-3xl dark:bg-rose-300/10" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-svh w-full max-w-xl flex-col px-5 py-8">
        <header className="flex items-center justify-between" data-reveal>
          <Link href="/" className="flex items-center gap-3" aria-label="MoveWell home">
            <Logo size={36} />
            <span className="leading-none">
              <span className={`${fraunces.className} block text-[20px] font-medium tracking-tight`}>MoveWell</span>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.3em] text-ink/50 dark:text-white/45">
                Physiotherapy Studio
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-full border border-ink/10 bg-white/60 px-4 py-2 text-sm font-semibold text-ink/70 shadow-soft backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:text-ink dark:border-white/15 dark:bg-white/[0.06] dark:text-white/70 dark:hover:text-white"
            >
              Clinic Login
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center py-10">
          <div className="w-full" data-reveal>
            <div className="glass-deep rounded-[1.75rem] p-8 sm:p-10">
              <div className="text-center">
                <div className="flex justify-center">
                  <Logo size={52} />
                </div>
                <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.28em] text-ink/45 dark:text-white/40">
                  {eyebrow}
                </p>
                <h1 className={`${fraunces.className} mt-2 text-[2rem] font-light leading-tight tracking-tight`}>
                  {title}
                </h1>
                {subtitle && (
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink/55 dark:text-white/50">
                    {subtitle}
                  </p>
                )}
              </div>
              {children}
            </div>

            <p className="mt-6 text-center text-[11px] tracking-wide text-ink/40 dark:text-white/35">
              © 2026 MoveWell Physiotherapy Studio · Crafted by Nirakar Nanda
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}

/** Primary pill button shared by the recovery pages. */
export const authPrimaryBtnCls =
  "w-full rounded-full bg-ink py-3.5 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:translate-y-0 disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950";

/** Inline error banner shared by the recovery pages. */
export function AuthError({ message }: { message: string }) {
  return (
    <div
      className="rounded-xl border border-red-900/15 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200"
      role="alert"
    >
      {message}
    </div>
  );
}

/** Success medallion + message shared by the recovery pages. */
export function AuthSuccess({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-mint-500/15 text-mint-700 dark:bg-mint-300/15 dark:text-mint-200">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 6L9 17l-5-5" />
        </svg>
      </div>
      {children}
    </div>
  );
}
