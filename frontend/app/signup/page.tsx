"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { fraunces } from "@/lib/fonts";
import { gsap, useGSAP } from "@/lib/gsap";
import Logo from "@/components/Logo";
import AmbientBackground from "@/components/AmbientBackground";
import ThemeToggle from "@/components/theme/ThemeToggle";
import PasswordField, { fieldInputCls, fieldLabelCls } from "@/components/PasswordField";

const STEPS = ["Your clinic", "Your account", "Approval"];

function StepDots({ step }: { step: number }) {
  return (
    <ol className="flex items-center justify-center gap-2" aria-label="Registration steps">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const active = n === step;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold transition-colors ${
                done
                  ? "bg-mint-500 text-white dark:bg-mint-300 dark:text-abyss-950"
                  : active
                    ? "bg-ink text-ivory dark:bg-mint-300 dark:text-abyss-950"
                    : "bg-ink/10 text-ink/45 dark:bg-white/10 dark:text-white/40"
              }`}
            >
              {done ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 6L9 17l-5-5" />
                </svg>
              ) : (
                n
              )}
            </span>
            <span
              className={`hidden text-[12px] font-semibold sm:block ${
                active ? "text-ink dark:text-white" : "text-ink/45 dark:text-white/40"
              }`}
            >
              {label}
            </span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-ink/15 dark:bg-white/15" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

export default function SignupPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(1);
  const [clinicName, setClinicName] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [city, setCity] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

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

  const nextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!clinicName.trim()) return setError("Tell us your clinic's name.");
    if (!doctorName.trim()) return setError("Tell us the owner doctor's name.");
    if (!city.trim()) return setError("Which city is your clinic in?");
    setStep(2);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("That email doesn't look right — check it and try again.");
      return;
    }
    const digits = phone.replace(/[^\d]/g, "");
    const ten = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
    if (!/^[6-9]\d{9}$/.test(ten)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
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
      await api.signup({
        clinicName: clinicName.trim(),
        doctorName: doctorName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        city: city.trim(),
        password,
      });
      setDone(true);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed — please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={rootRef} className="relative min-h-svh bg-ivory text-ink dark:bg-abyss-950 dark:text-[#edf7f5]">
      <AmbientBackground />
      {/* Soft glow orbs */}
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
              {!done ? (
                <>
                  <div className="text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-ink/45 dark:text-white/40">
                      Register your clinic
                    </p>
                    <h1 className={`${fraunces.className} mt-2 text-[2rem] font-light leading-tight tracking-tight`}>
                      Join MoveWell
                    </h1>
                    <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink/55 dark:text-white/50">
                      One account for your whole clinic — patients, appointments and revenue in
                      one calm place. 7 days free, then ₹399/month.
                    </p>
                  </div>

                  <div className="mt-7">
                    <StepDots step={step} />
                  </div>

                  {step === 1 ? (
                    <form onSubmit={nextStep} className="mt-8 space-y-5">
                      <div>
                        <label htmlFor="clinic-name" className={fieldLabelCls}>Clinic name</label>
                        <input
                          id="clinic-name"
                          value={clinicName}
                          onChange={(e) => setClinicName(e.target.value)}
                          placeholder="e.g. Shanti Physiotherapy Clinic"
                          className={fieldInputCls}
                          autoFocus
                        />
                        <p className="mt-1.5 text-[12px] text-ink/45 dark:text-white/40">
                          The name patients see on reports and receipts.
                        </p>
                      </div>
                      <div>
                        <label htmlFor="doctor-name" className={fieldLabelCls}>Owner doctor&apos;s name</label>
                        <input
                          id="doctor-name"
                          value={doctorName}
                          onChange={(e) => setDoctorName(e.target.value)}
                          placeholder="e.g. Dr. Ananya Sharma"
                          className={fieldInputCls}
                        />
                        <p className="mt-1.5 text-[12px] text-ink/45 dark:text-white/40">
                          The doctor who owns this clinic — this is the main account.
                        </p>
                      </div>
                      <div>
                        <label htmlFor="city" className={fieldLabelCls}>City</label>
                        <input
                          id="city"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g. Bhubaneswar"
                          className={fieldInputCls}
                        />
                        <p className="mt-1.5 text-[12px] text-ink/45 dark:text-white/40">
                          Where your clinic is based.
                        </p>
                      </div>
                      {error && (
                        <div className="rounded-xl border border-red-900/15 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200" role="alert">
                          {error}
                        </div>
                      )}
                      <button
                        type="submit"
                        className="w-full rounded-full bg-ink py-3.5 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
                      >
                        Continue
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={submit} className="mt-8 space-y-5">
                      <div>
                        <label htmlFor="email" className={fieldLabelCls}>Email address</label>
                        <input
                          id="email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="doctor@yourclinic.in"
                          autoComplete="email"
                          className={fieldInputCls}
                          autoFocus
                        />
                        <p className="mt-1.5 text-[12px] text-ink/45 dark:text-white/40">
                          Your login email — one account per clinic.
                        </p>
                      </div>
                      <div>
                        <label htmlFor="phone" className={fieldLabelCls}>Mobile number</label>
                        <input
                          id="phone"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="10-digit mobile, e.g. 98765 43210"
                          inputMode="tel"
                          autoComplete="tel"
                          className={fieldInputCls}
                        />
                        <p className="mt-1.5 text-[12px] text-ink/45 dark:text-white/40">
                          Also your clinic&apos;s WhatsApp number for patient reports.
                        </p>
                      </div>
                      <PasswordField
                        id="password"
                        label="Password"
                        value={password}
                        onChange={setPassword}
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                      />
                      <PasswordField
                        id="confirm-password"
                        label="Confirm password"
                        value={confirm}
                        onChange={setConfirm}
                        autoComplete="new-password"
                      />
                      {error && (
                        <div className="rounded-xl border border-red-900/15 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200" role="alert">
                          {error}
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-full bg-ink py-3.5 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:translate-y-0 disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
                      >
                        {busy ? "Registering…" : "Register clinic"}
                      </button>
                      <p className="text-center text-[12.5px] leading-relaxed text-ink/50 dark:text-white/45">
                        By registering you agree to the{" "}
                        <Link href="/terms" className="font-semibold text-ink/70 underline decoration-ink/30 underline-offset-4 transition-colors hover:text-ink dark:text-white/75 dark:decoration-white/30 dark:hover:text-white">
                          Terms
                        </Link>{" "}
                        and{" "}
                        <Link href="/privacy" className="font-semibold text-ink/70 underline decoration-ink/30 underline-offset-4 transition-colors hover:text-ink dark:text-white/75 dark:decoration-white/30 dark:hover:text-white">
                          Privacy Policy
                        </Link>
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setStep(1);
                        }}
                        className="w-full text-center text-[13px] font-semibold text-ink/55 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink dark:text-white/55 dark:hover:text-white"
                      >
                        ← Back to clinic details
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <div className="text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-mint-500/15 text-mint-700 dark:bg-mint-300/15 dark:text-mint-200">
                    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  </div>
                  <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.28em] text-ink/45 dark:text-white/40">
                    Registration received
                  </p>
                  <h1 className={`${fraunces.className} mt-2 text-[2rem] font-light leading-tight tracking-tight`}>
                    You&apos;re on the list
                  </h1>
                  <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-ink/55 dark:text-white/50">
                    We review every clinic — usually within a day. Your 7-day free trial starts
                    the moment you&apos;re approved, so nothing is lost while you wait.
                  </p>
                  <div className="glass-pill mx-auto mt-6 max-w-sm rounded-2xl bg-white/40 p-4 text-left dark:bg-white/[0.05]">
                    <p className="text-[13px] leading-relaxed text-ink/70 dark:text-white/60">
                      <strong className="font-semibold text-ink dark:text-white">{clinicName}</strong>
                      <br />
                      {email} · {city}
                    </p>
                  </div>
                  <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
                    <Link
                      href="/login"
                      className="rounded-full bg-ink px-7 py-3 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
                    >
                      Go to Clinic Login
                    </Link>
                    <Link
                      href="/"
                      className="rounded-full border border-ink/15 bg-white/50 px-7 py-3 text-[15px] font-semibold text-ink/70 transition-all duration-300 hover:-translate-y-0.5 hover:text-ink dark:border-white/15 dark:bg-white/[0.05] dark:text-white/70 dark:hover:text-white"
                    >
                      Back to home
                    </Link>
                  </div>
                </div>
              )}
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
