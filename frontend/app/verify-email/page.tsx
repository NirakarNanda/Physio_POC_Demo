"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import AuthShell, { AuthError, AuthSuccess } from "@/components/AuthShell";

type State = "working" | "done" | "failed";

function VerifyEmailStatus() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [state, setState] = useState<State>("working");
  const [error, setError] = useState("");
  const ran = useRef(false);

  useEffect(() => {
    // The token is single-use — guard against React strict-mode double
    // effects burning it on the first pass and erroring on the second.
    if (ran.current) return;
    ran.current = true;
    if (!token) {
      setState("failed");
      setError("This verification link is incomplete. Open the full link from your email.");
      return;
    }
    api
      .verifyEmail(token)
      .then(() => setState("done"))
      .catch((err) => {
        setState("failed");
        setError(
          err instanceof Error
            ? err.message
            : "This verification link is invalid or has expired.",
        );
      });
  }, [token]);

  if (state === "working") {
    return (
      <p className="mt-8 text-center text-sm text-ink/55 dark:text-white/50" role="status">
        Confirming your email…
      </p>
    );
  }

  if (state === "done") {
    return (
      <div className="mt-8">
        <AuthSuccess>
          <p className="mx-auto mt-5 max-w-sm text-sm leading-relaxed text-ink/60 dark:text-white/55">
            Your email address is confirmed. If your clinic is still awaiting
            approval, we will email you the moment it is live — your 7-day free
            trial starts then.
          </p>
          <div className="mt-8">
            <Link
              href="/login"
              className="inline-block rounded-full bg-ink px-7 py-3 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
            >
              Go to Clinic Login
            </Link>
          </div>
        </AuthSuccess>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-5">
      <AuthError message={error} />
      <p className="text-center text-[13px] leading-relaxed text-ink/55 dark:text-white/50">
        Verification links work once and expire in 24 hours. Your clinic
        registration is not affected — approval does not depend on this step.
      </p>
      <div className="text-center">
        <Link
          href="/login"
          className="inline-block rounded-full bg-ink px-7 py-3 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
        >
          Go to Clinic Login
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthShell eyebrow="Email verification" title="Confirming your email">
      <Suspense
        fallback={
          <p className="mt-8 text-center text-sm text-ink/50 dark:text-white/45">Loading…</p>
        }
      >
        <VerifyEmailStatus />
      </Suspense>
    </AuthShell>
  );
}
