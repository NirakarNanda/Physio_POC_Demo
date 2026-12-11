// Google Sheet registry client — talks to Nirakar's Apps Script web app
// (google-apps-script/Code.gs) at the APPS_SCRIPT_URL env.
//
// The sheet is the registry of record for clinics; the app DB is the source
// of truth for login. Every call here is best-effort: a missing/unset
// APPS_SCRIPT_URL or a failed request is logged and reported, never thrown
// — signup must never fail because Sheets did.

import type { Clinic } from "../types";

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
  return {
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
  };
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

/** Pull all registry rows from the sheet (for the admin registry-sync). */
export async function fetchRegistryRows(): Promise<RegistryRow[]> {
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
