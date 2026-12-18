"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { fraunces, instrumentSerif } from "@/lib/fonts";
import BookVisitSection from "@/components/BookVisitSection";
import ThemeToggle from "@/components/theme/ThemeToggle";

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
 * MoveWell landing — cinematic hero, pastel below the fold.
 * Fullscreen looping video, glassmorphic nav, Instrument Serif headline
 * (Velorah-style), then the practices / booking / doctor sections.
 */
export default function LandingPage() {
  const heroVideoRef = useRef<HTMLVideoElement>(null);

  // The rest of the app honours prefers-reduced-motion; the hero loop
  // should too. It also stays on its poster under data-saver (no 1.3 MB
  // download) and pauses while scrolled out of view or the tab is hidden.
  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    if (reduced || saveData) return; // poster frame only

    let heroVisible = true;
    const syncPlayback = () => {
      if (heroVisible && !document.hidden) {
        void video.play().catch(() => {});
      } else {
        video.pause();
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        heroVisible = entry.isIntersecting;
        syncPlayback();
      },
      { threshold: 0.1 },
    );
    observer.observe(video);
    document.addEventListener("visibilitychange", syncPlayback);
    syncPlayback();
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, []);

  return (
    <div className="relative bg-[#fbf9f5] text-[#23403d] dark:bg-abyss-950 dark:text-[#edf7f5]">
      {/* ── cinematic hero ── */}
      <section className="cinema-hero relative flex min-h-screen flex-col overflow-hidden bg-background text-foreground">
        <video
          ref={heroVideoRef}
          loop
          muted
          playsInline
          preload="none"
          poster="/cinema-hero-poster.jpg"
          className="absolute inset-0 z-0 h-full w-full object-cover"
          aria-hidden="true"
        >
          <source src="/cinema-hero-physio.mp4" type="video/mp4" />
        </video>

        {/* glassmorphic navigation */}
        <nav className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-8 py-6">
          <Link
            href="/"
            aria-label="MoveWell home"
            className={`${instrumentSerif.className} text-3xl tracking-tight text-foreground`}
          >
            MoveWell<sup className="text-xs">®</sup>
          </Link>
          <div className="hidden items-center gap-8 md:flex">
            <Link href="/" className="text-sm text-foreground">
              Home
            </Link>
            <a
              href="#practices"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              Practices
            </a>
            <a
              href="#about"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              About
            </a>
            <a
              href="#book"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              Book a Visit
            </a>
            <Link
              href="/login"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              Clinic Login
            </Link>
          </div>
          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link
              href="/signup"
              className="liquid-glass rounded-full px-6 py-2.5 text-sm text-foreground transition-transform hover:scale-[1.03]"
            >
              Begin Journey
            </Link>
          </div>
        </nav>

        {/* hero copy */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-40 pt-32 text-center">
          <h1
            className={`${instrumentSerif.className} animate-fade-rise max-w-7xl text-5xl font-normal leading-[0.95] tracking-[-2.46px] sm:text-7xl md:text-8xl`}
          >
            Where{" "}
            <em className="not-italic text-muted-foreground">movement</em>{" "}
            rises{" "}
            <em className="not-italic text-muted-foreground">
              through the silence.
            </em>
          </h1>
          <p className="animate-fade-rise-delay mt-8 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Personalised physiotherapy for pain, injury and recovery. Amid
            the chaos of pain, we build calm spaces for sharp focus and
            steady healing.
          </p>
          <Link
            href="/signup"
            className="liquid-glass animate-fade-rise-delay-2 mt-12 cursor-pointer rounded-full px-14 py-5 text-base text-foreground transition-transform hover:scale-[1.03]"
          >
            Begin Journey
          </Link>
          <div className="animate-fade-rise-delay-2 mt-14 flex flex-wrap justify-center gap-x-10 gap-y-2 text-[11px] font-medium uppercase tracking-[0.24em] text-muted-foreground">
            <span>
              <strong className="font-semibold text-foreground">2.5K+</strong>{" "}
              recoveries
            </span>
            <span>
              <strong className="font-semibold text-foreground">12K+</strong>{" "}
              sessions
            </span>
            <span>
              <strong className="font-semibold text-foreground">4.9</strong>{" "}
              patient rating
            </span>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl px-6">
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
        <section id="practices" className="scroll-mt-20 py-20 sm:py-24">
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
        <section id="about" className="scroll-mt-20 border-t border-[#23403d]/10 py-16 dark:border-white/10">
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
        <Link href="/terms" className="underline decoration-[#23403d]/25 underline-offset-4 transition-colors hover:text-[#23403d] hover:decoration-[#23403d] dark:decoration-white/25 dark:hover:text-white dark:hover:decoration-white">
          Terms
        </Link>
        {" · "}
        <Link href="/privacy" className="underline decoration-[#23403d]/25 underline-offset-4 transition-colors hover:text-[#23403d] hover:decoration-[#23403d] dark:decoration-white/25 dark:hover:text-white dark:hover:decoration-white">
          Privacy Policy
        </Link>
        {" · "}
        <Link href="/admin/login" className="underline decoration-[#23403d]/25 underline-offset-4 transition-colors hover:text-[#23403d] hover:decoration-[#23403d] dark:decoration-white/25 dark:hover:text-white dark:hover:decoration-white">
          Developer login
        </Link>
      </footer>
    </div>
  );
}
