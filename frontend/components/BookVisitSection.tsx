"use client";

// Public "Book a visit" — no login. A visitor picks a clinic (preselected
// via ?clinic=<slug>), a treatment and a slot; the booking lands as a
// `scheduled` appointment for that clinic and the clinic gets an email.
// The booking never fails because email is down — the response reports
// whether the email went out.

import { useEffect, useMemo, useState } from "react";
import { fraunces } from "@/lib/fonts";
import { api, type Appointment, type TreatmentFee } from "@/lib/api";

const TIME_SLOTS = ["09:00", "10:00", "11:00", "12:00", "15:00", "16:00", "17:00", "18:00"];

interface PublicClinic {
  id: string;
  slug: string;
  name: string;
  city: string;
  treatments: TreatmentFee[];
  defaultFee: number;
}

function localDateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

const inputCls =
  "w-full rounded-xl border border-[#23403d]/15 bg-white/70 px-3.5 py-2.5 text-sm text-[#23403d] outline-none transition-all placeholder:text-[#23403d]/35 focus:border-[#23403d]/40 focus:ring-4 focus:ring-[#23403d]/5 dark:border-white/10 dark:bg-white/[0.06] dark:text-[#edf7f5] dark:placeholder:text-white/30 dark:focus:border-white/40 dark:focus:ring-white/5";
const labelCls =
  "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#23403d]/50 dark:text-white/45";

