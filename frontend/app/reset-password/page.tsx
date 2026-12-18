"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import AuthShell, { AuthError, AuthSuccess, authPrimaryBtnCls } from "@/components/AuthShell";
import PasswordField from "@/components/PasswordField";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match — check and try again.");
      return;
    }
    setBusy(true);
    try {
      await api.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong — please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="mt-8">
        <AuthSuccess>
          <p className="mx-auto mt-5 max-w-sm text-sm leading-relaxed text-ink/60 dark:text-white/55">
            Your password has been updated. For safety, every other signed-in
            session for your account has been signed out.
          </p>
          <div className="mt-8">
            <Link
              href="/login"
              className="inline-block rounded-full bg-ink px-7 py-3 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
            >
              Sign in with the new password
            </Link>
          </div>
        </AuthSuccess>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="mt-8 space-y-5">
        <AuthError message="This reset link is incomplete. Open the full link from your email, or request a new one." />
        <Link href="/forgot-password" className={`${authPrimaryBtnCls} block text-center`}>
          Request a new reset link
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      <PasswordField
        id="password"
        label="New password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        placeholder="At least 8 characters"
      />
      <PasswordField
        id="confirm-password"
        label="Confirm new password"
        value={confirm}
        onChange={setConfirm}
        autoComplete="new-password"
      />
      {error && <AuthError message={error} />}
      <button type="submit" disabled={busy} className={authPrimaryBtnCls}>
        {busy ? "Updating…" : "Set new password"}
      </button>
      <p className="text-center text-[13px] text-ink/55 dark:text-white/50">
        Link expired?{" "}
        <Link
          href="/forgot-password"
          className="font-semibold text-ink underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink dark:text-white/80 dark:decoration-white/30 dark:hover:decoration-white"
        >
          Request a new one
        </Link>
      </p>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      eyebrow="Clinic Login"
      title="Set a new password"
      subtitle="Choose a new password for your clinic account. This link works once."
    >
      <Suspense
        fallback={
          <p className="mt-8 text-center text-sm text-ink/50 dark:text-white/45">Loading…</p>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
