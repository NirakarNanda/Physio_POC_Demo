// Shared shapes between the repository implementations and the API.
//
// Production SaaS design (plan §C6): one shared MongoDB Atlas cluster,
// collections clinics / doctors / patients / appointments / payments /
// auditLogs. Every record query is scoped by clinicId — the tenant always
// comes from the session, never from client input. The only exception is
// the explicit admin service paths (lib/adminService.ts), which take an
// explicit `{ asAdmin: true }` flag and write an audit log entry.

export type PatientStatus = "active" | "completed" | "follow-up";

/** Fixed id for the seeded demo clinic — legacy records without a clinicId
 *  (and the desktop first-launch clinic) belong to it. */
export const DEMO_CLINIC_ID = "clinic-demo";

export type Plan = "trial" | "basic";
export type PlanStatus = "pending" | "active" | "past_due" | "cancelled";

export interface TreatmentFee {
  name: string;
  fee: number; // integer ₹
}

export interface ClinicSettings {
  /** Pre-filled fee (₹) when booking an appointment. */
  defaultFee: number;
  /** The clinic's own treatment catalogue with fees. */
  treatments: TreatmentFee[];
  /** Day → hours, e.g. { Mon: "09:00–18:00", Sun: "Closed" }. */
  workingHours: Record<string, string>;
  branding: {
    logoUrl?: string;
    primaryColor?: string;
  };
  googleReviewUrl?: string;
}

export interface Clinic {
  id: string;
  name: string; // clinic display name
  /** Unique lowercase slug, for future public booking URLs (/book/<slug>). */
  slug: string;
  doctorName: string; // owner doctor
  email: string; // owner login email (globally unique)
  phone: string; // +91 validated, also the WhatsApp number
  city: string;
  state?: string;
  address?: string;
  registrationNo?: string; // e.g. PT council reg, optional
  plan: Plan;
  planStatus: PlanStatus;
  /** ISO; empty until approval starts the trial (approval time + 7 days). */
  trialEndsAt: string;
  /** ISO; set when a paid plan is activated. */
  subscriptionEndsAt?: string;
  settings: ClinicSettings;
  /** Row in the developer's registry sheet (audit link); null until written. */
  sheetRowId?: string;
  isDemo?: boolean; // the seeded demo clinic
  /** ISO; set when the "trial ending soon" email was actually sent
   *  (daily reminder job — prevents repeats). */
  trialWarningSentAt?: string;
  /** ISO; set when the "trial ended" email was actually sent. */
  trialExpiredEmailSentAt?: string;
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
}

export interface CreateClinicInput {
  name: string;
  doctorName: string;
  email: string;
  phone: string;
  city: string;
  state?: string;
  address?: string;
  registrationNo?: string;
  slug?: string;
  /** Optional overrides — used by the seed / desktop demo-clinic paths only.
   *  Signup always uses the defaults (trial + pending, no trial clock yet). */
  id?: string;
  isDemo?: boolean;
  plan?: Plan;
  planStatus?: PlanStatus;
  trialEndsAt?: string;
  subscriptionEndsAt?: string;
  settings?: Partial<ClinicSettings>;
}

export type UpdateClinicInput = Partial<
  Pick<
    Clinic,
    | "name"
    | "slug"
    | "doctorName"
    | "phone"
    | "city"
    | "state"
    | "address"
    | "registrationNo"
    | "plan"
    | "planStatus"
    | "trialEndsAt"
    | "subscriptionEndsAt"
    | "settings"
    | "sheetRowId"
    | "trialWarningSentAt"
    | "trialExpiredEmailSentAt"
  >
>;

/** One row of a PT management plan (electrotherapy or exercise therapy).
 *  Ported from HealingHere_POC — instructions carry the duration / reps,
 *  e.g. { treatment: "TENS", instructions: "8 min" }. */
export interface TreatmentEntry {
  treatment: string;
  /** Duration / dosage / notes, e.g. "8 min" or "3 sets × 10 reps". May be empty. */
  instructions: string;
}

/** PT report fields — the HealingHere_POC model, wired for real.
 *  Height/weight are free text printed exactly as entered ("5.2 ft" /
 *  "65 kg"). Pain score is written into `observation` via a chip
 *  ("Pain 5/10"); duration / reps are per-treatment instructions via
 *  chips — that is why there are no separate painScore/duration/reps
 *  fields (the earlier reserved shape is superseded by this one). */
export interface PtReportFields {
  height?: string;
  weight?: string;
  observation?: string;
  advice?: string;
  electrotherapy?: TreatmentEntry[];
  exerciseTherapy?: TreatmentEntry[];
}