export default function BookVisitSection() {
  const [clinics, setClinics] = useState<PublicClinic[]>([]);
  const [loading, setLoading] = useState(true);
  const [clinicRef, setClinicRef] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [date, setDate] = useState(() => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    return localDateKey(t);
  });
  const [time, setTime] = useState("10:00");
  const [treatment, setTreatment] = useState("");
  const [problem, setProblem] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [booked, setBooked] = useState<Appointment | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  useEffect(() => {
    // ?clinic=<slug> (or id) preselects the clinic — linkable per clinic.
    const preselect = new URLSearchParams(window.location.search).get("clinic") ?? "";
    api
      .listPublicClinics()
      .then((r) => {
        setClinics(r.clinics);
        const match =
          r.clinics.find((c) => c.slug === preselect || c.id === preselect) ??
          r.clinics[0];
        if (match) {
          setClinicRef(match.slug);
          setTreatment(match.treatments[0]?.name ?? "General Checkup");
        }
      })
      .catch(() => setClinics([]))
      .finally(() => setLoading(false));
  }, []);

  const clinic = useMemo(
    () => clinics.find((c) => c.slug === clinicRef || c.id === clinicRef),
    [clinics, clinicRef],
  );
  const fee = useMemo(() => {
    if (!clinic) return 0;
    return clinic.treatments.find((t) => t.name === treatment)?.fee ?? clinic.defaultFee;
  }, [clinic, treatment]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinic) return;
    setSubmitting(true);
    setError("");
    try {
      const r = await api.bookVisit({
        clinicId: clinic.id,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        date,
        time,
        treatment,
        problem: problem.trim() || undefined,
      });
      setBooked(r.appointment);
      setEmailSent(r.emailSent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed — please try again");
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setBooked(null);
    setName("");
    setPhone("");
    setEmail("");
    setProblem("");
  };

  return (
    <section id="book" className="border-t border-[#23403d]/10 py-20 sm:py-24 dark:border-white/10">
      <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#23403d]/50 dark:text-white/45">
        Book a visit
      </p>
      <h2 className={`${fraunces.className} mt-4 max-w-xl text-[clamp(2rem,4.5vw,3.25rem)] font-light leading-[1.1] tracking-[-0.015em]`}>
        Come in, <span className="italic">we&apos;ll take it from here.</span>
      </h2>
      <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[#23403d]/65 dark:text-white/60">
        Pick a clinic, a treatment and a time that suits you. The clinic
        confirms your visit — no account, no payment upfront.
      </p>

      {loading ? (
        <p className="mt-10 text-sm text-[#23403d]/50 dark:text-white/45">Loading clinics…</p>
      ) : clinics.length === 0 ? (
        <p className="mt-10 max-w-xl rounded-2xl border border-[#23403d]/10 bg-white/50 px-5 py-4 text-sm text-[#23403d]/65 dark:border-white/10 dark:bg-white/[0.04] dark:text-white/55">
          Online booking isn&apos;t available right now — please call the clinic
          directly to book a visit.
        </p>
      ) : booked && clinic ? (
        <div className="mt-10 max-w-2xl rounded-[1.5rem] border border-[#23403d]/10 bg-white/60 p-7 shadow-soft sm:p-8 dark:border-white/10 dark:bg-white/[0.05]">
          <p className={`${fraunces.className} text-[1.6rem] font-light tracking-tight`}>
            You&apos;re booked in, {booked.patientName.split(" ")[0]}.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-[#23403d]/65 dark:text-white/60">
            {clinic.name} · {booked.date} at {booked.time} · {booked.treatment} · ₹
            {Number(booked.fee).toLocaleString("en-IN")}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[#23403d]/65 dark:text-white/60">
            {emailSent
              ? "The clinic has been emailed your booking and will confirm shortly."
              : "The clinic will confirm your visit — please keep your phone handy."}
          </p>
          <button
            onClick={reset}
            className="mt-6 rounded-full border border-[#23403d]/15 px-5 py-2.5 text-sm font-semibold text-[#23403d]/70 transition-colors hover:border-[#23403d]/40 hover:text-[#23403d] dark:border-white/15 dark:text-white/60 dark:hover:border-white/40 dark:hover:text-white"
          >
            Book another visit
          </button>
        </div>
      ) : (
        <form
          onSubmit={submit}
          className="mt-10 max-w-2xl rounded-[1.5rem] border border-[#23403d]/10 bg-white/60 p-7 shadow-soft sm:p-8 dark:border-white/10 dark:bg-white/[0.05]"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {clinics.length > 1 && (
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="bv-clinic">
                  Clinic
                </label>
                <select
                  id="bv-clinic"
                  value={clinicRef}
                  onChange={(e) => {
                    const next = clinics.find((c) => c.slug === e.target.value || c.id === e.target.value);
                    setClinicRef(e.target.value);
                    setTreatment(next?.treatments[0]?.name ?? "General Checkup");
                  }}
                  className={inputCls}
                >
                  {clinics.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name} — {c.city}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className={labelCls} htmlFor="bv-name">
                Your name *
              </label>
              <input
                id="bv-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Patel"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="bv-phone">
                Phone (WhatsApp) *
              </label>
              <input
                id="bv-phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="bv-email">
                Email (optional)
              </label>
              <input
                id="bv-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="bv-treatment">
                Treatment
              </label>
              <select
                id="bv-treatment"
                value={treatment}
                onChange={(e) => setTreatment(e.target.value)}
                className={inputCls}
              >
                {(clinic?.treatments ?? []).map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name} — ₹{t.fee}
                  </option>
                ))}
                <option value="General Checkup">General Checkup — ₹{clinic?.defaultFee ?? 0}</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="bv-date">
                Date *
              </label>
              <input
                id="bv-date"
                required
                type="date"
                min={localDateKey(new Date())}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="bv-time">
                Time
              </label>
              <select
                id="bv-time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={inputCls}
              >
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls} htmlFor="bv-problem">
                What hurts? (optional)
              </label>
              <input
                id="bv-problem"
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                placeholder="e.g. Lower back pain since 2 weeks"
                className={inputCls}
              />
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-900/15 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200" role="alert">
              {error}
            </div>
          )}

          <div className="mt-6 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={submitting || !clinic}
              className="rounded-full bg-[#23403d] px-8 py-3.5 text-sm font-semibold text-[#fbf9f5] shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift disabled:translate-y-0 disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
            >
              {submitting ? "Booking…" : `Book visit · ₹${fee.toLocaleString("en-IN")}`}
            </button>
            <p className="text-xs text-[#23403d]/50 dark:text-white/45">
              No payment now — pay at the clinic after your session.
            </p>
          </div>
        </form>
      )}
    </section>
  );
}
