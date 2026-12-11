"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { fraunces } from "@/lib/fonts";
import { gsap, useGSAP } from "@/lib/gsap";
import Logo from "@/components/Logo";
import AmbientBackground from "@/components/AmbientBackground";
import ThemeToggle from "@/components/theme/ThemeToggle";
import PasswordField, { fieldInputCls, fieldLabelCls } from "@/components/PasswordField";

// Developer Login — the entry point to /admin. Separate from Clinic Login:
// this session carries no clinicId and can never access clinic routes.
export default function AdminLoginPage() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notConfigured, setNotConfigured] = useState(false);
  const [busy, setBusy] = useState(false);

  // Already signed in as developer? Skip the form.
  useEffect(() => {
    let alive = true;
    api
      .adminMe()
      .then(() => {
        if (alive) router.replace("/admin");
      })
      .catch(() => {
        /* not signed in — stay on the login form */
      });
    return () => {
      alive = false;
    };
  }, [router]);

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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotConfigured(false);
    setBusy(true);
    try {
      await api.adminLogin(email.trim(), password);
      router.replace("/admin");
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 503) {
        setNotConfigured(true);
        setError(
          "Admin login is not configured on this backend — set ADMIN_EMAILS and ADMIN_PASSWORD in backend/.env and restart the backend.",
        );
      } else {
        setError(err instanceof Error ? err.message : "Login failed. Please try again.");
      }
      setBusy(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative flex min-h-svh items-center justify-center overflow-hidden bg-ivory px-5 py-12 text-ink dark:bg-abyss-950 dark:text-[#edf7f5]"
    >
      <AmbientBackground />

      {/* Soft glow orbs tinted to our theme */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div
          data-drift
          className="absolute -left-24 top-[8%] h-[26rem] w-[26rem] rounded-full bg-mint-300/50 blur-3xl dark:bg-mint-400/15"
        />
        <div
          data-drift
          className="absolute -right-28 top-[30%] h-[30rem] w-[30rem] rounded-full bg-amber-200/70 blur-3xl dark:bg-amber-200/10"
        />
        <div
          data-drift
          className="absolute -bottom-32 left-[22%] h-[24rem] w-[24rem] rounded-full bg-rose-200/60 blur-3xl dark:bg-rose-300/10"
        />
      </div>

      <div
        className="absolute right-5 top-5 z-20 flex items-center gap-3 sm:right-8 sm:top-8"
        data-reveal
      >
        <Link
          href="/login"
          className="group flex h-10 items-center gap-2 rounded-full border border-ink/10 bg-white/60 px-4 text-sm font-semibold text-ink/70 shadow-soft backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:text-ink dark:border-white/15 dark:bg-white/[0.06] dark:text-white/70 dark:hover:border-white/25 dark:hover:text-white"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="transition-transform duration-300 group-hover:-translate-x-0.5"
          >
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          Clinic Login
        </Link>
        <ThemeToggle />
      </div>

      <div className="relative z-10 w-full max-w-md">
        <div data-reveal className="glass-deep rounded-[1.75rem] p-8 sm:p-10">
          <div className="flex flex-col items-center text-center">
            <Logo size={52} />
            <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.28em] text-ink/45 dark:text-white/40">
              Developer Login
            </p>
            <h1 className={`${fraunces.className} mt-2 text-[2rem] font-light leading-tight tracking-tight`}>
              Developer Login
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-ink/55 dark:text-white/50">
              Sign in to manage clinics, approvals and subscriptions.
            </p>
          </div>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="admin-email" className={fieldLabelCls}>
                Email address
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={fieldInputCls}
              />
            </div>
            <PasswordField
              id="admin-password"
              label="Password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
            />

            {error && (
              <div
                className="rounded-xl border border-red-900/15 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200"
                role="alert"
              >
                {error}
                {notConfigured && (
                  <p className="mt-1.5 text-[12.5px] font-normal leading-relaxed">
                    This is set in the backend&apos;s <span className="font-mono">.env</span> file,
                    not in the app — it never leaves the server.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-ink py-3.5 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:translate-y-0 disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
            >
              {busy ? "Signing in…" : "Sign in as developer"}
            </button>
          </form>

          <p className="mt-6 text-center text-[12.5px] leading-relaxed text-ink/45 dark:text-white/40">
            This is Nirakar&apos;s back door — it is separate from Clinic Login and
            has no access to any clinic&apos;s sign-in.
          </p>
        </div>

        <p className="mt-6 text-center text-[11px] tracking-wide text-ink/40 dark:text-white/35" data-reveal>
          © 2026 MoveWell Physiotherapy Studio · Crafted by Nirakar Nanda
        </p>
      </div>
    </div>
  );
}
