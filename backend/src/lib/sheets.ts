// Google Sheet registry client — talks to Nirakar's Apps Script web app
// (google-apps-script/Code.gs) at the APPS_SCRIPT_URL env.
//
// The sheet is the registry of record for clinics; the app DB is the source
// of truth for login. Every call here is best-effort: a missing/unset
// APPS_SCRIPT_URL or a failed request is logged and reported, never thrown
// — signup must never fail because Sheets did.

import type { Clinic, Patient } from "../types";
import { serializeTreatments } from "./report";

const TIMEOUT_MS = 8000;

export interface RegistryRow {
  clinicId: string;
  clinicName: string;
  doctorName: string;
  email: string;
  phone: string;
  city: string;
  plan: string;
  trialEndsAt: string;
  status: string;
  createdAt: string;
  notes: string;
}

function appsScriptUrl(): string {
  return (process.env.APPS_SCRIPT_URL ?? "").trim();
}

/**
 * Neutralize spreadsheet formula injection: a cell value starting with
 * =, +, - or @ is executed as a formula by Google Sheets (a patient named
 * "=IMPORTDATA(...)" would run in Nirakar's sheet). Prefixing with an
 * apostrophe forces text. Applied to every free-text field we send.
 */
function sheetSafe(value: unknown): unknown {
  if (typeof value !== "string") return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function sheetSafeRecord<T extends Record<string, unknown>>(rec: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rec)) out[k] = sheetSafe(v);
  return out as T;
}

/** True when the registry is wired up (APPS_SCRIPT_URL set). */
export function isSheetsConfigured(): boolean {
  return appsScriptUrl().length > 0;
}

async function postJson(payload: Record<string, unknown>): Promise<unknown> {
  const url = appsScriptUrl();
  if (!url) {
    console.log("[sheets] APPS_SCRIPT_URL not set — skipping registry call");
    return null;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error(`[sheets] registry call failed: HTTP ${res.status}`);
      return null;
    }
    return await res.json().catch(() => null);
  } catch (err) {
    console.error("[sheets] registry call failed:", (err as Error).message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function rowPayload(clinic: Clinic): Record<string, unknown> {
  return sheetSafeRecord({
    clinicId: clinic.id,
    clinicName: clinic.name,
    doctorName: clinic.doctorName,
    email: clinic.email,
    phone: clinic.phone,
    city: clinic.city,
    plan: clinic.plan,
    trialEndsAt: clinic.trialEndsAt || "",
    status: clinic.planStatus,
    createdAt: clinic.createdAt,
    notes: "",
  });
}

/** Append a clinic row (status "pending" at signup). Returns the sheet row id, if any. */
export async function appendClinicRow(clinic: Clinic): Promise<{ ok: boolean; rowId?: string }> {
  const res = (await postJson({ action: "append", ...rowPayload(clinic) })) as {
    ok?: boolean;
    row?: number;
  } | null;
  if (res?.ok) {
    console.log(`[sheets] clinic row appended: ${clinic.id} (row ${res.row ?? "?"})`);
    return { ok: true, rowId: res.row !== undefined ? String(res.row) : undefined };
  }
  console.error(`[sheets] failed to append clinic row: ${clinic.id}`);
  return { ok: false };
}

/** Update an existing clinic row (status / plan / trialEndsAt). Matched by clinicId. */
export async function updateClinicRow(clinic: Clinic): Promise<{ ok: boolean }> {
  const res = (await postJson({ action: "update", ...rowPayload(clinic) })) as {
    ok?: boolean;
  } | null;
  if (res?.ok) {
    console.log(`[sheets] clinic row updated: ${clinic.id}`);
    return { ok: true };
  }
  console.error(`[sheets] failed to update clinic row: ${clinic.id}`);
  return { ok: false };
}

/** Pull all registry rows from the sheet (for the admin registry-sync). */export async function fetchRegistryRows(): Promise<RegistryRow[]> {
  const url = appsScriptUrl();
  if (!url) {
    console.log("[sheets] APPS_SCRIPT_URL not set — registry sync skipped");
    return [];
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${url}?action=list`, { signal: controller.signal });
    if (!res.ok) {
      console.error(`[sheets] registry list failed: HTTP ${res.status}`);
      return [];
    }
    const data = (await res.json().catch(() => null)) as { rows?: RegistryRow[] } | null;
    return Array.isArray(data?.rows) ? data.rows : [];
  } catch (err) {
    console.error("[sheets] registry list failed:", (err as Error).message);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Patient sync — one "Patients" sheet, upsert keyed on patientId.     */
/* Same best-effort contract as the registry: never throws, a missing   */
/* APPS_SCRIPT_URL is reported as skipped, failures return {ok:false}.  */
/* ------------------------------------------------------------------ */

export interface SheetSyncResult {
  ok: boolean;
  /** True when there is no Apps Script configured — treated as satisfied. */
  skipped?: boolean;
  error?: string;
}

function sheetResult(res: unknown, what: string): SheetSyncResult {
  const r = res as { ok?: boolean; error?: string } | null;
  if (r?.ok) return { ok: true };
  const error = r?.error ? `${what}: ${r.error}` : `${what} failed`;
  console.error(`[sheets] ${error}`);
  return { ok: false, error };
}

/** Push one patient (with PT report fields) to the Patients sheet. */
export async function pushPatientToSheet(
  clinic: Clinic,
  patient: Patient,
): Promise<SheetSyncResult> {
  if (!isSheetsConfigured()) return { ok: true, skipped: true };
  const report = patient.ptReport ?? {};
  const res = await postJson({
    action: "upsertPatient",
    patient: sheetSafeRecord({
      patientId: patient.id,
      clinicId: clinic.id,
      clinicName: clinic.name,
      patientName: patient.name,
      age: patient.age,
      phone: patient.phone,
      email: patient.email ?? "",
      treatment: patient.treatment,
      status: patient.status,
      nextVisit: patient.nextVisit,
      problem: patient.problem ?? "",
      notes: patient.notes ?? "",
      height: report.height ?? "",
      weight: report.weight ?? "",
      observation: report.observation ?? "",
      advice: report.advice ?? "",
      electrotherapy: serializeTreatments(report.electrotherapy),
      exerciseTherapy: serializeTreatments(report.exerciseTherapy),
      createdAt: patient.createdAt,
      updatedAt: patient.updatedAt,
      syncedAt: new Date().toISOString(),
    }),
  });
  return sheetResult(res, `patient sync ${patient.id}`);
}

/** Delete a patient's sheet row. "Row not found" counts as success
 *  (the script is idempotent), so retries are always safe. */
export async function deletePatientFromSheet(patientId: string): Promise<SheetSyncResult> {
  if (!isSheetsConfigured()) return { ok: true, skipped: true };
  const res = await postJson({ action: "deletePatient", patientId });
  return sheetResult(res, `patient delete ${patientId}`);
}
