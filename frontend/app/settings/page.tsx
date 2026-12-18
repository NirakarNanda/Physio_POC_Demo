"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import PasswordField from "@/components/PasswordField";
import { useToast } from "@/components/Toast";
import { api, type Appointment, type Clinic, type ClinicUser, type Patient } from "@/lib/api";
import { downloadCSV, toCSV } from "@/lib/csv";
import { fraunces } from "@/lib/fonts";
import { useRequireAuth } from "@/lib/auth";
import { useTheme, type ThemeMode } from "@/components/theme/ThemeProvider";
import { visibleSections } from "@/lib/settings-sections";

const inputCls =
  "w-full rounded-xl border border-ink/10 bg-white/70 px-4 py-3 text-[15px] text-ink placeholder:text-ink/30 outline-none transition focus:border-mint-500 focus:ring-2 focus:ring-mint-500/25 dark:border-white/10 dark:bg-white/[0.06] dark:text-[#edf7f5] dark:placeholder:text-white/25";
const labelCls =
  "mb-1.5 block text-[12px] font-semibold uppercase tracking-[0.14em] text-ink/50 dark:text-white/45";

function Section({
  kicker,
  title,
  blurb,
  children,
}: {
  kicker: string;
  title: string;
  blurb?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-deep rounded-[1.75rem] p-8 sm:p-10">
      <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-ink/45 dark:text-white/40">
        {kicker}
      </p>
      <h2 className={`${fraunces.className} mt-2 text-[1.9rem] font-light leading-tight tracking-tight`}>
        {title}
      </h2>
      {blurb && (
        <p className="mt-2 text-sm leading-relaxed text-ink/55 dark:text-white/50">{blurb}</p>
      )}
      <div className="mt-7">{children}</div>
    </section>
  );
}