/** Values the PT Report editor works with — all fields present (blank = ""). */
export type PatientReportValues = Required<PtReportFields>;

export type SyncState = "PENDING" | "SYNCED" | "FAILED";

export interface Patient {
  id: string;
  clinicId: string;
  name: string;
  age: number;
  phone: string;
  email?: string;
  treatment: string;
  status: PatientStatus;
  nextVisit: string; // ISO date string
  /** Chief complaint — the PROBLEM section of the PT report. */
  problem?: string;
  notes: string;
  ptReport?: PtReportFields;
  syncState: SyncState;
  syncError?: string;
  /** Soft delete — a SaaS must never lose patient data on a misclick.
   *  Soft-deleted rows are excluded from every read by default. */
  deletedAt?: string;
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
}

/** Clinic login account: the owner (doctor who signed up) or an assistant.
 *  The clinic is the account; a user belongs to exactly one clinic. */
export type UserRole = "owner" | "assistant" | "doctor"; // "doctor" reserved for additional doctors later

export interface User {
  id: string;
  clinicId: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole; // "owner" in v1; "assistant" feeds data day to day
  /** Email ownership confirmed via the verification link. NON-BLOCKING:
   *  login and approval never depend on it (the approval gate is the real
   *  control) — it is shown in the developer dashboard so Nirakar can see
   *  it before approving. Undefined on legacy/demo users. */
  emailVerified?: boolean;
  /** SHA-256 hex of the single-use email-verification token (never the
   *  raw token). Cleared on use. */
  emailVerifyTokenHash?: string;
  /** ISO; verification token expiry (24h from issue). */
  emailVerifyExpiresAt?: string;
  /** SHA-256 hex of the single-use password-reset token (never the raw
   *  token). Cleared on use. */
  passwordResetTokenHash?: string;
  /** ISO; reset token expiry (1h from issue). */
  passwordResetExpiresAt?: string;
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
}

/** Partial user patch (password reset / email verification bookkeeping).
 *  A field set to `undefined` clears it. */
export type UpdateUserInput = Partial<
  Pick<
    User,
    | "name"
    | "phone"
    | "passwordHash"
    | "emailVerified"
    | "emailVerifyTokenHash"
    | "emailVerifyExpiresAt"
    | "passwordResetTokenHash"
    | "passwordResetExpiresAt"
  >
>;

export interface CreatePatientInput {
  name: string;
  age: number;
  phone: string;
  email?: string;
  treatment: string;
  status: PatientStatus;
  nextVisit: string;
  problem?: string;
  notes: string;
  ptReport?: PtReportFields;
}

export type UpdatePatientInput = Partial<Omit<CreatePatientInput, never>>;

export type AppointmentStatus = "scheduled" | "completed" | "cancelled";

export interface Appointment {
  id: string;
  clinicId: string;
  patientId: string;
  patientName: string;
  date: string; // ISO yyyy-mm-dd (server-local calendar date)
  time: string; // "HH:MM" 24h
  treatment: string;
  fee: number; // ₹ (integer)
  status: AppointmentStatus;
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
}

export interface CreateAppointmentInput {
  patientId: string;
  patientName: string;
  date: string;
  time: string;
  treatment: string;
  fee: number;
  status: AppointmentStatus;
}

export type PaymentMethod = "upi" | "bank";

/** Manual payment ledger — v1 payments are manual (UPI/bank), recorded by
 *  the developer when a clinic pays. Setting subscriptionEndsAt happens via
 *  approve/plan-change, not here. */
export interface Payment {
  id: string;
  clinicId: string;
  amount: number; // integer ₹
  method: PaymentMethod;
  reference?: string; // UPI txn id / bank ref
  paidAt: string; // ISO date string
  recordedBy: string; // admin email
  notes?: string;
  createdAt: string; // ISO date string
}

export interface CreatePaymentInput {
  amount: number;
  method: PaymentMethod;
  reference?: string;
  paidAt: string;
  notes?: string;
}

export type AuditAction =
  | "clinic.approved"
  | "clinic.cancelled"
  | "plan.changed"
  | "admin.clinic.viewed"
  | "admin.login"
  | "admin.logout"
  | "payment.recorded"
  | "registry.synced";

export interface AuditLog {
  id: string;
  actorEmail: string;
  actorRole: "admin" | "owner" | "assistant";
  clinicId?: string;
  action: AuditAction;
  entityType?: string;
  entityId?: string;
  createdAt: string; // ISO date string
}

export interface CreateAuditLogInput {
  actorEmail: string;
  actorRole: "admin" | "owner" | "assistant";
  clinicId?: string;
  action: AuditAction;
  entityType?: string;
  entityId?: string;
}

