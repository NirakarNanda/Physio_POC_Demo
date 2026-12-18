// Developer (super-admin) service — the ONLY place that reads across
// tenants. Every function here takes an explicit `{ asAdmin: true }` flag
// plus the acting admin's email, and writes an audit log entry, so a
// cross-clinic read can never happen silently in shared code.
//
// Regular routes must never call these — they use the clinicId from the
// session and the scoped Db methods directly.

import type {
  Appointment,
  AuditAction,
  Clinic,
  CreatePaymentInput,
  Db,
  Patient,
  Payment,
} from "../types";
import { trialDaysLeft, isReadOnly } from "./plans";
import { istMonthKey } from "./dates";

export interface AdminContext {
  /** Explicit flag: this call intentionally bypasses session tenancy. */
  asAdmin: true;
  actorEmail: string;
}

function assertAdmin(ctx: AdminContext): void {
  if (ctx?.asAdmin !== true || !ctx.actorEmail) {
    throw new Error("admin service requires { asAdmin: true, actorEmail }");
  }
}

async function audit(
  db: Db,
  ctx: AdminContext,
  clinicId: string,
  action: AuditAction,
  entityType: string,
): Promise<void> {
  await db.addAuditLog({
    actorEmail: ctx.actorEmail,
    actorRole: "admin",
    clinicId,
    action,
    entityType,
    entityId: clinicId,
  });
}

export interface ClinicOverview {
  clinic: Clinic;
  patientCount: number;
  appointmentCount: number;
  monthRevenue: { total: number; count: number };
  trialDaysLeft: number | null;
  readOnly: boolean;
}

/** Full read-only snapshot of a clinic for the developer dashboard. */
export async function getClinicOverviewAsAdmin(
  db: Db,
  clinicId: string,
  ctx: AdminContext,
): Promise<ClinicOverview | null> {
  assertAdmin(ctx);
  const clinic = await db.getClinicById(clinicId);
  if (!clinic) return null;
  const [patients, appointments] = await Promise.all([
    db.getPatients(clinicId),
    db.getAppointments(clinicId),
  ]);
  // Collected revenue = completed visits only (IST month), matching
  // GET /api/appointments/revenue.
  const month = istMonthKey();
  const inMonth = appointments.filter((a) => a.date.startsWith(month) && a.status === "completed");
  const total = inMonth.reduce((sum, a) => sum + (Number.isFinite(a.fee) ? a.fee : 0), 0);
  await audit(db, ctx, clinicId, "admin.clinic.viewed", "clinic");
  return {
    clinic,
    patientCount: patients.length,
    appointmentCount: appointments.length,
    monthRevenue: { total, count: inMonth.length },
    trialDaysLeft: trialDaysLeft(clinic),
    readOnly: isReadOnly(clinic),
  };
}

/** All patients of a clinic (soft-deleted excluded), read-only. */
export async function listClinicPatientsAsAdmin(
  db: Db,
  clinicId: string,
  ctx: AdminContext,
): Promise<Patient[]> {
  assertAdmin(ctx);
  const patients = await db.getPatients(clinicId);
  await audit(db, ctx, clinicId, "admin.clinic.viewed", "patients");
  return patients;
}

/** All appointments of a clinic, read-only. */
export async function listClinicAppointmentsAsAdmin(
  db: Db,
  clinicId: string,
  ctx: AdminContext,
): Promise<Appointment[]> {
  assertAdmin(ctx);
  const appointments = await db.getAppointments(clinicId);
  await audit(db, ctx, clinicId, "admin.clinic.viewed", "appointments");
  return appointments;
}

/** Payment ledger of a clinic, newest first. */
export async function listClinicPaymentsAsAdmin(
  db: Db,
  clinicId: string,
  ctx: AdminContext,
): Promise<Payment[]> {
  assertAdmin(ctx);
  const payments = await db.listPayments(clinicId);
  await audit(db, ctx, clinicId, "admin.clinic.viewed", "payments");
  return payments;
}

/** Record a manual (UPI/bank) payment. Per DB_DESIGN.md §11 lifecycle, the
 *  payment activates (or renews) Basic: plan → "basic", planStatus →
 *  "active", subscriptionEndsAt = max(now, current end) + 30 days. */
export async function recordClinicPaymentAsAdmin(
  db: Db,
  clinicId: string,
  input: CreatePaymentInput,
  ctx: AdminContext,
): Promise<Payment> {
  assertAdmin(ctx);
  const clinic = await db.getClinicById(clinicId);
  if (!clinic) throw new Error("Clinic not found");
  const payment = await db.addPayment(clinicId, input, ctx.actorEmail);
  await db.addAuditLog({
    actorEmail: ctx.actorEmail,
    actorRole: "admin",
    clinicId,
    action: "payment.recorded",
    entityType: "payment",
    entityId: payment.id,
  });
  // Activate / renew Basic for 30 days from the later of now / current end.
  const now = new Date();
  const currentEnd = clinic.subscriptionEndsAt ? new Date(clinic.subscriptionEndsAt) : null;
  const base =
    currentEnd && !Number.isNaN(currentEnd.getTime()) && currentEnd.getTime() > now.getTime()
      ? currentEnd
      : now;
  const subscriptionEndsAt = new Date(base);
  subscriptionEndsAt.setDate(subscriptionEndsAt.getDate() + 30);
  await db.updateClinic(clinicId, {
    plan: "basic",
    planStatus: "active",
    subscriptionEndsAt: subscriptionEndsAt.toISOString(),
  });
  await db.addAuditLog({
    actorEmail: ctx.actorEmail,
    actorRole: "admin",
    clinicId,
    action: "plan.changed",
    entityType: "clinic",
    entityId: clinicId,
  });
  return payment;
}

/** Shared helper for approve / cancel / plan-change audit entries. */
export async function logAdminAction(
  db: Db,
  ctx: AdminContext,
  clinicId: string,
  action: AuditAction,
  entityType = "clinic",
  entityId: string = clinicId,
): Promise<void> {
  assertAdmin(ctx);
  await db.addAuditLog({
    actorEmail: ctx.actorEmail,
    actorRole: "admin",
    clinicId,
    action,
    entityType,
    entityId,
  });
}
