// Google Sheets patient sync — server-side push.
//
// MoveWell is server-first (no offline IndexedDB): patients live in the
// backend DB, and this route pushes every PENDING/FAILED patient of the
// clinic to the "Patients" sheet via Apps Script. Soft-deleted PENDING
// rows propagate as sheet-row deletes.
//
// Degrades cleanly: when APPS_SCRIPT_URL is unset the route reports
// configured:false and never fails — signup and patient saves never depend
// on the sheet.

import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { getDb } from "../db";
import { sessionClinicId } from "../middleware/auth";
import { requireActiveSubscription } from "../middleware/plan";
import {
  deletePatientFromSheet,
  isSheetsConfigured,
  pushPatientToSheet,
} from "../lib/sheets";

export const syncRouter = Router();

// GET /api/sync/status -> counts for the sync badge + Sync Now button
syncRouter.get("/status", asyncHandler(async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const db = getDb();
  const [queue, live] = await Promise.all([
    db.listPatientsForSync(clinicId),
    db.getPatients(clinicId),
  ]);
  res.json({
    configured: isSheetsConfigured(),
    pending: queue.filter((p) => !p.deletedAt && p.syncState === "PENDING").length,
    failed: queue.filter((p) => p.syncState === "FAILED").length,
    synced: live.filter((p) => p.syncState === "SYNCED").length,
    total: live.length,
  });
}));

// POST /api/sync -> push every queued patient of this clinic to the sheet
syncRouter.post("/", requireActiveSubscription, asyncHandler(async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  if (!isSheetsConfigured()) {
    res.json({
      ok: true,
      configured: false,
      synced: 0,
      failed: 0,
      results: [],
      message:
        "Google Sheets is not connected — set APPS_SCRIPT_URL on the backend to enable patient sync.",
    });
    return;
  }
  const db = getDb();
  const clinic = await db.getClinicById(clinicId);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  const queue = await db.listPatientsForSync(clinicId);
  const results: Array<{ id: string; status: string; error?: string }> = [];
  let synced = 0;
  let failed = 0;
  for (const patient of queue) {
    const result = patient.deletedAt
      ? await deletePatientFromSheet(patient.id)
      : await pushPatientToSheet(clinic, patient);
    if (result.ok) {
      synced += 1;
      await db.setPatientSyncState(clinicId, patient.id, "SYNCED");
      results.push({ id: patient.id, status: "SYNCED" });
    } else {
      failed += 1;
      await db.setPatientSyncState(
        clinicId,
        patient.id,
        "FAILED",
        result.error ?? "Google Sheets sync failed",
      );
      results.push({ id: patient.id, status: "FAILED", error: result.error });
    }
  }
  res.json({ ok: true, configured: true, synced, failed, results });
}));