function useMyClinic() {
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    api
      .getMyClinic()
      .then((r) => {
        if (alive) setClinic(r.clinic);
      })
      .catch(() => {
        /* surfaced by the section itself */
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  return { clinic, setClinic, loading };
}

function ClinicProfile() {
  const { clinic, setClinic, loading } = useMyClinic();
  const toast = useToast();
  const [name, setName] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [address, setAddress] = useState("");
  const [registrationNo, setRegistrationNo] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (clinic && !loaded) {
      setName(clinic.name);
      setDoctorName(clinic.doctorName);
      setPhone(clinic.phone);
      setCity(clinic.city);
      setState(clinic.state ?? "");
      setAddress(clinic.address ?? "");
      setRegistrationNo(clinic.registrationNo ?? "");
      setLoaded(true);
    }
  }, [clinic, loaded]);

  const save = async () => {
    if (!name.trim() || !doctorName.trim() || !city.trim()) {
      toast("Clinic name, doctor name and city are required.", "error");
      return;
    }
    setBusy(true);
    try {
      const r = await api.updateMyClinic({
        name: name.trim(),
        doctorName: doctorName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        state: state.trim(),
        address: address.trim(),
        registrationNo: registrationNo.trim(),
      });
      setClinic(r.clinic);
      toast("Clinic profile saved.", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save the clinic profile.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Section kicker="Clinic" title="Clinic profile">
        <div className="h-40 animate-pulse rounded-2xl bg-ink/5 dark:bg-white/5" />
      </Section>
    );
  }
  if (!clinic) {
    return (
      <Section kicker="Clinic" title="Clinic profile">
        <p className="text-sm text-ink/55 dark:text-white/50">Couldn&apos;t load your clinic profile — try again later.</p>
      </Section>
    );
  }

  return (
    <Section
      kicker="Clinic"
      title="Clinic profile"
      blurb="Your clinic's name, contact details and registration — shown on reports and receipts. Only the owner can change these."
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="clinic-name">Clinic name</label>
          <input id="clinic-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="clinic-doctor">Owner doctor</label>
          <input id="clinic-doctor" className={inputCls} value={doctorName} onChange={(e) => setDoctorName(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="clinic-phone">Mobile (WhatsApp)</label>
          <input id="clinic-phone" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
        </div>
        <div>
          <label className={labelCls} htmlFor="clinic-city">City</label>
          <input id="clinic-city" className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} />
        </div>
        <div>
          <label className={labelCls} htmlFor="clinic-state">State</label>
          <input id="clinic-state" className={inputCls} value={state} onChange={(e) => setState(e.target.value)} placeholder="Optional" />
        </div>
        <div>
          <label className={labelCls} htmlFor="clinic-reg">Registration no.</label>
          <input id="clinic-reg" className={inputCls} value={registrationNo} onChange={(e) => setRegistrationNo(e.target.value)} placeholder="Optional" />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls} htmlFor="clinic-address">Address</label>
          <input id="clinic-address" className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Optional" />
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="rounded-full bg-ink px-7 py-3 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:translate-y-0 disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
        >
          {busy ? "Saving…" : "Save clinic profile"}
        </button>
        <p className="text-[13px] text-ink/50 dark:text-white/45">
          Plan: {clinic.plan === "basic" ? "Basic · ₹399/mo" : "Trial (free)"} · Status: {clinic.planStatus}
          {clinic.trialEndsAt ? ` · Trial ends ${new Date(clinic.trialEndsAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}
        </p>
      </div>
    </Section>
  );
}

function Team() {
  const toast = useToast();
  const [users, setUsers] = useState<ClinicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.listUsers();
      setUsers(r.users);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't load the team.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError("Enter the assistant's name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    setBusy(true);
    try {
      const r = await api.createUser({ name: name.trim(), email: email.trim(), password, phone: phone.trim() || undefined });
      setUsers((u) => [...u, r.user]);
      setName("");
      setEmail("");
      setPhone("");
      setPassword("");
      toast(`${r.user.name} can now sign in as an assistant.`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add the assistant.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (u: ClinicUser) => {
    setRemovingId(u.id);
    try {
      await api.deleteUser(u.id);
      setUsers((list) => list.filter((x) => x.id !== u.id));
      setConfirmRemoveId(null);
      toast(`${u.name}'s login has been removed.`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't remove the assistant.", "error");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Section
      kicker="Team"
      title="Assistants"
      blurb="Assistants sign in on the same Clinic Login page with their own email and password. They can feed patient data, book and manage appointments — but they can't change settings, the clinic profile, or the team."
    >
      {loading ? (
        <div className="h-24 animate-pulse rounded-2xl bg-ink/5 dark:bg-white/5" />
      ) : (
        <ul className="divide-y divide-ink/[0.07] dark:divide-white/[0.07]">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="text-[15px] font-semibold">{u.name}</p>
                <p className="text-[12.5px] text-ink/50 dark:text-white/45">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`glass-pill rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] ${u.role === "owner" ? "bg-[#dcebe8]/70 text-[#2f5d55] dark:bg-mint-500/15 dark:text-mint-200" : "bg-white/50 text-ink/60 dark:bg-white/[0.06] dark:text-white/60"}`}>
                  {u.role === "owner" ? "Owner" : "Assistant"}
                </span>
                {u.role !== "owner" &&
                  (confirmRemoveId === u.id ? (
                    <>
                      <button
                        type="button"
                        disabled={removingId === u.id}
                        onClick={() => remove(u)}
                        className="rounded-full bg-red-700 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-white transition-opacity disabled:opacity-60"
                      >
                        {removingId === u.id ? "Removing…" : "Confirm remove"}
                      </button>
                      <button
                        type="button"
                        disabled={removingId === u.id}
                        onClick={() => setConfirmRemoveId(null)}
                        className="rounded-full border border-ink/15 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink/60 transition-opacity disabled:opacity-60 dark:border-white/15 dark:text-white/60"
                      >
                        Keep
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(u.id)}
                      className="rounded-full border border-red-900/20 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-red-800 transition-colors hover:bg-red-50 dark:border-red-400/25 dark:text-red-200 dark:hover:bg-red-950/40"
                    >
                      Remove
                    </button>
                  ))}
              </div>
            </li>
          ))}
          {users.length === 0 && (
            <li className="py-4 text-sm text-ink/50 dark:text-white/45">No team members yet.</li>
          )}
        </ul>
      )}

      <form onSubmit={add} className="mt-7 space-y-5 rounded-2xl border border-ink/10 bg-white/40 p-5 dark:border-white/10 dark:bg-white/[0.03]">
        <p className="text-[13px] font-semibold">Add an assistant</p>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="team-name">Name</label>
            <input id="team-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" />
          </div>
          <div>
            <label className={labelCls} htmlFor="team-email">Email (login)</label>
            <input id="team-email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="assistant@yourclinic.in" />
          </div>
          <div>
            <label className={labelCls} htmlFor="team-phone">Mobile (optional)</label>
            <input id="team-phone" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="10-digit mobile" />
          </div>
          <div>
            <label className={labelCls} htmlFor="team-password">Password</label>
            <input id="team-password" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" />
          </div>
        </div>
        {error && (
          <div className="rounded-xl border border-red-900/15 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200" role="alert">
            {error}
          </div>
        )}
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-ink px-7 py-3 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:translate-y-0 disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
        >
          {busy ? "Adding…" : "Add assistant"}
        </button>
      </form>
    </Section>
  );
}

