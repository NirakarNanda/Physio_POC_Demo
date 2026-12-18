import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import type {
  Appointment,
  AuditLog,
  Clinic,
  ClinicSettings,
  CreateAuditLogInput,
  CreateClinicInput,
  CreatePatientInput,
  CreatePaymentInput,
  Db,
  Patient,
  Payment,
  UpdateClinicInput,
  UpdatePatientInput,
  UpdateUserInput,
  User,
} from "../types";
import { DEMO_CLINIC_ID } from "../types";
import { defaultClinicSettings } from "../lib/clinicDefaults";
import { storePhone } from "../lib/phones";
import { cleanPtReport, normalizePtReport } from "../lib/report";

// Offline fallback store: in-memory with persistence to a db.json file.
// Same shapes as the Mongo implementation (DB_DESIGN.md) — desktop runs a
// single local clinic only; desktop and SaaS do not sync in v1.
//
// The path is anchored to THIS module's location, never process.cwd(). This
// file lives at src/db/jsonRepo.ts under `tsx` dev and at dist/db/jsonRepo.js
// under compiled `node` prod — both are exactly two levels below the backend
// root, so seed and server always share the same db.json no matter which
// folder the user ran `npm run ...` from.
//
// Desktop mode: when MOVEWELL_DATA_DIR is set (the Electron shell sets it
// to the OS user-data folder), the store lives there instead — the clinic's
// data survives app updates and lives outside the install directory.
const BACKEND_ROOT = path.resolve(__dirname, "..", "..");
const DATA_DIR =
  process.env.MOVEWELL_DATA_DIR?.trim() || path.join(BACKEND_ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const IS_DESKTOP = Boolean(process.env.MOVEWELL_DATA_DIR?.trim());

/** Exact db.json path used by the JSON store — useful for diagnostics. */
export const JSON_DB_FILE_PATH = DB_FILE;

function todayKey(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * Desktop-only safety net: before overwriting db.json, keep one backup per
 * day (last 7). Cheap insurance for a clinic running fully offline.
 */
function maybeBackup(): void {
  if (!IS_DESKTOP) return;
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = todayKey();
    const dest = path.join(BACKUP_DIR, `db-${stamp}.json`);
    if (!fs.existsSync(DB_FILE) || fs.existsSync(dest)) return;
    fs.copyFileSync(DB_FILE, dest);
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => /^db-\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort();
    for (const old of files.slice(0, Math.max(0, files.length - 7))) {
      try {
        fs.unlinkSync(path.join(BACKUP_DIR, old));
      } catch {
        /* best effort */
      }
    }
    console.log(`[db:json] daily backup written: ${dest}`);
  } catch (err) {
    console.error("[db:json] backup failed:", (err as Error).message);
  }
}

interface FileDbShape {
  clinics: Clinic[];
  users: User[];
  patients: Patient[];
  appointments: Appointment[];
  payments: Payment[];
  auditLogs: AuditLog[];
}

function newId(): string {
  return randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

/** nextVisit is a yyyy-mm-dd calendar date (DB_DESIGN.md §6). */
function toVisitDate(v: string): string {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toISOString().slice(0, 10);
}

function toSettings(raw: unknown): ClinicSettings {
  const d = (raw ?? {}) as Record<string, unknown>;
  const defaults = defaultClinicSettings();
  const treatments = Array.isArray(d.treatments)
    ? (d.treatments as Record<string, unknown>[])
        .filter((t) => typeof t.name === "string" && t.name.trim())
        .map((t) => ({ name: String(t.name), fee: Number(t.fee) || 0 }))
    : defaults.treatments;
  return {
    defaultFee: Number.isFinite(Number(d.defaultFee)) ? Number(d.defaultFee) : defaults.defaultFee,
    treatments,
    workingHours:
      d.workingHours && typeof d.workingHours === "object"
        ? (d.workingHours as Record<string, string>)
        : defaults.workingHours,
    branding: {
      logoUrl: (d.branding as Record<string, unknown>)?.logoUrl
        ? String((d.branding as Record<string, unknown>).logoUrl)
        : undefined,
      primaryColor: (d.branding as Record<string, unknown>)?.primaryColor
        ? String((d.branding as Record<string, unknown>).primaryColor)
        : undefined,
    },
    googleReviewUrl: d.googleReviewUrl ? String(d.googleReviewUrl) : undefined,
  };
}

function toClinic(raw: Record<string, unknown>): Clinic {
  const createdAt = String(raw.createdAt ?? nowIso());
  return {
    id: String(raw.id ?? newId()),
    name: String(raw.name ?? ""),
    slug: String(raw.slug ?? ""),
    doctorName: String(raw.doctorName ?? ""),
    email: String(raw.email ?? "").toLowerCase(),
    // Legacy stores kept the old top-level defaultFee — fold it into settings.
    phone: String(raw.phone ?? ""),
    city: String(raw.city ?? ""),
    state: raw.state ? String(raw.state) : undefined,
    address: raw.address ? String(raw.address) : undefined,
    registrationNo: raw.registrationNo ? String(raw.registrationNo) : undefined,
    plan: raw.plan === "basic" ? "basic" : "trial",
    planStatus: (raw.planStatus as Clinic["planStatus"]) ?? "pending",
    trialEndsAt: String(raw.trialEndsAt ?? ""),
    subscriptionEndsAt: raw.subscriptionEndsAt ? String(raw.subscriptionEndsAt) : undefined,
    settings: toSettings(
      raw.settings ??
        (raw.defaultFee !== undefined ? { defaultFee: raw.defaultFee } : undefined),
    ),
    sheetRowId: raw.sheetRowId ? String(raw.sheetRowId) : undefined,
    isDemo: raw.isDemo === true,
    trialWarningSentAt: raw.trialWarningSentAt ? String(raw.trialWarningSentAt) : undefined,
    trialExpiredEmailSentAt: raw.trialExpiredEmailSentAt
      ? String(raw.trialExpiredEmailSentAt)
      : undefined,
    createdAt,
    updatedAt: String(raw.updatedAt ?? createdAt),
  };
}

function toUser(raw: Record<string, unknown>): User {
  const createdAt = String(raw.createdAt ?? nowIso());
  return {
    id: String(raw.id ?? newId()),
    // Legacy doctors (pre-multi-tenancy) belong to the demo clinic.
    clinicId: String(raw.clinicId ?? DEMO_CLINIC_ID),
    name: String(raw.name ?? ""),
    email: String(raw.email ?? "").toLowerCase(),
    phone: String(raw.phone ?? ""),
    passwordHash: String(raw.passwordHash ?? ""),
    role: (raw.role as User["role"]) ?? "owner",
    emailVerified: raw.emailVerified === true,
    emailVerifyTokenHash: raw.emailVerifyTokenHash ? String(raw.emailVerifyTokenHash) : undefined,
    emailVerifyExpiresAt: raw.emailVerifyExpiresAt ? String(raw.emailVerifyExpiresAt) : undefined,
    passwordResetTokenHash: raw.passwordResetTokenHash
      ? String(raw.passwordResetTokenHash)
      : undefined,
    passwordResetExpiresAt: raw.passwordResetExpiresAt
      ? String(raw.passwordResetExpiresAt)
      : undefined,
    createdAt,
    updatedAt: String(raw.updatedAt ?? createdAt),
  };
}

function toPatient(raw: Record<string, unknown>): Patient {
  const createdAt = String(raw.createdAt ?? nowIso());
  return {
    id: String(raw.id ?? newId()),
    clinicId: String(raw.clinicId ?? DEMO_CLINIC_ID),
    name: String(raw.name ?? ""),
    age: Number(raw.age ?? 0),
    phone: String(raw.phone ?? ""),
    email: raw.email != null && raw.email !== "" ? String(raw.email) : undefined,
    treatment: String(raw.treatment ?? ""),
    status: raw.status === "completed" || raw.status === "follow-up" ? raw.status : "active",
    nextVisit: String(raw.nextVisit ?? ""),
    problem: raw.problem ? String(raw.problem) : undefined,
    notes: String(raw.notes ?? ""),
    ptReport: normalizePtReport(raw.ptReport),
    syncState: (raw.syncState as Patient["syncState"]) ?? "PENDING",
    syncError: raw.syncError ? String(raw.syncError) : undefined,
    deletedAt: raw.deletedAt ? String(raw.deletedAt) : undefined,
    createdAt,
    updatedAt: String(raw.updatedAt ?? createdAt),
  };
}

function toAppointment(raw: Record<string, unknown>): Appointment {
  const status =
    raw.status === "completed" || raw.status === "cancelled" ? raw.status : "scheduled";
  const createdAt = String(raw.createdAt ?? nowIso());
  return {
    id: String(raw.id ?? newId()),
    clinicId: String(raw.clinicId ?? DEMO_CLINIC_ID),
    patientId: String(raw.patientId ?? ""),
    patientName: String(raw.patientName ?? ""),
    date: String(raw.date ?? ""),
    time: String(raw.time ?? ""),
    treatment: String(raw.treatment ?? "General Checkup"),
    fee: Number.isFinite(Number(raw.fee)) ? Number(raw.fee) : 0,
    status,
    createdAt,
    updatedAt: String(raw.updatedAt ?? createdAt),
  };
}

function toPayment(raw: Record<string, unknown>): Payment {
  return {
    id: String(raw.id ?? newId()),
    clinicId: String(raw.clinicId ?? ""),
    amount: Number(raw.amount ?? 0),
    method: (raw.method as Payment["method"]) ?? "upi",
    reference: raw.reference ? String(raw.reference) : undefined,
    paidAt: String(raw.paidAt ?? nowIso()),
    recordedBy: String(raw.recordedBy ?? ""),
    notes: raw.notes ? String(raw.notes) : undefined,
    createdAt: String(raw.createdAt ?? nowIso()),
  };
}

function toAuditLog(raw: Record<string, unknown>): AuditLog {
  return {
    id: String(raw.id ?? newId()),
    actorEmail: String(raw.actorEmail ?? ""),
    actorRole: (raw.actorRole as AuditLog["actorRole"]) ?? "admin",
    clinicId: raw.clinicId ? String(raw.clinicId) : undefined,
    action: String(raw.action ?? "") as AuditLog["action"],
    entityType: raw.entityType ? String(raw.entityType) : undefined,
    entityId: raw.entityId ? String(raw.entityId) : undefined,
    createdAt: String(raw.createdAt ?? nowIso()),
  };
}

export class JsonFileDb implements Db {
  readonly mode = "json" as const;
  private clinics: Clinic[] = [];
  private users: User[] = [];
  private patients: Patient[] = [];
  private appointments: Appointment[] = [];
  private payments: Payment[] = [];
  private auditLogs: AuditLog[] = [];
  private dirty = false;
  private flushTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(DB_FILE)) {
        const raw = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as {
          clinics?: Record<string, unknown>[];
          users?: Record<string, unknown>[];
          doctors?: Record<string, unknown>[]; // legacy key (pre-users rename)
          patients?: Record<string, unknown>[];
          appointments?: Record<string, unknown>[];
          payments?: Record<string, unknown>[];
          auditLogs?: Record<string, unknown>[];
        };
        this.clinics = Array.isArray(raw.clinics) ? raw.clinics.map(toClinic) : [];
        // Legacy stores kept logins under "doctors" — read them as users.
        const userRows = Array.isArray(raw.users) ? raw.users : raw.doctors;
        this.users = Array.isArray(userRows) ? userRows.map(toUser) : [];
        this.patients = Array.isArray(raw.patients) ? raw.patients.map(toPatient) : [];
        this.appointments = Array.isArray(raw.appointments) ? raw.appointments.map(toAppointment) : [];
        this.payments = Array.isArray(raw.payments) ? raw.payments.map(toPayment) : [];
        this.auditLogs = Array.isArray(raw.auditLogs) ? raw.auditLogs.map(toAuditLog) : [];
        console.log(`[db:json] loaded store: ${DB_FILE} (${this.clinics.length} clinic(s), ${this.users.length} user(s), ${this.patients.length} patient(s), ${this.appointments.length} appointment(s), ${this.payments.length} payment(s), ${this.auditLogs.length} audit log(s))`);
        return;
      }
      console.log(`[db:json] no store file yet at ${DB_FILE}; starting empty`);
    } catch (err) {
      // A corrupt store must NEVER be silently overwritten by the next
      // flush — that turns a recoverable file into total data loss.
      // Preserve it aside for manual recovery and shout about it.
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const aside = `${DB_FILE}.corrupt-${stamp}`;
      try {
        if (fs.existsSync(DB_FILE)) fs.renameSync(DB_FILE, aside);
      } catch {
        /* best effort — the loud log below still fires */
      }
      console.error(
        `[db:json] ❌ could not read db.json (${(err as Error).message}). ` +
          `The unreadable file was preserved at ${aside} — restore from it or ` +
          `from ${BACKUP_DIR} before adding new data. Starting with an EMPTY store.`,
      );
    }
    this.clinics = [];
    this.users = [];
    this.patients = [];
    this.appointments = [];
    this.payments = [];
    this.auditLogs = [];
  }

  private writeNow(): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      maybeBackup();
      const shape: FileDbShape = {
        clinics: this.clinics,
        users: this.users,
        patients: this.patients,
        appointments: this.appointments,
        payments: this.payments,
        auditLogs: this.auditLogs,
      };
      // Atomic write: serialize to a temp file, then rename over db.json.
      // A crash mid-write can never leave a truncated store behind.
      const tmp = `${DB_FILE}.tmp-${process.pid}`;
      fs.writeFileSync(tmp, JSON.stringify(shape, null, 2), "utf8");
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error("[db:json] failed to write db.json:", (err as Error).message);
    }
  }

  private scheduleFlush(): void {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      if (!this.dirty) return;
      this.dirty = false;
      this.writeNow();
    }, 100);
    this.flushTimer.unref?.();
  }

  /** Soft-deleted patients are invisible to every read. */
  private livePatients(): Patient[] {
    return this.patients.filter((p) => !p.deletedAt);
  }

  // ── Clinics ──────────────────────────────────────────────────────────

  async getClinicById(id: string): Promise<Clinic | null> {
    return this.clinics.find((c) => c.id === id) ?? null;
  }

  async getClinicByEmail(email: string): Promise<Clinic | null> {
    const found = this.clinics.find((c) => c.email.toLowerCase() === email.toLowerCase());
    return found ?? null;
  }

  async getClinicBySlug(slug: string): Promise<Clinic | null> {
    if (!slug) return null;
    return this.clinics.find((c) => c.slug === slug.toLowerCase()) ?? null;
  }

  async listClinics(): Promise<Clinic[]> {
    return [...this.clinics].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createClinic(input: CreateClinicInput): Promise<Clinic> {
    const now = nowIso();
    const clinic: Clinic = {
      id: input.id ?? newId(),
      name: input.name,
      slug: (input.slug ?? "").toLowerCase(),
      doctorName: input.doctorName,
      email: input.email.toLowerCase(),
      phone: storePhone(input.phone),
      city: input.city,
      state: input.state || undefined,
      address: input.address || undefined,
      registrationNo: input.registrationNo || undefined,
      plan: input.plan ?? "trial",
      planStatus: input.planStatus ?? "pending",
      trialEndsAt: input.trialEndsAt ?? "", // starts at approval, not signup
      subscriptionEndsAt: input.subscriptionEndsAt || undefined,
      settings: { ...defaultClinicSettings(), ...(input.settings ?? {}) },
      isDemo: input.isDemo ?? false,
      createdAt: now,
      updatedAt: now,
    };
    this.clinics.push(clinic);
    this.scheduleFlush();
    return clinic;
  }

  async updateClinic(id: string, patch: UpdateClinicInput): Promise<Clinic | null> {
    const idx = this.clinics.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    const set = { ...patch };
    if (typeof set.phone === "string") set.phone = storePhone(set.phone);
    if (typeof set.slug === "string") set.slug = set.slug.toLowerCase();
    const updated: Clinic = { ...this.clinics[idx], ...set, updatedAt: nowIso() };
    this.clinics[idx] = updated;
    this.scheduleFlush();
    return updated;
  }

  async deleteClinic(id: string): Promise<boolean> {
    const idx = this.clinics.findIndex((c) => c.id === id);
    if (idx < 0) return false;
    this.clinics.splice(idx, 1);
    this.scheduleFlush();
    return true;
  }

  // ── Users (clinic login) ─────────────────────────────────────────────

  async getUserByEmail(email: string): Promise<User | null> {
    const found = this.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    return found ?? null;
  }

  async createUser(user: User): Promise<User> {
    const existing = this.users.find((u) => u.email.toLowerCase() === user.email.toLowerCase());
    if (existing) {
      const err = new Error("A user with this email already exists") as Error & { code: string };
      err.code = "DUPLICATE_EMAIL";
      throw err;
    }
    this.users.push(user);
    this.scheduleFlush();
    return user;
  }

  async upsertUser(user: User): Promise<User> {
    const now = nowIso();
    const idx = this.users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
    const stored: User = {
      ...user,
      phone: storePhone(user.phone ?? ""),
      role: user.role ?? "owner",
      createdAt: idx >= 0 ? this.users[idx].createdAt : user.createdAt || now,
      updatedAt: now,
    };
    if (idx >= 0) this.users[idx] = stored;
    else this.users.push(stored);
    this.scheduleFlush();
    return stored;
  }

  async updateUser(id: string, patch: UpdateUserInput): Promise<User | null> {
    const idx = this.users.findIndex((u) => u.id === id);
    if (idx < 0) return null;
    // Spread keeps explicit `undefined` values (token clears); JSON
    // persistence drops undefined keys on write.
    const updated: User = { ...this.users[idx], ...patch, updatedAt: nowIso() };
    this.users[idx] = updated;
    this.scheduleFlush();
    return updated;
  }

  async getUserByPasswordResetTokenHash(hash: string): Promise<User | null> {
    if (!hash) return null;
    return this.users.find((u) => u.passwordResetTokenHash === hash) ?? null;
  }

  async getUserByEmailVerifyTokenHash(hash: string): Promise<User | null> {
    if (!hash) return null;
    return this.users.find((u) => u.emailVerifyTokenHash === hash) ?? null;
  }

  async listUsers(clinicId: string): Promise<User[]> {
    return this.users
      .filter((u) => u.clinicId === clinicId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async deleteUser(clinicId: string, id: string): Promise<boolean> {
    const idx = this.users.findIndex((u) => u.clinicId === clinicId && u.id === id);
    if (idx < 0) return false;
    this.users.splice(idx, 1);
    this.scheduleFlush();
    return true;
  }

  // ── Patients (clinic-scoped, soft-deleted excluded) ──────────────────

  async getPatients(clinicId: string): Promise<Patient[]> {
    return this.livePatients()
      .filter((p) => p.clinicId === clinicId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async countPatients(clinicId: string): Promise<number> {
    return this.livePatients().filter((p) => p.clinicId === clinicId).length;
  }

  async getPatientById(clinicId: string, id: string): Promise<Patient | null> {
    return this.livePatients().find((p) => p.clinicId === clinicId && p.id === id) ?? null;
  }

  async listPatientsForSync(clinicId: string): Promise<Patient[]> {
    // Live PENDING/FAILED rows, plus soft-deleted PENDING/FAILED rows
    // (their deletion still has to reach the sheet).
    return this.patients
      .filter(
        (p) =>
          p.clinicId === clinicId &&
          (p.syncState === "PENDING" || p.syncState === "FAILED"),
      )
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  }

  async setPatientSyncState(
    clinicId: string,
    id: string,
    syncState: Patient["syncState"],
    syncError?: string,
  ): Promise<Patient | null> {
    // No deletedAt filter: a soft-deleted row's delete-propagation
    // success is recorded here too.
    const idx = this.patients.findIndex((p) => p.clinicId === clinicId && p.id === id);
    if (idx < 0) return null;
    const updated: Patient = {
      ...this.patients[idx],
      syncState,
      syncError: syncError || undefined,
      updatedAt: nowIso(),
    };
    this.patients[idx] = updated;
    this.scheduleFlush();
    return updated;
  }

  async createPatient(clinicId: string, input: CreatePatientInput): Promise<Patient> {
    const now = nowIso();
    const patient: Patient = {
      id: newId(),
      clinicId,
      name: input.name,
      age: input.age,
      phone: storePhone(input.phone),
      email: input.email || undefined,
      treatment: input.treatment,
      status: input.status,
      nextVisit: toVisitDate(input.nextVisit),
      problem: input.problem || undefined,
      notes: input.notes,
      ptReport: cleanPtReport(input.ptReport),
      syncState: "PENDING",
      createdAt: now,
      updatedAt: now,
    };
    this.patients.push(patient);
    this.scheduleFlush();
    return patient;
  }

  async updatePatient(
    clinicId: string,
    id: string,
    patch: UpdatePatientInput,
  ): Promise<Patient | null> {
    const idx = this.patients.findIndex(
      (p) => p.clinicId === clinicId && p.id === id && !p.deletedAt,
    );
    if (idx < 0) return null;
    const current = this.patients[idx];
    const updated: Patient = {
      ...current,
      name: patch.name ?? current.name,
      age: patch.age ?? current.age,
      phone: patch.phone !== undefined ? storePhone(patch.phone) : current.phone,
      email: patch.email !== undefined ? patch.email || undefined : current.email,
      treatment: patch.treatment ?? current.treatment,
      status: patch.status ?? current.status,
      nextVisit: patch.nextVisit !== undefined ? toVisitDate(patch.nextVisit) : current.nextVisit,
      problem:
        patch.problem !== undefined
          ? patch.problem || undefined
          : current.problem,
      notes: patch.notes ?? current.notes,
      ptReport:
        "ptReport" in patch ? cleanPtReport(patch.ptReport) : current.ptReport,
      // Any data edit re-queues the record for the sheet sync.
      syncState: "PENDING",
      syncError: undefined,
      updatedAt: nowIso(),
    };
    this.patients[idx] = updated;
    this.scheduleFlush();
    return updated;
  }

  async deletePatient(clinicId: string, id: string): Promise<boolean> {
    // Soft delete — the row stays, deletedAt marks it gone. It stays
    // PENDING so the next sync deletes its sheet row too.
    const idx = this.patients.findIndex(
      (p) => p.clinicId === clinicId && p.id === id && !p.deletedAt,
    );
    if (idx < 0) return false;
    this.patients[idx] = {
      ...this.patients[idx],
      deletedAt: nowIso(),
      updatedAt: nowIso(),
      syncState: "PENDING",
    };
    this.scheduleFlush();
    return true;
  }

  // ── Appointments (clinic-scoped) ─────────────────────────────────────

  async getAppointments(clinicId: string): Promise<Appointment[]> {
    return this.appointments
      .filter((a) => a.clinicId === clinicId)
      .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }

  async addAppointment(
    clinicId: string,
    a: Omit<Appointment, "id" | "clinicId" | "createdAt" | "updatedAt">,
  ): Promise<Appointment> {
    const now = nowIso();
    const appointment: Appointment = { ...a, clinicId, id: newId(), createdAt: now, updatedAt: now };
    this.appointments.push(appointment);
    this.scheduleFlush();
    return appointment;
  }

  async updateAppointment(
    clinicId: string,
    id: string,
    patch: Partial<Appointment>,
  ): Promise<Appointment | null> {
    const idx = this.appointments.findIndex((a) => a.clinicId === clinicId && a.id === id);
    if (idx < 0) return null;
    const updated: Appointment = { ...this.appointments[idx], ...patch, id, clinicId, updatedAt: nowIso() };
    this.appointments[idx] = updated;
    this.scheduleFlush();
    return updated;
  }

  // ── Payments ─────────────────────────────────────────────────────────

  async listPayments(clinicId: string): Promise<Payment[]> {
    return this.payments
      .filter((p) => p.clinicId === clinicId)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }

  async addPayment(
    clinicId: string,
    input: CreatePaymentInput,
    recordedBy: string,
  ): Promise<Payment> {
    const payment: Payment = {
      id: newId(),
      clinicId,
      amount: Math.round(input.amount),
      method: input.method,
      reference: input.reference || undefined,
      paidAt: input.paidAt,
      recordedBy,
      notes: input.notes || undefined,
      createdAt: nowIso(),
    };
    this.payments.push(payment);
    this.scheduleFlush();
    return payment;
  }

  // ── Audit logs ───────────────────────────────────────────────────────

  async addAuditLog(input: CreateAuditLogInput): Promise<AuditLog> {
    const entry: AuditLog = {
      id: newId(),
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      clinicId: input.clinicId || undefined,
      action: input.action,
      entityType: input.entityType || undefined,
      entityId: input.entityId || undefined,
      createdAt: nowIso(),
    };
    this.auditLogs.push(entry);
    this.scheduleFlush();
    return entry;
  }

  async getCounts(): Promise<{ users: number; patients: number }> {
    return { users: this.users.length, patients: this.livePatients().length };
  }

  async close(): Promise<void> {
    // Flush synchronously on shutdown.
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.dirty) {
      this.writeNow();
      this.dirty = false;
    }
  }
}
