"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminShell from "@/components/AdminShell";
import { useToast } from "@/components/Toast";
import { api, formatDate, type AdminClinic, type ClinicOverview, type Patient, type Appointment, type Payment } from "@/lib/api";
import { fraunces } from "@/lib/fonts";
import { useRequireAdmin } from "@/lib/auth";

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending: "bg-[#f3e8c8]/80 text-[#8a6d1f] dark:bg-amber-400/15 dark:text-amber-200",
    active: "bg-[#dcebe8]/80 text-[#2f5d55] dark:bg-mint-500/15 dark:text-mint-200",
    past_due: "bg-red-100/80 text-red-800 dark:bg-red-500/15 dark:text-red-200",
    cancelled: "bg-ink/[0.07] text-ink/50 dark:bg-white/[0.08] dark:text-white/50",
  };
  const label: Record<string, string> = {
    pending: "Pending",
    active: "Active",
    past_due: "Past due",
    cancelled: "Cancelled",
  };
  return (
    <span className={`glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] ${map[status] ?? map.cancelled}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label[status] ?? status}
    </span>
  );
}

function PlanPill({ plan }: { plan: string }) {
  return (
    <span className="glass-pill inline-flex rounded-full bg-white/50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-ink/60 dark:bg-white/[0.06] dark:text-white/60">
      {plan === "basic" ? "Basic · ₹399/mo" : "Trial · free"}
    </span>
  );
}

/** The seeded demo clinic — never a real customer, never publicly bookable. */
function DemoPill() {
  return (
    <span className="glass-pill inline-flex items-center gap-1.5 rounded-full bg-[#e8def5]/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#5b4a8a] dark:bg-purple-400/15 dark:text-purple-200">
      Demo
    </span>
  );
}

/** Owner email verification state (non-blocking — shown before approval). */
function EmailVerifiedPill({ verified }: { verified: boolean }) {
  return verified ? (
    <span className="glass-pill inline-flex items-center gap-1 rounded-full bg-[#dcebe8]/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#2f5d55] dark:bg-mint-500/15 dark:text-mint-200">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 6L9 17l-5-5" />
      </svg>
      Email verified
    </span>
  ) : (
    <span className="glass-pill inline-flex rounded-full bg-[#f3e8c8]/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#8a6d1f] dark:bg-amber-400/15 dark:text-amber-200">
      Email unverified
    </span>
  );
}

function TrialCountdown({ clinic }: { clinic: AdminClinic }) {
  if (clinic.planStatus !== "active" || clinic.plan !== "trial") return null;
  const ends = clinic.trialEndsAt ? new Date(clinic.trialEndsAt) : null;
  if (!ends || Number.isNaN(ends.getTime())) return null;
  const days = Math.ceil((ends.getTime() - Date.now()) / 86400000);
  if (days <= 0) return <span className="text-[13px] font-semibold text-red-700 dark:text-red-300">Trial ended</span>;
  return (
    <span className={`text-[13px] font-semibold ${days <= 3 ? "text-amber-700 dark:text-amber-300" : "text-ink/60 dark:text-white/55"}`}>
      {days} day{days === 1 ? "" : "s"} of trial left
    </span>
  );
}

function StatCard({ value, label, hint }: { value: string; label: string; hint: string }) {
  return (
    <div className="glass rounded-3xl p-5">
      <p className={`${fraunces.className} text-[1.9rem] font-light leading-none tracking-tight`}>{value}</p>
      <p className="mt-2 text-sm font-semibold">{label}</p>
      <p className="mt-0.5 text-xs text-ink/50 dark:text-white/45">{hint}</p>
    </div>
  );
}

type Tab = "overview" | "patients" | "appointments" | "payments";

function ClinicDetail({ clinic, onChanged }: { clinic: AdminClinic; onChanged: () => void }) {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<ClinicOverview | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"approve" | "cancel" | null>(null);
  const [amount, setAmount] = useState("399");
  const [method, setMethod] = useState<"upi" | "bank">("upi");
  const [reference, setReference] = useState("");
  const [payBusy, setPayBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [o, p, a, pay] = await Promise.all([
        api.getAdminOverview(clinic.id),
        api.getAdminPatients(clinic.id),
        api.getAdminAppointments(clinic.id),
        api.getAdminPayments(clinic.id),
      ]);
      setOverview(o.overview);
      setPatients(p.patients);
      setAppointments(a.appointments);
      setPayments(pay.payments);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load this clinic.");
    } finally {
      setLoading(false);
    }
  }, [clinic.id]);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async () => {
    setBusy("approve");
    try {
      await api.approveClinic(clinic.id);
      toast(`${clinic.name} approved — 7-day trial started.`, "success");
      onChanged();
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Approval failed.", "error");
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    if (!window.confirm(`Cancel ${clinic.name}? The clinic will no longer be able to sign in.`)) return;
    setBusy("cancel");
    try {
      await api.cancelClinic(clinic.id);
      toast(`${clinic.name} cancelled.`, "success");
      onChanged();
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Cancel failed.", "error");
    } finally {
      setBusy(null);
    }
  };

  const recordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(amount, 10);
    if (!Number.isFinite(n) || n <= 0) {
      toast("Enter a valid amount in ₹.", "error");
      return;
    }
    setPayBusy(true);
    try {
      await api.recordPayment(clinic.id, { amount: n, method, reference: reference.trim() || undefined });
      toast(`₹${n} recorded — ${clinic.name} is now on Basic for 30 days.`, "success");
      setReference("");
      onChanged();
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not record the payment.", "error");
    } finally {
      setPayBusy(false);
    }
  };

  const tabs: { value: Tab; label: string }[] = [
    { value: "overview", label: "Overview" },
    { value: "patients", label: `Patients (${patients.length})` },
    { value: "appointments", label: `Appointments (${appointments.length})` },
    { value: "payments", label: `Payments (${payments.length})` },
  ];

  return (
    <div className="glass-deep rounded-[1.75rem] p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={`${fraunces.className} text-[1.7rem] font-light leading-tight tracking-tight`}>
              {clinic.name}
            </h2>
            <StatusPill status={clinic.planStatus} />
            <PlanPill plan={clinic.plan} />
            {clinic.isDemo && <DemoPill />}
            <EmailVerifiedPill verified={clinic.ownerEmailVerified} />
          </div>
          <p className="mt-1.5 text-sm text-ink/55 dark:text-white/50">
            {clinic.doctorName} · {clinic.email} · {clinic.phone} · {clinic.city}
          </p>
          <p className="mt-1 text-[12px] text-ink/40 dark:text-white/35">
            Clinic ID <span className="font-mono">{clinic.id}</span>
            {clinic.slug ? <> · slug <span className="font-mono">{clinic.slug}</span></> : null}
            {clinic.registrationNo ? <> · Reg. {clinic.registrationNo}</> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {clinic.planStatus === "pending" && (
            <button
              type="button"
              onClick={approve}
              disabled={busy !== null}
              className="rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
            >
              {busy === "approve" ? "Approving…" : "Approve & start trial"}
            </button>
          )}
          {clinic.planStatus !== "cancelled" && (
            <button
              type="button"
              onClick={cancel}
              disabled={busy !== null}
              className="rounded-full border border-red-900/20 bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-800 transition-all duration-300 hover:-translate-y-0.5 disabled:opacity-60 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200"
            >
              {busy === "cancel" ? "Cancelling…" : "Cancel"}
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-ink/10 pb-3 dark:border-white/10">
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
              tab === t.value
                ? "bg-ink text-ivory dark:bg-mint-300 dark:text-abyss-950"
                : "text-ink/60 hover:bg-ink/5 hover:text-ink dark:text-white/55 dark:hover:bg-white/5 dark:hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-10 text-center text-sm text-ink/50 dark:text-white/45">Loading clinic data…</div>
      ) : error ? (
        <div className="mt-4 rounded-xl border border-red-900/15 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200" role="alert">
          {error}
        </div>
      ) : tab === "overview" && overview ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-ink/10 bg-white/50 p-5 dark:border-white/10 dark:bg-white/[0.04]">
            <p className={`${fraunces.className} text-[1.7rem] font-light leading-none`}>{overview.patientCount}</p>
            <p className="mt-1.5 text-[13px] font-semibold">Patients</p>
            <p className="text-xs text-ink/50 dark:text-white/45">Total in this clinic</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-white/50 p-5 dark:border-white/10 dark:bg-white/[0.04]">
            <p className={`${fraunces.className} text-[1.7rem] font-light leading-none`}>{overview.appointmentCount}</p>
            <p className="mt-1.5 text-[13px] font-semibold">Appointments</p>
            <p className="text-xs text-ink/50 dark:text-white/45">All time</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-white/50 p-5 dark:border-white/10 dark:bg-white/[0.04]">
            <p className={`${fraunces.className} text-[1.7rem] font-light leading-none`}>₹{overview.monthRevenue.total.toLocaleString("en-IN")}</p>
            <p className="mt-1.5 text-[13px] font-semibold">Revenue this month</p>
            <p className="text-xs text-ink/50 dark:text-white/45">{overview.monthRevenue.count} appointments</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-white/50 p-5 dark:border-white/10 dark:bg-white/[0.04]">
            <p className={`${fraunces.className} text-[1.7rem] font-light leading-none`}>
              {overview.trialDaysLeft === null ? "—" : `${overview.trialDaysLeft}d`}
            </p>
            <p className="mt-1.5 text-[13px] font-semibold">Trial days left</p>
            <p className="text-xs text-ink/50 dark:text-white/45">
              {overview.clinic.plan === "basic" ? "On Basic ₹399/mo" : overview.clinic.planStatus === "pending" ? "Starts on approval" : "Trial running"}
            </p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-white/50 p-5 sm:col-span-2 lg:col-span-4 dark:border-white/10 dark:bg-white/[0.04]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-ink/45 dark:text-white/40">Details</p>
            <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-4"><dt className="text-ink/50 dark:text-white/45">Signed up</dt><dd className="font-medium">{formatDate(clinic.createdAt)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink/50 dark:text-white/45">Trial ends</dt><dd className="font-medium">{clinic.trialEndsAt ? formatDate(clinic.trialEndsAt) : "— (starts on approval)"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink/50 dark:text-white/45">Subscription ends</dt><dd className="font-medium">{clinic.subscriptionEndsAt ? formatDate(clinic.subscriptionEndsAt) : "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-ink/50 dark:text-white/45">Sheet row</dt><dd className="font-medium">{clinic.sheetStatus === "synced" ? `Synced (row ${clinic.sheetRowId})` : "Not synced yet"}</dd></div>
              {clinic.address && <div className="flex justify-between gap-4"><dt className="text-ink/50 dark:text-white/45">Address</dt><dd className="font-medium">{clinic.address}</dd></div>}
              {clinic.state && <div className="flex justify-between gap-4"><dt className="text-ink/50 dark:text-white/45">State</dt><dd className="font-medium">{clinic.state}</dd></div>}
            </dl>
          </div>
        </div>
      ) : tab === "patients" ? (
        patients.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink/50 dark:text-white/45">No patients yet — the clinic hasn&apos;t added any.</p>
        ) : (
          <ul className="mt-4 divide-y divide-ink/[0.07] dark:divide-white/[0.07]">
            {patients.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="text-[15px] font-semibold">{p.name}</p>
                  <p className="text-[12.5px] text-ink/50 dark:text-white/45">{p.phone} · {p.treatment}</p>
                </div>
                <div className="flex items-center gap-3 text-right">
                  <span className="text-[12.5px] text-ink/50 dark:text-white/45">Next visit {formatDate(p.nextVisit)}</span>
                  <span className="glass-pill rounded-full bg-white/50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-ink/60 dark:bg-white/[0.06] dark:text-white/60">{p.status}</span>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : tab === "appointments" ? (
        appointments.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink/50 dark:text-white/45">No appointments yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-ink/[0.07] dark:divide-white/[0.07]">
            {appointments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="text-[15px] font-semibold">{a.patientName}</p>
                  <p className="text-[12.5px] text-ink/50 dark:text-white/45">{a.date} · {a.time} · {a.treatment}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[14px] font-semibold">₹{a.fee}</span>
                  <span className="glass-pill rounded-full bg-white/50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-ink/60 dark:bg-white/[0.06] dark:text-white/60">{a.status}</span>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="mt-6">
          <form onSubmit={recordPayment} className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink/10 bg-white/50 p-5 dark:border-white/10 dark:bg-white/[0.04]">
            <div className="w-32">
              <label htmlFor="pay-amount" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50 dark:text-white/45">Amount (₹)</label>
              <input
                id="pay-amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                inputMode="numeric"
                className="w-full rounded-xl border border-ink/10 bg-white/70 px-3 py-2.5 text-[15px] outline-none focus:border-mint-500 focus:ring-2 focus:ring-mint-500/25 dark:border-white/10 dark:bg-white/[0.06] dark:text-[#edf7f5]"
              />
            </div>
            <div>
              <label htmlFor="pay-method" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50 dark:text-white/45">Method</label>
              <select
                id="pay-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as "upi" | "bank")}
                className="rounded-xl border border-ink/10 bg-white/70 px-3 py-2.5 text-[15px] outline-none dark:border-white/10 dark:bg-white/[0.06] dark:text-[#edf7f5] dark:[color-scheme:dark]"
              >
                <option value="upi">UPI</option>
                <option value="bank">Bank transfer</option>
              </select>
            </div>
            <div className="min-w-44 flex-1">
              <label htmlFor="pay-ref" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50 dark:text-white/45">Reference (UPI txn id)</label>
              <input
                id="pay-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-xl border border-ink/10 bg-white/70 px-3 py-2.5 text-[15px] outline-none placeholder:text-ink/30 focus:border-mint-500 focus:ring-2 focus:ring-mint-500/25 dark:border-white/10 dark:bg-white/[0.06] dark:text-[#edf7f5] dark:placeholder:text-white/25"
              />
            </div>
            <button
              type="submit"
              disabled={payBusy}
              className="rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
            >
              {payBusy ? "Recording…" : "Record payment"}
            </button>
          </form>
          <p className="mt-2 text-[12px] text-ink/45 dark:text-white/40">
            Recording a payment activates Basic (₹399/mo) for 30 days — or extends it if already active.
          </p>
          {payments.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink/50 dark:text-white/45">No payments recorded yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-ink/[0.07] dark:divide-white/[0.07]">
              {payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="text-[15px] font-semibold">₹{p.amount} · {p.method.toUpperCase()}</p>
                    <p className="text-[12.5px] text-ink/50 dark:text-white/45">
                      Paid {formatDate(p.paidAt)} · recorded by {p.recordedBy}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  const { admin, loading } = useRequireAdmin();
  const router = useRouter();
  const toast = useToast();
  const [clinics, setClinics] = useState<AdminClinic[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadingList(true);
    setError("");
    try {
      const r = await api.listAdminClinics();
      setClinics(r.clinics);
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 401) {
        // Developer session expired mid-page — back to the login form.
        router.replace("/admin/login");
        return;
      }
      setError(err instanceof Error ? err.message : "Couldn't load clinics.");
    } finally {
      setLoadingList(false);
    }
  }, [router]);

  useEffect(() => {
    if (!loading && admin) load();
  }, [loading, admin, load]);

  const pending = clinics.filter((c) => c.planStatus === "pending");
  const active = clinics.filter((c) => c.planStatus === "active");
  const totalPatients = clinics.reduce((s, c) => s + c.patientCount, 0);
  const selected = clinics.find((c) => c.id === selectedId) ?? null;

  const approve = async (c: AdminClinic) => {
    setApprovingId(c.id);
    try {
      await api.approveClinic(c.id);
      toast(`${c.name} approved — 7-day trial started.`, "success");
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Approval failed.", "error");
    } finally {
      setApprovingId(null);
    }
  };

  const sync = async () => {
    setSyncBusy(true);
    try {
      const r = await api.registrySync();
      if (!r.sheetsConfigured) {
        toast("Sheet not connected yet — set APPS_SCRIPT_URL in the backend .env first.", "error");
      } else {
        toast(`Synced from sheet: ${r.updated} updated, ${r.pushed} pushed, ${r.sheetRows} rows.`, "success");
      }
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Sync failed.", "error");
    } finally {
      setSyncBusy(false);
    }
  };

  if (loading || !admin) {
    return (
      <AdminShell>
        <div className="flex min-h-[50vh] items-center justify-center">
          <p className="text-sm text-ink/50 dark:text-white/45">Opening developer dashboard…</p>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-ink/45 dark:text-white/40">
              MoveWell · Developer
            </p>
            <h1 className={`${fraunces.className} mt-2 text-[2.2rem] font-light leading-tight tracking-tight`}>
              Clinics
            </h1>
            <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-ink/55 dark:text-white/50">
              Every physiotherapy clinic on MoveWell — approve registrations, check their data,
              record payments. Your sheet stays the registry of record.
            </p>
          </div>
          <button
            type="button"
            onClick={sync}
            disabled={syncBusy}
            className="rounded-full border border-ink/15 bg-white/60 px-6 py-3 text-sm font-semibold text-ink/75 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:text-ink disabled:opacity-60 dark:border-white/15 dark:bg-white/[0.06] dark:text-white/75 dark:hover:text-white"
          >
            {syncBusy ? "Syncing…" : "↻ Sync from sheet"}
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard value={String(clinics.length)} label="Clinics" hint="Registered on MoveWell" />
          <StatCard value={String(pending.length)} label="Waiting for approval" hint="Approve to start their trial" />
          <StatCard value={String(active.length)} label="Active clinics" hint="On trial or Basic" />
          <StatCard value={String(totalPatients)} label="Patients" hint="Across all clinics" />
        </div>

        {error && (
          <div className="rounded-xl border border-red-900/15 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200" role="alert">
            {error}
          </div>
        )}

        {loadingList ? (
          <div className="grid gap-4">
            {[0, 1].map((i) => (
              <div key={i} className="glass h-28 animate-pulse rounded-[1.75rem]" />
            ))}
          </div>
        ) : clinics.length === 0 ? (
          <div className="glass-deep rounded-[1.75rem] p-10 text-center">
            <p className={`${fraunces.className} text-[1.7rem] font-light tracking-tight`}>No clinics yet</p>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink/55 dark:text-white/50">
              When a clinic registers, it shows up here waiting for your approval. Share the
              signup link and they&apos;ll appear.
            </p>
          </div>
        ) : (
          <>
            {/* Waiting for approval */}
            {pending.length > 0 && (
              <section aria-label="Waiting for approval">
                <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/45 dark:text-white/40">
                  Waiting for approval · {pending.length}
                </h2>
                <div className="grid gap-4">
                  {pending.map((c) => (
                    <article key={c.id} className="glass-deep rounded-[1.75rem] p-6 sm:p-7">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className={`${fraunces.className} text-[1.45rem] font-light tracking-tight`}>{c.name}</h3>
                            <StatusPill status={c.planStatus} />
                            <PlanPill plan={c.plan} />
                            {c.isDemo && <DemoPill />}
                            <EmailVerifiedPill verified={c.ownerEmailVerified} />
                          </div>
                          <p className="mt-1.5 text-sm text-ink/55 dark:text-white/50">
                            {c.doctorName} · {c.email} · {c.phone} · {c.city}
                          </p>
                          <p className="mt-1 text-[12px] text-ink/40 dark:text-white/35">
                            Signed up {formatDate(c.createdAt)} · Sheet: {c.sheetStatus === "synced" ? "synced" : "not synced yet"}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedId(selectedId === c.id ? null : c.id)}
                            className="rounded-full border border-ink/15 bg-white/50 px-5 py-2.5 text-sm font-semibold text-ink/70 transition-all duration-300 hover:-translate-y-0.5 hover:text-ink dark:border-white/15 dark:bg-white/[0.05] dark:text-white/70 dark:hover:text-white"
                          >
                            {selectedId === c.id ? "Hide details" : "View details"}
                          </button>
                          <button
                            type="button"
                            onClick={() => approve(c)}
                            disabled={approvingId !== null}
                            className="rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
                          >
                            {approvingId === c.id ? "Approving…" : "Approve & start trial"}
                          </button>
                        </div>
                      </div>
                      {selectedId === c.id && (
                        <div className="mt-6">
                          <ClinicDetail clinic={c} onChanged={load} />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}

            {pending.length === 0 && (
              <div className="glass rounded-[1.75rem] p-6 text-center">
                <p className="text-sm font-semibold">No clinics waiting for approval</p>
                <p className="mt-1 text-[13px] text-ink/50 dark:text-white/45">
                  New registrations will appear here the moment they sign up.
                </p>
              </div>
            )}

            {/* All clinics */}
            <section aria-label="All clinics">
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-ink/45 dark:text-white/40">
                All clinics · {clinics.length}
              </h2>
              <div className="grid gap-3">
                {clinics.map((c) => {
                  const isOpen = selectedId === c.id;
                  return (
                    <article key={c.id} className="glass rounded-[1.5rem] p-5">
                      <button
                        type="button"
                        onClick={() => setSelectedId(isOpen ? null : c.id)}
                        className="flex w-full flex-wrap items-center justify-between gap-3 text-left"
                        aria-expanded={isOpen}
                      >
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className={`${fraunces.className} text-[1.2rem] font-light tracking-tight`}>{c.name}</span>
                            <StatusPill status={c.planStatus} />
                            {c.isDemo && <DemoPill />}
                            <EmailVerifiedPill verified={c.ownerEmailVerified} />
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] text-ink/50 dark:text-white/45">
                            {c.doctorName} · {c.city} · {c.email}
                          </span>
                        </span>
                        <span className="flex items-center gap-4">
                          <span className="hidden text-right sm:block">
                            <span className="block text-sm font-semibold">{c.patientCount} patients</span>
                            <TrialCountdown clinic={c} />
                          </span>
                          <span className="text-[13px] font-semibold text-ink/50 dark:text-white/45">
                            {isOpen ? "Hide ▲" : "View ▼"}
                          </span>
                        </span>
                      </button>
                      {isOpen && (
                        <div className="mt-5">
                          <ClinicDetail clinic={c} onChanged={load} />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    </AdminShell>
  );
}
