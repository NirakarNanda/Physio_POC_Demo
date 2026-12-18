import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { getDb } from "../db";
import { requireAdmin } from "../middleware/admin";
import {
  fetchRegistryRows,
  isSheetsConfigured,
  appendClinicRow,
  updateClinicRow,
} from "../lib/sheets";
import {
  getClinicOverviewAsAdmin,
  listClinicAppointmentsAsAdmin,
  listClinicPatientsAsAdmin,
  listClinicPaymentsAsAdmin,
  logAdminAction,
  recordClinicPaymentAsAdmin,
} from "../lib/adminService";
import { isPaymentMethod, isPlan, isPlanStatus, type Clinic } from "../types";
import { TRIAL_DAYS } from "../lib/plans";
import { sendApprovalEmail } from "../lib/mailer";

export const adminRouter = Router();

// All admin routes: dedicated developer session only (POST /api/admin/login).
// A clinic session — however allow-listed — is NOT admin anymore.
adminRouter.use(requireAdmin);

function adminCtx(req: Express.Request): { asAdmin: true; actorEmail: string } {
  const session = req.session as unknown as { admin?: { email?: string } };
  return { asAdmin: true, actorEmail: session.admin?.email ?? "unknown" };
}

function trialEndsAtFromNow(): string {
  const d = new Date();
  d.setDate(d.getDate() + TRIAL_DAYS);
  return d.toISOString();
}

async function mirrorToSheet(clinic: Parameters<typeof updateClinicRow>[0]): Promise<void> {
  if (!isSheetsConfigured()) return;
  await updateClinicRow(clinic);
}

/** Approval email — best-effort, never blocks the approval itself. */
async function emailApproval(clinic: Clinic): Promise<void> {
  try {
    await sendApprovalEmail({
      to: clinic.email,
      clinicName: clinic.name,
      doctorName: clinic.doctorName,
      trialEndsAt: clinic.trialEndsAt,
    });
  } catch (err) {
    console.error("[admin] approval email failed (approval unaffected):", (err as Error).message);
  }
}

/** Owner email-verification state for the dashboard (non-blocking flag —
 *  shown so Nirakar can see it before approving). */
async function ownerEmailVerified(clinic: Clinic): Promise<boolean> {
  const owner = await getDb().getUserByEmail(clinic.email);
  return owner?.emailVerified === true;
}

// GET /api/admin/clinics -> 200 {clinics:[{...clinic, patientCount, sheetStatus, ownerEmailVerified}]}
// Pending clinics first, then newest.
adminRouter.get("/clinics", asyncHandler(async (_req, res) => {
  const db = getDb();
  const clinics = await db.listClinics();
  const withCounts = await Promise.all(
    clinics.map(async (c) => ({
      ...c,
      patientCount: await db.countPatients(c.id),
      sheetStatus: c.sheetRowId ? "synced" : "not synced",
      ownerEmailVerified: await ownerEmailVerified(c),
    })),
  );
  withCounts.sort((a, b) => {
    const rank = (s: string) => (s === "pending" ? 0 : 1);
    return rank(a.planStatus) - rank(b.planStatus) || b.createdAt.localeCompare(a.createdAt);
  });
  res.json({ clinics: withCounts });
}));

// GET /api/admin/clinics/:id -> 200 {clinic:{...clinic, patientCount, sheetStatus}}
adminRouter.get("/clinics/:id", asyncHandler(async (req, res) => {
  const db = getDb();
  const clinic = await db.getClinicById(req.params.id);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  res.json({
    clinic: {
      ...clinic,
      patientCount: await db.countPatients(clinic.id),
      sheetStatus: clinic.sheetRowId ? "synced" : "not synced",
      ownerEmailVerified: await ownerEmailVerified(clinic),
    },
  });
}));

// GET /api/admin/clinics/:id/overview -> full read-only snapshot (counts +
// month revenue). Audit-logged (admin.clinic.viewed).
adminRouter.get("/clinics/:id/overview", asyncHandler(async (req, res) => {
  const overview = await getClinicOverviewAsAdmin(
    getDb(),
    req.params.id,
    adminCtx(req),
  );
  if (!overview) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  res.json({ overview });
}));

