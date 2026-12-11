"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { fraunces } from "@/lib/fonts";
import BookVisitSection from "@/components/BookVisitSection";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { gsap, useGSAP } from "@/lib/gsap";

const INK = "text-[#23403d] dark:text-[#edf7f5]";
const SUB = "text-[#23403d]/65 dark:text-white/60";

const PRACTICES = [
  {
    title: "Back & Spine Care",
    desc: "Disc, sciatica and postural pain — rebuilt from the core.",
    fee: "₹600 / session",
    tint: "bg-[#e4efe6]/70 dark:bg-[#2c4232]/40",
  },
  {
    title: "Sports Injury Rehab",
    desc: "ACL, sprains and strains — back to sport, stronger.",
    fee: "₹800 / session",
    tint: "bg-[#ddebf7]/70 dark:bg-[#2b3f55]/40",
  },
  {
    title: "Neck & Shoulder Pain",
    desc: "Stiffness, frozen shoulder, whiplash — gently eased.",
    fee: "₹600 / session",
    tint: "bg-[#e6e1f7]/70 dark:bg-[#3d3660]/40",
  },
  {
    title: "Post-Surgical Rehab",
    desc: "Joint replacements and fractures — rehabbed safely.",
    fee: "₹900 / session",
    tint: "bg-[#fde8d8]/70 dark:bg-[#5a3d28]/40",
  },
  {
    title: "Neurological Rehab",
    desc: "Stroke and Parkinson's — retraining control and balance.",
    fee: "₹1000 / session",
    tint: "bg-[#f9e2e2]/70 dark:bg-[#5c3436]/40",
  },
  {
    title: "Geriatric Mobility Care",
    desc: "Arthritis and fall prevention — independence, kept.",
    fee: "₹700 / session",
    tint: "bg-[#dcf0e4]/70 dark:bg-[#2c4a3a]/40",
  },
];

const MARQUEE = [
  "Back & Spine Care",
  "Sports Injury Rehab",
  "Neck & Shoulder Pain",
  "Post-Surgical Rehab",
  "Neurological Rehab",
  "Geriatric Mobility Care",
];

/**
 * MoveWell landing — minimalist pastel.
 * Soft colours, generous whitespace, and one calm animated figure
 * performing a guided shoulder-mobility exercise.
 */
