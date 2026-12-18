"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import AuthShell, { AuthError, AuthSuccess, authPrimaryBtnCls } from "@/components/AuthShell";
import { fieldInputCls, fieldLabelCls } from "@/components/PasswordField";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("That email doesn't look right — check it and try again.");
      return;
    }
    setBusy(true);
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong — please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Clinic Login"
      title={sent ? "Check your inbox" : "Forgot your password?"}
      subtitle={
        sent
          ? undefined
          : "Enter your clinic login email and we will send you a link to set a new password."
      }
    >
      {sent ? (
        <div className="mt-8">
          <AuthSuccess>
            <p className="mx-auto mt-5 max-w-sm text-sm leading-relaxed text-ink/60 dark:text-white/55">
              If that email is registered with MoveWell, a password reset link is on
              its way to <strong className="font-semibold text-ink dark:text-white">{email.trim()}</strong>.
              It works once and expires in 1 hour.
            </p>
            <p className="mx-auto mt-3 max-w-sm text-[13px] leading-relaxed text-ink/45 dark:text-white/40">
              Nothing arrived? Check the spam folder, or make sure you typed the
              email your clinic registered with.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link
                href="/login"
                className="rounded-full bg-ink px-7 py-3 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
              >
                Back to Clinic Login
              </Link>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="rounded-full border border-ink/15 bg-white/50 px-7 py-3 text-[15px] font-semibold text-ink/70 transition-all duration-300 hover:-translate-y-0.5 hover:text-ink dark:border-white/15 dark:bg-white/[0.05] dark:text-white/70 dark:hover:text-white"
              >
                Try another email
              </button>
            </div>
          </AuthSuccess>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="email" className={fieldLabelCls}>
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="doctor@yourclinic.in"
              className={fieldInputCls}
            />
            <p className="mt-1.5 text-[12px] text-ink/45 dark:text-white/40">
              The email your clinic registered with.
            </p>
          </div>
          {error && <AuthError message={error} />}
          <button type="submit" disabled={busy} className={authPrimaryBtnCls}>
            {busy ? "Sending…" : "Send reset link"}
          </button>
          <p className="text-center text-[13px] text-ink/55 dark:text-white/50">
            Remembered it?{" "}
            <Link
              href="/login"
              className="font-semibold text-ink underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink dark:text-white/80 dark:decoration-white/30 dark:hover:decoration-white"
            >
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