// GET /api/admin/clinics/:id/patients -> 200 {patients} (read-only, audit-logged)
adminRouter.get("/clinics/:id/patients", asyncHandler(async (req, res) => {
  const clinic = await getDb().getClinicById(req.params.id);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  const patients = await listClinicPatientsAsAdmin(getDb(), req.params.id, adminCtx(req));
  res.json({ patients });
}));

// GET /api/admin/clinics/:id/appointments -> 200 {appointments} (read-only, audit-logged)
adminRouter.get("/clinics/:id/appointments", asyncHandler(async (req, res) => {
  const clinic = await getDb().getClinicById(req.params.id);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  const appointments = await listClinicAppointmentsAsAdmin(getDb(), req.params.id, adminCtx(req));
  res.json({ appointments });
}));

// GET /api/admin/clinics/:id/payments -> 200 {payments} (audit-logged)
adminRouter.get("/clinics/:id/payments", asyncHandler(async (req, res) => {
  const clinic = await getDb().getClinicById(req.params.id);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  const payments = await listClinicPaymentsAsAdmin(getDb(), req.params.id, adminCtx(req));
  res.json({ payments });
}));

// POST /api/admin/clinics/:id/payments {amount, method, reference?, paidAt?, notes?}
// -> 201 {payment, clinic} — records a manual UPI/bank payment and activates
// (or renews) Basic for 30 days (DB_DESIGN.md §11 lifecycle).
adminRouter.post("/clinics/:id/payments", asyncHandler(async (req, res) => {
  const db = getDb();
  const clinic = await db.getClinicById(req.params.id);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000 || !Number.isInteger(amount)) {
    res.status(400).json({ ok: false, message: "amount must be a positive integer (₹, max ₹10,00,000)" });
    return;
  }
  if (!isPaymentMethod(body.method)) {
    res.status(400).json({ ok: false, message: "method must be upi|bank" });
    return;
  }
  const paidAtRaw = typeof body.paidAt === "string" ? body.paidAt : "";
  const paidAtParsed = paidAtRaw ? Date.parse(paidAtRaw) : NaN;
  // Reject future-dated payments (typo guard) — a payment cannot be
  // recorded before it happens.
  if (!Number.isNaN(paidAtParsed) && paidAtParsed > Date.now() + 24 * 60 * 60 * 1000) {
    res.status(400).json({ ok: false, message: "paidAt cannot be in the future" });
    return;
  }
  const paidAt = !Number.isNaN(paidAtParsed)
    ? new Date(paidAtParsed).toISOString()
    : new Date().toISOString();
  const payment = await recordClinicPaymentAsAdmin(
    db,
    clinic.id,
    {
      amount,
      method: body.method,
      reference: typeof body.reference === "string" ? body.reference.trim().slice(0, 120) : undefined,
      paidAt,
      notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : undefined,
    },
    adminCtx(req),
  );
  const updated = await db.getClinicById(clinic.id);
  res.status(201).json({ payment, clinic: updated });
}));

// POST /api/admin/clinics/:id/approve -> 200 {clinic}
// Sets planStatus active and STARTS the 7-day trial (trialEndsAt = now + 7d).
// Only a PENDING clinic can be approved: re-approving a past_due/cancelled
// clinic would gift a fresh free trial / resurrect a cancelled account —
// reactivation goes through record-payment instead.
adminRouter.post("/clinics/:id/approve", asyncHandler(async (req, res) => {
  const db = getDb();
  const clinic = await db.getClinicById(req.params.id);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  if (clinic.planStatus !== "pending") {
    res.status(400).json({
      ok: false,
      message: `Clinic is ${clinic.planStatus} — only a pending clinic can be approved. Record a payment to reactivate.`,
    });
    return;
  }
  const updated = await db.updateClinic(clinic.id, {
    planStatus: "active",
    trialEndsAt: trialEndsAtFromNow(),
  });
  if (!updated) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  await logAdminAction(db, adminCtx(req), clinic.id, "clinic.approved");
  // Mirror the approval back to the sheet (best-effort).
  await mirrorToSheet(updated);
  // Tell the clinic — no more silent onboarding (best-effort).
  await emailApproval(updated);
  res.json({ clinic: updated });
}));