function AppointmentDefaults() {
  const { clinic, setClinic, loading } = useMyClinic();
  const toast = useToast();
  const [fee, setFee] = useState("500");

  useEffect(() => {
    if (clinic) setFee(String(clinic.settings.defaultFee));
  }, [clinic]);

  const save = async () => {
    const n = parseInt(fee, 10);
    if (!Number.isFinite(n) || n < 0) {
      toast("Enter a valid fee — 0 or more.", "error");
      return;
    }
    try {
      const r = await api.updateMyClinic({ defaultFee: n });
      setClinic(r.clinic);
      toast(`Default fee set to ₹${n} — pre-filled on every new booking.`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save the default fee.", "error");
    }
  };

  return (
    <Section
      kicker="Appointments"
      title="Booking defaults"
      blurb="Your standard consultation fee, pre-filled whenever you book an appointment. You can still change it per booking. Saved to your clinic, so every device agrees."
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-44">
          <label className={labelCls} htmlFor="default-fee">Default fee (₹)</label>
          <input
            id="default-fee"
            className={inputCls}
            value={fee}
            onChange={(e) => setFee(e.target.value.replace(/[^0-9]/g, ""))}
            inputMode="numeric"
            placeholder="500"
            disabled={loading}
          />
        </div>
        <button
          type="button"
          onClick={save}
          className="rounded-full bg-ink px-7 py-3 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift dark:bg-mint-300 dark:text-abyss-950"
        >
          Save
        </button>
      </div>
    </Section>
  );
}

function Appearance() {
  const { mode, setMode } = useTheme();
  const toast = useToast();
  const options: { value: ThemeMode; label: string; hint: string }[] = [
    { value: "light", label: "Light", hint: "Bright clinic look" },
    { value: "dark", label: "Dark", hint: "Easy on the eyes" },
    { value: "system", label: "System", hint: "Follow this device" },
  ];
  return (
    <Section
      kicker="Appearance"
      title="Theme"
      blurb="Pick how the app looks. System follows your device's light/dark setting automatically."
    >
      <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Theme">
        {options.map((o) => {
          const active = mode === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                setMode(o.value);
                toast(`Theme set to ${o.label.toLowerCase()}.`, "success");
              }}
              className={`rounded-2xl border px-4 py-4 text-left transition-all duration-200 ${
                active
                  ? "border-ink/70 bg-ink/[0.04] shadow-soft dark:border-mint-300/60 dark:bg-mint-300/10"
                  : "border-ink/10 bg-white/40 hover:border-ink/25 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-white/25"
              }`}
            >
              <span className="block text-[15px] font-semibold">{o.label}</span>
              <span className="mt-1 block text-[12px] text-ink/50 dark:text-white/45">{o.hint}</span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function dateStamp(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}${m}${day}`;
}

const PATIENT_COLS = [
  { key: "name", header: "Name" },
  { key: "age", header: "Age" },
  { key: "phone", header: "Phone" },
  { key: "email", header: "Email" },
  { key: "treatment", header: "Treatment" },
  { key: "status", header: "Status" },
  { key: "nextVisit", header: "Next visit" },
  { key: "notes", header: "Notes" },
  { key: "createdAt", header: "Added on" },
];

const APPT_COLS = [
  { key: "date", header: "Date" },
  { key: "time", header: "Time" },
  { key: "patientName", header: "Patient" },
  { key: "treatment", header: "Treatment" },
  { key: "fee", header: "Fee (₹)" },
  { key: "status", header: "Status" },
];

function DataExport() {
  const toast = useToast();
  const [busy, setBusy] = useState<"patients" | "appointments" | null>(null);

  const exportPatients = async () => {
    setBusy("patients");
    try {
      const { patients }: { patients: Patient[] } = await api.listPatients();
      downloadCSV(
        `movewell-patients-${dateStamp()}.csv`,
        toCSV(PATIENT_COLS, patients as unknown as Record<string, unknown>[]),
      );
      toast(`Exported ${patients.length} patient${patients.length === 1 ? "" : "s"}.`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed — please try again.", "error");
    } finally {
      setBusy(null);
    }
  };

  const exportAppointments = async () => {
    setBusy("appointments");
    try {
      const { appointments }: { appointments: Appointment[] } = await api.listAppointments();
      downloadCSV(
        `movewell-appointments-${dateStamp()}.csv`,
        toCSV(APPT_COLS, appointments as unknown as Record<string, unknown>[]),
      );
      toast(
        `Exported ${appointments.length} appointment${appointments.length === 1 ? "" : "s"}.`,
        "success",
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed — please try again.", "error");
    } finally {
      setBusy(null);
    }
  };

  const btnCls =
    "flex flex-1 items-center justify-center gap-2 rounded-2xl border border-ink/10 bg-white/50 px-5 py-4 text-[15px] font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:border-ink/25 hover:shadow-soft disabled:translate-y-0 disabled:opacity-60 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-white/25";

  return (
    <Section
      kicker="Data"
      title="Export your records"
      blurb="Download everything as a spreadsheet-friendly CSV — handy for accounts, audits, or a personal backup. Exports include all records, not just today's."
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={exportPatients} disabled={busy !== null} className={btnCls}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16" />
          </svg>
          {busy === "patients" ? "Exporting…" : "Patients CSV"}
        </button>
        <button type="button" onClick={exportAppointments} disabled={busy !== null} className={btnCls}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16" />
          </svg>
          {busy === "appointments" ? "Exporting…" : "Appointments CSV"}
        </button>
      </div>
    </Section>
  );
}

function ChangePassword() {
  const { user } = useRequireAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (next.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (next !== confirm) {
      setError("New passwords don't match — check and try again.");
      return;
    }
    if (next === current) {
      setError("New password must be different from the current one.");
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setSuccess("Password updated. Use it next time you sign in.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update the password. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      kicker="Security"
      title="Change password"
      blurb={
        `Signed in as ${user?.name ?? ""} (${user?.email ?? ""}). Pick something memorable — at least 8 characters.`
      }
    >
      <form onSubmit={submit} className="space-y-5">
        <PasswordField
          id="current-password"
          label="Current password"
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
        <PasswordField
          id="new-password"
          label="New password"
          value={next}
          onChange={setNext}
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

        {error && (
          <div
            className="rounded-xl border border-red-900/15 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-400/20 dark:bg-red-950/40 dark:text-red-200"
            role="alert"
          >
            {error}
          </div>
        )}
        {success && (
          <div
            className="rounded-xl border border-emerald-900/15 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-950/40 dark:text-emerald-200"
            role="status"
          >
            {success}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-ink py-3.5 text-[15px] font-semibold tracking-wide text-ivory shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift disabled:translate-y-0 disabled:opacity-60 dark:bg-mint-300 dark:text-abyss-950"
        >
          {busy ? "Updating…" : "Update password"}
        </button>
      </form>
    </Section>
  );
}

function SettingsInner() {
  const { user } = useRequireAuth();
  const sections = visibleSections(user?.role);
  const router = useRouter();
  const searchParams = useSearchParams();
  const param = searchParams.get("section");
  const validParam =
    param && sections.some((s) => s.value === param) ? param : null;
  const [section, setSection] = useState(validParam ?? sections[0].value);
  const active = sections.find((s) => s.value === section) ?? sections[0];

  // Deep links (e.g. from the sidebar) switch the visible section.
  useEffect(() => {
    if (validParam) setSection(validParam);
  }, [validParam]);

  const pickSection = (value: string) => {
    setSection(value);
    router.replace(`/settings?section=${encodeURIComponent(value)}`, {
      scroll: false,
    });
  };

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="mb-6">
        <label className={labelCls} htmlFor="settings-section">
          Settings section
        </label>
        <div className="relative">
          <select
            id="settings-section"
            value={section}
            onChange={(e) => pickSection(e.target.value)}
            className={`${inputCls} cursor-pointer appearance-none pr-11 font-medium dark:[color-scheme:dark]`}
          >
            {sections.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink/40 dark:text-white/40"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </div>
        <p className="mt-2 text-[13px] text-ink/50 dark:text-white/45">{active.hint}</p>
      </div>

      <div key={section} className="settings-enter">
        {section === "clinic" && <ClinicProfile />}
        {section === "team" && <Team />}
        {section === "appointments" && <AppointmentDefaults />}
        {section === "appearance" && <Appearance />}
        {section === "data" && <DataExport />}
        {section === "security" && <ChangePassword />}
      </div>

      <p className="mt-6 pb-2 text-center text-[12px] leading-relaxed text-ink/40 dark:text-white/35">
        Clinic settings are saved to your clinic and apply on every device. Password changes apply to your account everywhere.
      </p>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="mx-auto w-full max-w-2xl">
            <div className="glass-deep h-64 animate-pulse rounded-[1.75rem]" />
          </div>
        }
      >
        <SettingsInner />
      </Suspense>
    </AppShell>
  );
}