export default function LandingPage() {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (reduced) {
        gsap.set(".hl-inner", { yPercent: 0 });
        gsap.set("[data-fade]", { opacity: 1, y: 0 });
        return;
      }
      gsap.fromTo(
        ".hl-inner",
        { yPercent: 118 },
        {
          yPercent: 0,
          duration: 1.2,
          stagger: 0.12,
          ease: "power4.out",
          delay: 0.15,
        },
      );
      gsap.fromTo(
        "[data-fade]",
        { opacity: 0, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.9,
          stagger: 0.08,
          ease: "power3.out",
          delay: 0.55,
        },
      );
      // Slow Ken Burns drift on the hero illustration — the image breathes.
      gsap.to("[data-hero-drift]", {
        scale: 1.07,
        duration: 14,
        yoyo: true,
        repeat: -1,
        ease: "sine.inOut",
      });
    },
    { scope: rootRef },
  );

  return (
    <div
      ref={rootRef}
      className="relative bg-[#fbf9f5] text-[#23403d] dark:bg-abyss-950 dark:text-[#edf7f5]"
    >
      {/* ── header ── */}
      <header
        data-fade
        className="relative z-20 border-b border-[#23403d]/10 dark:border-white/10"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-3" aria-label="MoveWell home">
            <Logo size={34} />
            <span className="leading-none">
              <span className={`${fraunces.className} block text-[22px] font-medium tracking-tight`}>
                MoveWell
              </span>
              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.3em] text-[#23403d]/55 dark:text-white/50">
                Physiotherapy Studio
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-6">
            <Link
              href="/login"
              className="hidden text-sm font-medium text-[#23403d]/70 underline-offset-4 transition-colors hover:text-[#23403d] hover:underline sm:block dark:text-white/70 dark:hover:text-white"
            >
              Clinic Login
            </Link>
            <Link
              href="/signup"
              className="hidden rounded-full bg-[#23403d] px-5 py-2.5 text-sm font-semibold text-[#fbf9f5] shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift sm:block dark:bg-mint-300 dark:text-abyss-950"
            >
              Register your clinic
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* ── hero ── */}
      <main className="mx-auto w-full max-w-6xl px-6">
        <section className="grid items-center gap-10 py-16 sm:py-20 lg:grid-cols-2 lg:gap-6 lg:py-10">
          <div>
            <p
              data-fade
              className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#23403d]/50 dark:text-white/45"
            >
              MoveWell Physiotherapy Studio
            </p>
            <h1
              className={`${fraunces.className} mt-6 text-[clamp(3.2rem,7vw,5.25rem)] font-light leading-[1.05] tracking-[-0.015em]`}
            >
              <span className="block overflow-hidden pb-1">
                <span className="hl-inner block">Move well,</span>
              </span>
              <span className="block overflow-hidden pb-3">
                <span className="hl-inner block italic">live fully.</span>
              </span>
            </h1>
            <p data-fade className={`mt-6 max-w-md text-[16px] leading-relaxed ${SUB}`}>
              Personalised physiotherapy for pain, injury and recovery —
              hands-on care, clear plans, lasting results.
            </p>
            <div data-fade className="mt-9 flex flex-wrap items-center gap-5">
              <Link
                href="/login"
                className="group inline-flex items-center gap-3 rounded-full bg-[#23403d] py-4 pl-9 pr-7 text-[15px] font-semibold tracking-wide text-[#fbf9f5] shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
              >
                Clinic Login
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </Link>
              <Link
                href="/signup"
                className="text-sm font-semibold text-[#23403d]/70 underline decoration-[#23403d]/25 underline-offset-8 transition-colors hover:text-[#23403d] hover:decoration-[#23403d]/60 dark:text-white/60 dark:decoration-white/25 dark:hover:text-white"
              >
                Register your clinic
              </Link>
              <a
                href="#book"
                className="text-sm font-semibold text-[#23403d]/70 underline decoration-[#23403d]/25 underline-offset-8 transition-colors hover:text-[#23403d] hover:decoration-[#23403d]/60 dark:text-white/60 dark:decoration-white/25 dark:hover:text-white"
              >
                Book a visit
              </a>
              <a
                href="#practices"
                className="text-sm font-semibold text-[#23403d]/70 underline decoration-[#23403d]/25 underline-offset-8 transition-colors hover:text-[#23403d] hover:decoration-[#23403d]/60 dark:text-white/60 dark:decoration-white/25 dark:hover:text-white"
              >
                Explore practices
              </a>
            </div>
            <div data-fade className={`mt-10 flex flex-wrap gap-x-8 gap-y-2 text-[13px] font-medium ${SUB}`}>
              <span><strong className={`font-semibold ${INK}`}>2.5K+</strong> recoveries</span>
              <span><strong className={`font-semibold ${INK}`}>12K+</strong> sessions</span>
              <span><strong className={`font-semibold ${INK}`}>4.9</strong> patient rating</span>
            </div>
          </div>
          <div data-fade className="relative">
            {/* pastel glow behind the card */}
            <div aria-hidden="true" className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-[#ffd9c2]/60 via-[#e6e1f7]/50 to-[#ddebf7]/60 blur-2xl dark:from-[#7a4a2e]/30 dark:via-[#4a3f6e]/25 dark:to-[#2c4a63]/30" />
            <div className="relative overflow-hidden rounded-[2rem] border border-[#23403d]/10 shadow-lift dark:border-white/10">
              <div data-hero-drift className="relative aspect-[4/5] w-full">
                <Image
                  src="/hero-physio-animated.jpg"
                  alt="Physiotherapist guiding a patient through a shoulder exercise"
                  fill
                  sizes="(max-width: 1024px) 100vw, 520px"
                  className="object-cover"
                  priority
                />
              </div>
              {/* floating chips */}
              <div className="absolute left-5 top-5 animate-float-soft">
                <div className="flex items-center gap-2 rounded-full border border-white/40 bg-white/70 px-4 py-2 shadow-soft backdrop-blur dark:border-white/10 dark:bg-abyss-950/60">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#e8a87c]" />
                  <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.18em] text-[#23403d]/75 dark:text-white/70">
                    Guided shoulder rehab
                  </p>
                </div>
              </div>
              <div className="absolute bottom-5 right-5 animate-float-soft-2">
                <div className="flex items-center gap-2 rounded-full border border-white/40 bg-white/70 px-4 py-2 shadow-soft backdrop-blur dark:border-white/10 dark:bg-abyss-950/60">
                  <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.18em] text-[#23403d]/75 dark:text-white/70">
                    4.9 ★ patient rating
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── marquee ── */}
        <div className="overflow-hidden border-y border-[#23403d]/10 py-5 dark:border-white/10" aria-hidden="true">
          <div className="animate-marquee-x flex w-max items-center gap-10">
            {[...MARQUEE, ...MARQUEE].map((m, i) => (
              <span key={i} className="flex items-center gap-10">
                <span className={`${fraunces.className} whitespace-nowrap text-[19px] font-light italic text-[#23403d]/55 dark:text-white/50`}>
                  {m}
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#e8a87c]" />
              </span>
            ))}
          </div>
        </div>

        {/* ── practices ── */}
        <section id="practices" className="py-20 sm:py-24">
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#23403d]/50 dark:text-white/45">
            What we treat
          </p>
          <h2 className={`${fraunces.className} mt-4 max-w-xl text-[clamp(2rem,4.5vw,3.25rem)] font-light leading-[1.1] tracking-[-0.015em]`}>
            Six practices, <span className="italic">one goal</span> — pain-free movement.
          </h2>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PRACTICES.map((p) => (
              <article
                key={p.title}
                className={`${p.tint} rounded-[1.5rem] p-7 transition-transform duration-300 hover:-translate-y-1 sm:p-8`}
              >
                <h3 className={`${fraunces.className} text-[1.4rem] font-normal tracking-tight`}>
                  {p.title}
                </h3>
                <p className={`mt-3 text-[14.5px] leading-relaxed ${SUB}`}>
                  {p.desc}
                </p>
                <p className="mt-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#23403d]/50 dark:text-white/45">
                  {p.fee}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* ── book a visit ── */}
        <BookVisitSection />

        {/* ── doctor ── */}
        <section className="border-t border-[#23403d]/10 py-16 dark:border-white/10">
          <div className="flex flex-col items-start gap-8 sm:flex-row sm:items-center">
            <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-full border border-[#23403d]/10 shadow-soft dark:border-white/15">
              <Image
                src="/doctor-portrait.jpg"
                alt="Dr. Arjun Rao"
                fill
                sizes="112px"
                className="object-cover"
              />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#23403d]/50 dark:text-white/45">
                Your physiotherapist
              </p>
              <p className={`${fraunces.className} mt-2 text-[1.75rem] font-light tracking-tight`}>
                Dr. Arjun Rao
              </p>
              <p className={`mt-3 max-w-xl text-[15px] italic leading-relaxed ${SUB}`}>
                “We don&apos;t treat the scan. We treat the person carrying
                it — with patience, precision, and a plan.”
              </p>
            </div>
          </div>
        </section>

        {/* ── CTA ── */}
        <section className="pb-24 pt-8 text-center">
          <h2 className={`${fraunces.className} text-[clamp(2.2rem,5vw,3.75rem)] font-light leading-[1.08] tracking-[-0.015em]`}>
            Ready to <span className="italic">move well?</span>
          </h2>
          <p className={`mx-auto mt-5 max-w-md text-[15px] leading-relaxed ${SUB}`}>
            Step into the studio dashboard — today&apos;s sessions, patients,
            and revenue, all in one calm place.
          </p>
          <div className="mt-8">
            <Link
              href="/login"
              className="group inline-flex items-center gap-3 rounded-full bg-[#23403d] py-4 pl-9 pr-7 text-[15px] font-semibold tracking-wide text-[#fbf9f5] shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
            >
              Clinic Login
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </div>
          <p className="mt-5 text-sm text-[#23403d]/60 dark:text-white/50">
            Running a physiotherapy clinic?{" "}
            <Link href="/signup" className="font-semibold text-[#23403d] underline decoration-[#23403d]/30 underline-offset-4 hover:decoration-[#23403d] dark:text-white dark:decoration-white/30 dark:hover:decoration-white">
              Register your clinic
            </Link>{" "}
            — 7-day free trial, approved within a day.
          </p>
          <p className="mt-5 text-[10.5px] font-medium uppercase tracking-[0.24em] text-[#23403d]/40 dark:text-white/35">
            Demo POC
          </p>
        </section>
      </main>

      <footer className="border-t border-[#23403d]/10 py-8 text-center text-[11px] font-medium tracking-wide text-[#23403d]/40 dark:border-white/10 dark:text-white/35">
        © 2026 MoveWell Physiotherapy Studio · Designed &amp; built by Nirakar
        Nanda
        {" · "}
        <Link href="/admin/login" className="underline decoration-[#23403d]/25 underline-offset-4 transition-colors hover:text-[#23403d] hover:decoration-[#23403d] dark:decoration-white/25 dark:hover:text-white dark:hover:decoration-white">
          Developer login
        </Link>
      </footer>
    </div>
  );
}
