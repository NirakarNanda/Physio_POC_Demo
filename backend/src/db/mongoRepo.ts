import mongoose, { Schema, model, models } from "mongoose";
import { randomUUID } from "crypto";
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

// MongoDB-backed implementation. Used when MONGODB_URI is set and reachable.
// Every record query is scoped by clinicId — tenancy comes from the session.
// Schema: DB_DESIGN.md (6 collections, compound indexes, soft deletes).

const treatmentFeeSchema = new Schema(
  {
    name: { type: String, required: true },
    fee: { type: Number, required: true },
  },
  { _id: false },
);

const clinicSettingsSchema = new Schema(
  {
    defaultFee: { type: Number, required: true, default: 500 },
    treatments: { type: [treatmentFeeSchema], default: [] },
    workingHours: { type: Schema.Types.Mixed, default: {} },
    branding: {
      logoUrl: { type: String },
      primaryColor: { type: String },
      _id: false,
    },
    googleReviewUrl: { type: String },
  },
  { _id: false },
);

const clinicSchema = new Schema<Clinic>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    slug: { type: String, lowercase: true, trim: true },
    doctorName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String },
    address: { type: String },
    registrationNo: { type: String },
    plan: { type: String, enum: ["trial", "basic"], required: true },
    planStatus: { type: String, enum: ["pending", "active", "past_due", "cancelled"], required: true },
    trialEndsAt: { type: String, default: "" },
    subscriptionEndsAt: { type: String },
    settings: { type: clinicSettingsSchema, required: true },
    sheetRowId: { type: String },
    isDemo: { type: Boolean, default: false },
    trialWarningSentAt: { type: String },
    trialExpiredEmailSentAt: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false },
);
clinicSchema.index({ slug: 1 }, { unique: true, sparse: true });
clinicSchema.index({ planStatus: 1, createdAt: -1 });

const userSchema = new Schema<User>(
  {
    id: { type: String, required: true, unique: true },
    clinicId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, default: "" },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["owner", "assistant", "doctor"], required: true, default: "owner" },
    emailVerified: { type: Boolean, default: false },
    // SHA-256 hashes of single-use tokens (raw tokens are never stored).
    emailVerifyTokenHash: { type: String },
    emailVerifyExpiresAt: { type: String },
    passwordResetTokenHash: { type: String },
    passwordResetExpiresAt: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false },
);
userSchema.index({ clinicId: 1, email: 1 });
userSchema.index({ clinicId: 1, role: 1 });
userSchema.index({ passwordResetTokenHash: 1 }, { sparse: true });
userSchema.index({ emailVerifyTokenHash: 1 }, { sparse: true });

const treatmentEntrySchema = new Schema(
  {
    treatment: { type: String, required: true },
    instructions: { type: String, default: "" },
  },
  { _id: false },
);

/** PT Report — HealingHere_POC model: free-text height/weight, treatment
 *  entries with per-treatment instructions. Pain score lives in
 *  `observation` via a chip; duration/reps are instructions. */
const ptReportSchema = new Schema(
  {
    height: { type: String },
    weight: { type: String },
    observation: { type: String },
    advice: { type: String },
    electrotherapy: { type: [treatmentEntrySchema], default: undefined },
    exerciseTherapy: { type: [treatmentEntrySchema], default: undefined },
  },
  { _id: false },
);

const patientSchema = new Schema<Patient>(
  {
    id: { type: String, required: true, unique: true },
    clinicId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    age: { type: Number, required: true },
    phone: { type: String, required: true },
    email: { type: String },
    treatment: { type: String, required: true },
    status: { type: String, enum: ["active", "completed", "follow-up"], required: true },
    nextVisit: { type: String, required: true },
    problem: { type: String, default: "" },
    notes: { type: String, default: "" },
    ptReport: { type: ptReportSchema },
    syncState: { type: String, enum: ["PENDING", "SYNCED", "FAILED"], required: true, default: "PENDING" },
    syncError: { type: String },
    deletedAt: { type: String },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false },
);
patientSchema.index({ clinicId: 1, createdAt: -1 });
patientSchema.index({ clinicId: 1, phone: 1 });
patientSchema.index({ clinicId: 1, status: 1 });