// POST /api/admin/clinics/:id/cancel -> 200 {clinic}
// Login stays refused for cancelled clinics.
adminRouter.post("/clinics/:id/cancel", asyncHandler(async (req, res) => {
  const db = getDb();
  const clinic = await db.getClinicById(req.params.id);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  if (clinic.planStatus === "cancelled") {
    res.status(400).json({ ok: false, message: "Clinic is already cancelled" });
    return;
  }
  const updated = await db.updateClinic(clinic.id, { planStatus: "cancelled" });
  if (!updated) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  await logAdminAction(db, adminCtx(req), clinic.id, "clinic.cancelled");
  await mirrorToSheet(updated);
  res.json({ clinic: updated });
}));

// POST /api/admin/registry-sync -> 200 {updated, pushed, errors[]}
// Pulls Nirakar's sheet edits into the app (approving in the sheet starts
// the trial the same way approving in the dashboard does) and pushes any
// clinic rows that never made it to the sheet. POST, not GET: it mutates
// state (approvals, emails) and a GET would be triggerable cross-site via
// a top-level navigation carrying the admin cookie.
adminRouter.post("/registry-sync", asyncHandler(async (req, res) => {
  const db = getDb();
  const ctx = adminCtx(req);
  const rows = await fetchRegistryRows();
  const byId = new Map(rows.map((r) => [r.clinicId, r]));
  const clinics = await db.listClinics();
  let updated = 0;
  let pushed = 0;
  const errors: string[] = [];

  for (const clinic of clinics) {
    const row = byId.get(clinic.id);
    if (!row) {
      // Clinic never reached the sheet (signup-time write failed) — push it now.
      const result = await appendClinicRow(clinic);
      if (result.ok) {
        pushed++;
        if (result.rowId) await db.updateClinic(clinic.id, { sheetRowId: result.rowId });
      } else {
        errors.push(`Could not push ${clinic.name} (${clinic.id}) to the sheet`);
      }
      continue;
    }
    // Mirror sheet status back into the app.
    const patch: Partial<typeof clinic> = {};
    if (isPlanStatus(row.status) && row.status !== clinic.planStatus) {
      // A cancelled clinic is never resurrected from the sheet — that
      // would reactivate it with an expired trial clock. Reactivation
      // goes through record-payment.
      if (!(clinic.planStatus === "cancelled" && row.status === "active")) {
        patch.planStatus = row.status;
        // Sheet approval starts the trial, exactly like dashboard approval.
        if (row.status === "active" && clinic.planStatus === "pending") {
          patch.trialEndsAt = trialEndsAtFromNow();
        }
      }
    }
    if (isPlan(row.plan) && row.plan !== clinic.plan) {
      patch.plan = row.plan;
    }
    if (Object.keys(patch).length > 0) {
      const updatedClinic = await db.updateClinic(clinic.id, patch);
      updated++;
      if (patch.planStatus === "active") {
        await logAdminAction(db, ctx, clinic.id, "clinic.approved");
        // Sheet approval notifies the clinic exactly like dashboard approval.
        if (updatedClinic && clinic.planStatus === "pending") {
          await emailApproval(updatedClinic);
        }
      } else if (patch.plan) {
        await logAdminAction(db, ctx, clinic.id, "plan.changed");
      }
    }
  }

  await logAdminAction(db, ctx, "", "registry.synced", "registry", "registry-sync");

  res.json({
    ok: true,
    sheetRows: rows.length,
    clinics: clinics.length,
    updated,
    pushed,
    errors,
    sheetsConfigured: isSheetsConfigured(),
  });
}));
