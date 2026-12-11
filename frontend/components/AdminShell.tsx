"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/Logo";
import ToastProvider from "@/components/Toast";
import AmbientBackground from "@/components/AmbientBackground";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { fraunces } from "@/lib/fonts";
import { useRequireAdmin } from "@/lib/auth";

const ADMIN_ICON = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

// Minimal shell for the developer dashboard — deliberately separate from
// AppShell: an admin session is not a clinic session, so the clinic nav,
// clinic user card and clinic sign-out never appear here.
function AdminShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { admin, loading, adminLogout } = useRequireAdmin();

  if (loading || !admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory dark:bg-abyss-950">
        <div className="flex flex-col items-center gap-5">
          <Logo size={48} className="animate-pulse" />
          <div className="h-px w-44 overflow-hidden bg-ink/10 dark:bg-white/10">
            <div className="skeleton h-full w-full" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/45 dark:text-white/40">
            Opening developer dashboard
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory text-ink dark:bg-abyss-950 dark:text-[#edf7f5] lg:flex">
      <AmbientBackground />
      {/* Sidebar */}
      <aside className="relative z-10 hidden w-64 shrink-0 flex-col border-r border-white/60 bg-white/30 backdrop-blur-[28px] saturate-[1.6] dark:border-white/10 dark:bg-white/[0.04] lg:flex">
        <Link href="/admin" className="flex items-center gap-3 px-7 pt-7" aria-label="MoveWell developer dashboard">
          <Logo size={36} />
          <span className="leading-none">
            <span className={`${fraunces.className} block text-[21px] font-medium tracking-tight`}>
              MoveWell
            </span>
            <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.3em] text-ink/50 dark:text-white/45">
              Developer
            </span>
          </span>
        </Link>

        <nav className="mt-10 flex flex-col gap-1 px-4">
          <Link
            href="/admin"
            className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-colors ${
              pathname === "/admin"
                ? "bg-ink text-ivory dark:bg-mint-300 dark:text-abyss-950"
                : "text-ink/60 hover:bg-ink/5 hover:text-ink dark:text-white/55 dark:hover:bg-white/5 dark:hover:text-white"
            }`}
          >
            {ADMIN_ICON}
            Clinics
          </Link>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink dark:text-white/55 dark:hover:bg-white/5 dark:hover:text-white"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3a15 15 0 010 18 15 15 0 010-18z" />
            </svg>
            Website
          </a>
        </nav>

        <div className="mt-auto flex items-center gap-3 px-4 pb-6">
          <div className="glass min-w-0 flex-1 rounded-2xl p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-ink/45 dark:text-white/40">
              Signed in as developer
            </p>
            <p className="mt-1 truncate text-sm font-semibold">{admin.email}</p>
            <button
              onClick={adminLogout}
              className="glass-pill mt-3 w-full rounded-full bg-white/40 py-2 text-xs font-semibold text-ink/70 transition-colors hover:bg-white/70 hover:text-ink dark:bg-white/[0.06] dark:text-white/60 dark:hover:bg-white/[0.12] dark:hover:text-white"
            >
              Sign out
            </button>
          </div>
          <ThemeToggle />
        </div>
      </aside>

      {/* Content column */}
      <div className="min-w-0 flex-1 lg:flex lg:flex-col">
        {/* Mobile top bar */}
        <div className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-white/60 bg-ivory/60 px-4 py-2.5 backdrop-blur-2xl dark:border-white/10 dark:bg-abyss-950/70 lg:hidden">
          <Link href="/admin" className="flex shrink-0 items-center" aria-label="MoveWell developer dashboard">
            <Logo size={30} />
          </Link>
          <div className="flex items-center gap-1">
            <span className="rounded-full bg-ink px-3 py-1.5 text-[13px] font-medium text-ivory dark:bg-mint-300 dark:text-abyss-950">
              Developer
            </span>
            <ThemeToggle className="h-8 w-8" />
            <button
              onClick={adminLogout}
              className="rounded-full p-1.5 text-ink/50 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-white/50 dark:hover:bg-red-950/50 dark:hover:text-red-300"
              aria-label="Sign out"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
              </svg>
            </button>
          </div>
        </div>

        {/* Desktop navbar */}
        <div className="glass-bar sticky top-0 z-30 hidden items-center justify-between gap-4 px-8 py-3 lg:flex">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.26em] text-ink/45 dark:text-white/40">
              MoveWell Studio
            </p>
            <h2 className={`${fraunces.className} mt-0.5 text-[21px] font-light leading-none tracking-tight`}>
              Developer
            </h2>
          </div>
          <ThemeToggle />
        </div>

        {/* Main */}
        <main className="relative z-10 min-w-0 flex-1 px-5 py-8 sm:px-8 lg:py-10">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AdminShellInner>{children}</AdminShellInner>
    </ToastProvider>
  );
}