const appointmentSchema = new Schema<Appointment>(
  {
    id: { type: String, required: true, unique: true },
    clinicId: { type: String, required: true, index: true },
    patientId: { type: String, required: true },
    patientName: { type: String, required: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
    treatment: { type: String, required: true },
    fee: { type: Number, required: true },
    status: { type: String, enum: ["scheduled", "completed", "cancelled"], required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false },
);
appointmentSchema.index({ clinicId: 1, date: 1 });
appointmentSchema.index({ clinicId: 1, patientId: 1 });

const paymentSchema = new Schema<Payment>(
  {
    id: { type: String, required: true, unique: true },
    clinicId: { type: String, required: true, index: true },
    amount: { type: Number, required: true },
    method: { type: String, enum: ["upi", "bank"], required: true },
    reference: { type: String },
    paidAt: { type: String, required: true },
    recordedBy: { type: String, required: true },
    notes: { type: String },
    createdAt: { type: String, required: true },
  },
  { versionKey: false },
);
paymentSchema.index({ clinicId: 1, paidAt: -1 });

const auditLogSchema = new Schema<AuditLog>(
  {
    id: { type: String, required: true, unique: true },
    actorEmail: { type: String, required: true },
    actorRole: { type: String, enum: ["admin", "doctor"], required: true },
    clinicId: { type: String },
    action: { type: String, required: true },
    entityType: { type: String },
    entityId: { type: String },
    createdAt: { type: String, required: true },
  },
  { versionKey: false },
);
auditLogSchema.index({ clinicId: 1, createdAt: -1 });
auditLogSchema.index({ actorEmail: 1, createdAt: -1 });

const ClinicModel: mongoose.Model<Clinic> =
  (models.Clinic as mongoose.Model<Clinic> | undefined) ?? model<Clinic>("Clinic", clinicSchema);
const UserModel: mongoose.Model<User> =
  (models.User as mongoose.Model<User> | undefined) ?? model<User>("User", userSchema);
const PatientModel: mongoose.Model<Patient> =
  (models.Patient as mongoose.Model<Patient> | undefined) ?? model<Patient>("Patient", patientSchema);
const AppointmentModel: mongoose.Model<Appointment> =
  (models.Appointment as mongoose.Model<Appointment> | undefined) ??
  model<Appointment>("Appointment", appointmentSchema);
const PaymentModel: mongoose.Model<Payment> =
  (models.Payment as mongoose.Model<Payment> | undefined) ?? model<Payment>("Payment", paymentSchema);
const AuditLogModel: mongoose.Model<AuditLog> =
  (models.AuditLog as mongoose.Model<AuditLog> | undefined) ??
  model<AuditLog>("AuditLog", auditLogSchema);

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

function toClinic(doc: unknown): Clinic {
  const d = doc as Record<string, unknown>;
  const createdAt = String(d.createdAt ?? nowIso());
  return {
    id: String(d.id),
    name: String(d.name),
    slug: String(d.slug ?? ""),
    doctorName: String(d.doctorName),
    email: String(d.email),
    phone: String(d.phone),
    city: String(d.city),
    state: d.state ? String(d.state) : undefined,
    address: d.address ? String(d.address) : undefined,
    registrationNo: d.registrationNo ? String(d.registrationNo) : undefined,
    plan: d.plan === "basic" ? "basic" : "trial",
    planStatus: (d.planStatus as Clinic["planStatus"]) ?? "pending",
    trialEndsAt: String(d.trialEndsAt ?? ""),
    subscriptionEndsAt: d.subscriptionEndsAt ? String(d.subscriptionEndsAt) : undefined,
    settings: toSettings(d.settings),
    sheetRowId: d.sheetRowId ? String(d.sheetRowId) : undefined,
    isDemo: d.isDemo === true,
    trialWarningSentAt: d.trialWarningSentAt ? String(d.trialWarningSentAt) : undefined,
    trialExpiredEmailSentAt: d.trialExpiredEmailSentAt
      ? String(d.trialExpiredEmailSentAt)
      : undefined,
    createdAt,
    updatedAt: String(d.updatedAt ?? createdAt),
  };
}

function toUser(doc: unknown): User {
  const d = doc as Record<string, unknown>;
  const createdAt = String(d.createdAt ?? nowIso());
  return {
    id: String(d.id ?? randomUUID()),
    clinicId: String(d.clinicId ?? DEMO_CLINIC_ID),
    name: String(d.name),
    email: String(d.email),
    phone: String(d.phone ?? ""),
    passwordHash: String(d.passwordHash),
    role: (d.role as User["role"]) ?? "owner",
    emailVerified: d.emailVerified === true,
    emailVerifyTokenHash: d.emailVerifyTokenHash ? String(d.emailVerifyTokenHash) : undefined,
    emailVerifyExpiresAt: d.emailVerifyExpiresAt ? String(d.emailVerifyExpiresAt) : undefined,
    passwordResetTokenHash: d.passwordResetTokenHash
      ? String(d.passwordResetTokenHash)
      : undefined,
    passwordResetExpiresAt: d.passwordResetExpiresAt
      ? String(d.passwordResetExpiresAt)
      : undefined,
    createdAt,
    updatedAt: String(d.updatedAt ?? createdAt),
  };
}

function toPatient(doc: unknown): Patient {
  const d = doc as Record<string, unknown>;
  const createdAt = String(d.createdAt ?? nowIso());
  return {
    id: String(d.id),
    clinicId: String(d.clinicId ?? DEMO_CLINIC_ID),
    name: String(d.name),
    age: Number(d.age),
    phone: String(d.phone),
    email: d.email ? String(d.email) : undefined,
    treatment: String(d.treatment),
    status: (d.status as Patient["status"]) ?? "active",
    nextVisit: String(d.nextVisit),
    problem: d.problem ? String(d.problem) : undefined,
    notes: String(d.notes ?? ""),
    ptReport: normalizePtReport(d.ptReport),
    syncState: (d.syncState as Patient["syncState"]) ?? "PENDING",
    syncError: d.syncError ? String(d.syncError) : undefined,
    deletedAt: d.deletedAt ? String(d.deletedAt) : undefined,
    createdAt,
    updatedAt: String(d.updatedAt ?? createdAt),
  };
}

function toAppointment(doc: unknown): Appointment {
  const d = doc as Record<string, unknown>;
  const status =
    d.status === "completed" || d.status === "cancelled" ? d.status : "scheduled";
  const createdAt = String(d.createdAt ?? nowIso());
  return {
    id: String(d.id),
    clinicId: String(d.clinicId ?? DEMO_CLINIC_ID),
    patientId: String(d.patientId),
    patientName: String(d.patientName),
    date: String(d.date),
    time: String(d.time),
    treatment: String(d.treatment ?? "General Checkup"),
    fee: Number(d.fee ?? 0),
    status,
    createdAt,
    updatedAt: String(d.updatedAt ?? createdAt),
  };
}

function toPayment(doc: unknown): Payment {
  const d = doc as Record<string, unknown>;
  return {
    id: String(d.id),
    clinicId: String(d.clinicId),
    amount: Number(d.amount),
    method: (d.method as Payment["method"]) ?? "upi",
    reference: d.reference ? String(d.reference) : undefined,
    paidAt: String(d.paidAt),
    recordedBy: String(d.recordedBy),
    notes: d.notes ? String(d.notes) : undefined,
    createdAt: String(d.createdAt),
  };
}

/** Soft-deleted patients are invisible to every read. */
const NOT_DELETED = { deletedAt: { $exists: false } } as const;

export class MongoDb implements Db {
  readonly mode = "mongo" as const;

  constructor(private uri: string) {}

  async connect(): Promise<void> {
    await mongoose.connect(this.uri, { serverSelectionTimeoutMS: 5000 });
  }

  // ── Clinics ──────────────────────────────────────────────────────────

  async getClinicById(id: string): Promise<Clinic | null> {
    const doc = await ClinicModel.findOne({ id }).lean();
    return doc ? toClinic(doc) : null;
  }

  async getClinicByEmail(email: string): Promise<Clinic | null> {
    const doc = await ClinicModel.findOne({ email: email.toLowerCase() }).lean();
    return doc ? toClinic(doc) : null;
  }

  async getClinicBySlug(slug: string): Promise<Clinic | null> {
    if (!slug) return null;
    const doc = await ClinicModel.findOne({ slug: slug.toLowerCase() }).lean();
    return doc ? toClinic(doc) : null;
  }

  async listClinics(): Promise<Clinic[]> {
    const docs = await ClinicModel.find({}).lean();
    return docs.map(toClinic).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createClinic(input: CreateClinicInput): Promise<Clinic> {
    const now = nowIso();
    const clinic: Clinic = {
      id: input.id ?? randomUUID(),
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
    try {
      await new ClinicModel(clinic).save();
    } catch (err) {
      // Unique email/slug race (concurrent signups): tag it so callers can
      // answer 409 instead of 500.
      if ((err as { code?: number }).code === 11000) {
        const dup = new Error("A clinic with this email already exists") as Error & {
          code: string;
        };
        dup.code = "DUPLICATE_EMAIL";
        throw dup;
      }
      throw err;
    }
    return clinic;
  }

  async updateClinic(id: string, patch: UpdateClinicInput): Promise<Clinic | null> {
    const set: Record<string, unknown> = { ...patch, updatedAt: nowIso() };
    if (typeof set.phone === "string") set.phone = storePhone(set.phone);
    if (typeof set.slug === "string") set.slug = set.slug.toLowerCase();
    const doc = await ClinicModel.findOneAndUpdate({ id }, { $set: set }, { new: true }).lean();
    return doc ? toClinic(doc) : null;
  }

  async deleteClinic(id: string): Promise<boolean> {
    const res = await ClinicModel.deleteOne({ id });
    return res.deletedCount > 0;
  }

  // ── Users (clinic login) ─────────────────────────────────────────────

  async getUserByEmail(email: string): Promise<User | null> {
    const doc = await UserModel.findOne({ email: email.toLowerCase() }).lean();
    if (!doc) return null;
    return toUser(doc);
  }

  async createUser(user: User): Promise<User> {
    const existing = await UserModel.findOne({ email: user.email.toLowerCase() }).lean();
    if (existing) {
      const err = new Error("A user with this email already exists") as Error & { code: string };
      err.code = "DUPLICATE_EMAIL";
      throw err;
    }
    try {
      await new UserModel(user).save();
    } catch (err) {
      // Lost the check-then-insert race: the unique email index fired.
      if ((err as { code?: number }).code === 11000) {
        const dup = new Error("A user with this email already exists") as Error & {
          code: string;
        };
        dup.code = "DUPLICATE_EMAIL";
        throw dup;
      }
      throw err;
    }
    return user;
  }

  async upsertUser(user: User): Promise<User> {
    const now = nowIso();
    const set: Record<string, unknown> = {
      id: user.id,
      clinicId: user.clinicId,
      name: user.name,
      email: user.email.toLowerCase(),
      phone: storePhone(user.phone ?? ""),
      passwordHash: user.passwordHash,
      role: user.role ?? "owner",
      updatedAt: now,
    };
    // Only touch verification state when the caller carries it (seed /
    // first-launch set it true; change-password spreads the stored user).
    if (user.emailVerified !== undefined) set.emailVerified = user.emailVerified;
    await UserModel.updateOne(
      { email: user.email.toLowerCase() },
      {
        $set: set,
        $setOnInsert: { createdAt: user.createdAt || now },
      },
      { upsert: true },
    );
    return { ...user, updatedAt: now };
  }

  async updateUser(id: string, patch: UpdateUserInput): Promise<User | null> {
    // `undefined` in the patch means "clear this field" (token redemption).
    const set: Record<string, unknown> = { updatedAt: nowIso() };
    const unset: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) unset[key] = "";
      else set[key] = value;
    }
    const update: Record<string, unknown> = { $set: set };
    if (Object.keys(unset).length > 0) update.$unset = unset;
    const doc = await UserModel.findOneAndUpdate({ id }, update, { new: true }).lean();
    return doc ? toUser(doc) : null;
  }

  async getUserByPasswordResetTokenHash(hash: string): Promise<User | null> {
    if (!hash) return null;
    const doc = await UserModel.findOne({ passwordResetTokenHash: hash }).lean();
    return doc ? toUser(doc) : null;
  }

  async getUserByEmailVerifyTokenHash(hash: string): Promise<User | null> {
    if (!hash) return null;
    const doc = await UserModel.findOne({ emailVerifyTokenHash: hash }).lean();
    return doc ? toUser(doc) : null;
  }

  async listUsers(clinicId: string): Promise<User[]> {
    const docs = await UserModel.find({ clinicId }).sort({ createdAt: 1 }).lean();
    return docs.map(toUser);
  }

  async deleteUser(clinicId: string, id: string): Promise<boolean> {
    const res = await UserModel.deleteOne({ clinicId, id });
    return res.deletedCount > 0;
  }

  // ── Patients (clinic-scoped, soft-deleted excluded) ──────────────────

  async getPatients(clinicId: string): Promise<Patient[]> {
    const docs = await PatientModel.find({ clinicId, ...NOT_DELETED })
      .sort({ createdAt: -1 })
      .lean();
    return docs.map(toPatient);
  }

  async countPatients(clinicId: string): Promise<number> {
    return PatientModel.countDocuments({ clinicId, ...NOT_DELETED });
  }

  async getPatientById(clinicId: string, id: string): Promise<Patient | null> {
    const doc = await PatientModel.findOne({ clinicId, id, ...NOT_DELETED }).lean();
    return doc ? toPatient(doc) : null;
  }

  async listPatientsForSync(clinicId: string): Promise<Patient[]> {
    // Live PENDING/FAILED rows, plus soft-deleted PENDING/FAILED rows
    // (their deletion still has to reach the sheet).
    const docs = await PatientModel.find({
      clinicId,
      syncState: { $in: ["PENDING", "FAILED"] },
    })
      .sort({ updatedAt: 1 })
      .lean();
    return docs.map(toPatient);
  }

  async setPatientSyncState(
    clinicId: string,
    id: string,
    syncState: Patient["syncState"],
    syncError?: string,
  ): Promise<Patient | null> {
    // No NOT_DELETED filter: a soft-deleted row's delete-propagation
    // success is recorded here too.
    const set: Record<string, unknown> = { syncState, updatedAt: nowIso() };
    const unset: Record<string, unknown> = {};
    if (syncError) set.syncError = syncError;
    else unset.syncError = "";
    const update: Record<string, unknown> = { $set: set };
    if (Object.keys(unset).length > 0) update.$unset = unset;
    const doc = await PatientModel.findOneAndUpdate({ clinicId, id }, update, {
      new: true,
    }).lean();
    return doc ? toPatient(doc) : null;
  }

  async createPatient(clinicId: string, input: CreatePatientInput): Promise<Patient> {
    const now = nowIso();
    const doc = new PatientModel({
      id: randomUUID(),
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
    });
    await doc.save();
    return toPatient(doc.toObject());
  }

  async updatePatient(
    clinicId: string,
    id: string,
    patch: UpdatePatientInput,
  ): Promise<Patient | null> {
    const set: Record<string, unknown> = { ...patch, updatedAt: nowIso() };
    const unset: Record<string, unknown> = { syncError: "" };
    if (typeof set.phone === "string") set.phone = storePhone(set.phone);
    if (typeof set.nextVisit === "string") set.nextVisit = toVisitDate(set.nextVisit);
    if ("ptReport" in patch) {
      // An empty report clears the stored one (cleanPtReport → undefined).
      const cleaned = cleanPtReport(patch.ptReport);
      if (cleaned === undefined) {
        delete set.ptReport;
        unset.ptReport = "";
      } else {
        set.ptReport = cleaned;
      }
    }
    if (set.problem === "") {
      delete set.problem;
      unset.problem = "";
    }
    // Clearing the email arrives as undefined — $set:undefined is not a
    // clear, so route it to $unset like problem/ptReport.
    if ("email" in patch && !set.email) {
      delete set.email;
      unset.email = "";
    }
    // Any data edit re-queues the record for the sheet sync.
    set.syncState = "PENDING";
    const doc = await PatientModel.findOneAndUpdate(
      { clinicId, id, ...NOT_DELETED },
      { $set: set, $unset: unset },
      { new: true },
    ).lean();
    return doc ? toPatient(doc) : null;
  }

  async deletePatient(clinicId: string, id: string): Promise<boolean> {
    // Soft delete — the row stays, deletedAt marks it gone. It stays
    // PENDING so the next sync deletes its sheet row too.
    const doc = await PatientModel.findOneAndUpdate(
      { clinicId, id, ...NOT_DELETED },
      { $set: { deletedAt: nowIso(), updatedAt: nowIso(), syncState: "PENDING" } },
      { new: true },
    ).lean();
    return doc !== null;
  }

  // ── Appointments (clinic-scoped) ─────────────────────────────────────

  async getAppointments(clinicId: string): Promise<Appointment[]> {
    const docs = await AppointmentModel.find({ clinicId }).lean();
    return docs
      .map(toAppointment)
      .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }

  async addAppointment(
    clinicId: string,
    a: Omit<Appointment, "id" | "clinicId" | "createdAt" | "updatedAt">,
  ): Promise<Appointment> {
    const now = nowIso();
    const doc = new AppointmentModel({
      ...a,
      clinicId,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    });
    await doc.save();
    return toAppointment(doc.toObject());
  }

  async updateAppointment(
    clinicId: string,
    id: string,
    patch: Partial<Appointment>,
  ): Promise<Appointment | null> {
    const doc = await AppointmentModel.findOneAndUpdate(
      { clinicId, id },
      { $set: { ...patch, updatedAt: nowIso() } },
      { new: true },
    ).lean();
    return doc ? toAppointment(doc) : null;
  }

  // ── Payments ─────────────────────────────────────────────────────────

  async listPayments(clinicId: string): Promise<Payment[]> {
    const docs = await PaymentModel.find({ clinicId }).sort({ paidAt: -1 }).lean();
    return docs.map(toPayment);
  }

  async addPayment(
    clinicId: string,
    input: CreatePaymentInput,
    recordedBy: string,
  ): Promise<Payment> {
    const doc = new PaymentModel({
      id: randomUUID(),
      clinicId,
      amount: Math.round(input.amount),
      method: input.method,
      reference: input.reference || undefined,
      paidAt: input.paidAt,
      recordedBy,
      notes: input.notes || undefined,
      createdAt: nowIso(),
    });
    await doc.save();
    return toPayment(doc.toObject());
  }

  // ── Audit logs ───────────────────────────────────────────────────────

  async addAuditLog(input: CreateAuditLogInput): Promise<AuditLog> {
    const entry: AuditLog = {
      id: randomUUID(),
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      clinicId: input.clinicId || undefined,
      action: input.action,
      entityType: input.entityType || undefined,
      entityId: input.entityId || undefined,
      createdAt: nowIso(),
    };
    await new AuditLogModel(entry).save();
    return entry;
  }

  async getCounts(): Promise<{ users: number; patients: number }> {
    const [users, patients] = await Promise.all([
      UserModel.countDocuments(),
      PatientModel.countDocuments({ ...NOT_DELETED }),
    ]);
    return { users, patients };
  }

  async close(): Promise<void> {
    await mongoose.disconnect();
  }
}
