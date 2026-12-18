"use client";

// Shared shell for /terms and /privacy — same pastel system as the rest of
// MoveWell, tuned for long-form reading (comfortable measure, clear
// headings, mobile-safe).

import Link from "next/link";
import { fraunces } from "@/lib/fonts";
import Logo from "@/components/Logo";
import AmbientBackground from "@/components/AmbientBackground";
import ThemeToggle from "@/components/theme/ThemeToggle";

export interface LegalSection {
  heading: string;
  body: React.ReactNode;
}

export default function LegalPage({
  eyebrow,
  title,
  updated,
  intro,
  sections,
}: {
  eyebrow: string;
  title: string;
  updated: string;
  intro: React.ReactNode;
  sections: LegalSection[];
}) {
  return (
    <div className="relative min-h-svh bg-ivory text-ink dark:bg-abyss-950 dark:text-[#edf7f5]">
      <AmbientBackground />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-[4%] h-[26rem] w-[26rem] rounded-full bg-mint-300/40 blur-3xl dark:bg-mint-400/10" />
        <div className="absolute -right-28 top-[24%] h-[30rem] w-[30rem] rounded-full bg-amber-200/50 blur-3xl dark:bg-amber-200/[0.07]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-3xl px-5 py-8">
        <header className="flex items-center justify-between">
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

        <main className="py-10">
          <div className="glass-deep rounded-[1.75rem] p-7 sm:p-10">
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-ink/45 dark:text-white/40">
              {eyebrow}
            </p>
            <h1 className={`${fraunces.className} mt-2 text-[2.2rem] font-light leading-tight tracking-tight`}>
              {title}
            </h1>
            <p className="mt-2 text-[13px] font-medium text-ink/45 dark:text-white/40">
              Last updated: {updated}
            </p>
            <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-ink/75 dark:text-white/70">
              {intro}
            </div>

            <div className="mt-8 space-y-8">
              {sections.map((s, i) => (
                <section key={s.heading}>
                  <h2 className="text-[17px] font-semibold tracking-tight text-ink dark:text-white">
                    <span className="mr-2 text-ink/35 dark:text-white/30">{i + 1}.</span>
                    {s.heading}
                  </h2>
                  <div className="mt-2.5 space-y-3 text-[15px] leading-relaxed text-ink/75 dark:text-white/70 [&_a]:font-semibold [&_a]:text-ink [&_a]:underline [&_a]:decoration-ink/30 [&_a]:underline-offset-4 dark:[&_a]:text-white dark:[&_a]:decoration-white/30 [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-semibold [&_strong]:text-ink dark:[&_strong]:text-white">
                    {s.body}
                  </div>
                </section>
              ))}
            </div>
          </div>

          <footer className="mt-8 text-center text-[12px] font-medium tracking-wide text-ink/40 dark:text-white/35">
            © 2026 MoveWell Physiotherapy Studio ·{" "}
            <Link href="/terms" className="underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink dark:decoration-white/25 dark:hover:text-white">
              Terms
            </Link>
            {" · "}
            <Link href="/privacy" className="underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink dark:decoration-white/25 dark:hover:text-white">
              Privacy Policy
            </Link>
            {" · "}
            <Link href="/" className="underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink dark:decoration-white/25 dark:hover:text-white">
              Home
            </Link>
          </footer>
        </main>
      </div>
    </div>
  );
}