// Minimal repository interface. Two implementations exist:
//  - mongoose  (MongoDB Atlas when MONGODB_URI is set and reachable)
//  - json-file (offline fallback, persisted to <backend-root>/data/db.json)
//
// Rules (plan §C6): every query takes clinicId; no unscoped queries except
// the explicit admin service paths (which audit-log). Soft-delete patients.
// Fees are integer rupees.
export interface Db {
  mode: "mongo" | "json";
  getClinicById(id: string): Promise<Clinic | null>;
  getClinicByEmail(email: string): Promise<Clinic | null>;
  getClinicBySlug(slug: string): Promise<Clinic | null>;
  listClinics(): Promise<Clinic[]>;
  createClinic(input: CreateClinicInput): Promise<Clinic>;
  updateClinic(id: string, patch: UpdateClinicInput): Promise<Clinic | null>;
  deleteClinic(id: string): Promise<boolean>;
  getUserByEmail(email: string): Promise<User | null>;
  /** Insert a new user; throws on duplicate email. */
  createUser(user: User): Promise<User>;
  /** Idempotent insert-or-replace (seed / desktop first launch). */
  upsertUser(user: User): Promise<User>;
  /** Patch one user by id (reset/verify token bookkeeping, password
   *  change). Fields set to `undefined` are cleared. */
  updateUser(id: string, patch: UpdateUserInput): Promise<User | null>;
  /** Look up by the SHA-256 hash of a password-reset token. */
  getUserByPasswordResetTokenHash(hash: string): Promise<User | null>;
  /** Look up by the SHA-256 hash of an email-verification token. */
  getUserByEmailVerifyTokenHash(hash: string): Promise<User | null>;
  listUsers(clinicId: string): Promise<User[]>;
  /** Hard-delete a clinic user (assistant removal). Clinic-scoped: a user
   *  id from another clinic must never match. */
  deleteUser(clinicId: string, id: string): Promise<boolean>;
  getPatients(clinicId: string): Promise<Patient[]>;
  countPatients(clinicId: string): Promise<number>;
  getPatientById(clinicId: string, id: string): Promise<Patient | null>;
  /** Patients needing a sheet push: live PENDING/FAILED rows plus
   *  soft-deleted PENDING/FAILED rows (their deletion propagates to the
   *  sheet as a row delete). */
  listPatientsForSync(clinicId: string): Promise<Patient[]>;
  /** Set only the sync bookkeeping (used by the sync route, never by the
   *  patient form — so it never re-queues the record it just synced).
   *  Works on soft-deleted rows too. */
  setPatientSyncState(
    clinicId: string,
    id: string,
    syncState: SyncState,
    syncError?: string,
  ): Promise<Patient | null>;
  createPatient(clinicId: string, input: CreatePatientInput): Promise<Patient>;
  updatePatient(
    clinicId: string,
    id: string,
    patch: UpdatePatientInput,
  ): Promise<Patient | null>;
  /** Soft delete: sets deletedAt; the row stays in the store. */
  deletePatient(clinicId: string, id: string): Promise<boolean>;
  getAppointments(clinicId: string): Promise<Appointment[]>;
  addAppointment(
    clinicId: string,
    a: Omit<Appointment, "id" | "clinicId" | "createdAt" | "updatedAt">,
  ): Promise<Appointment>;
  updateAppointment(
    clinicId: string,
    id: string,
    patch: Partial<Appointment>,
  ): Promise<Appointment | null>;
  listPayments(clinicId: string): Promise<Payment[]>;
  addPayment(clinicId: string, input: CreatePaymentInput, recordedBy: string): Promise<Payment>;
  addAuditLog(input: CreateAuditLogInput): Promise<AuditLog>;
  close(): Promise<void>;
  /** Quick summary used for startup diagnostics (user/patient counts). */
  getCounts(): Promise<{ users: number; patients: number }>;
}

export function isPatientStatus(v: unknown): v is PatientStatus {
  return v === "active" || v === "completed" || v === "follow-up";
}

export function isAppointmentStatus(v: unknown): v is AppointmentStatus {
  return v === "scheduled" || v === "completed" || v === "cancelled";
}

export function isPlan(v: unknown): v is Plan {
  return v === "trial" || v === "basic";
}

export function isPlanStatus(v: unknown): v is PlanStatus {
  return v === "pending" || v === "active" || v === "past_due" || v === "cancelled";
}

export function isPaymentMethod(v: unknown): v is PaymentMethod {
  return v === "upi" || v === "bank";
}
