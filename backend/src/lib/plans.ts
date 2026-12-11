// Subscription rules — single source of truth for plans and gates.
//
// Decided 2026-12-11: only Trial (7 days, free, full features) and Basic
// (₹399/mo). No Pro tier, no per-feature gates between tiers — Basic has
// everything. The only gate is trial/plan expiry → read-only.

import type { Clinic } from "../types";

export const TRIAL_DAYS = 7;
export const TRIAL_PRICE_INR = 0;
export const BASIC_PRICE_INR = 399;
export const TRIAL_PATIENT_LIMIT = 50;
export const BASIC_PATIENT_LIMIT = 200;

export const PLAN_FEATURES: Record<Clinic["plan"], string[]> = {
  trial: [
    "patients",
    "appointments",
    "dashboard",
    "csv-export",
    "pt-report",
    "whatsapp-send",
    "sheets-sync",
    "public-booking",
    "clinic-branding",
  ],
  basic: [
    "patients",
    "appointments",
    "dashboard",
    "csv-export",
    "pt-report",
    "whatsapp-send",
    "sheets-sync",
    "public-booking",
    "clinic-branding",
  ],
};

/** Whole days of trial left (ceil). Null when no trial is running. */
export function trialDaysLeft(clinic: Clinic, now = new Date()): number | null {
  if (!clinic.trialEndsAt) return null;
  const ends = new Date(clinic.trialEndsAt);
  if (Number.isNaN(ends.getTime())) return null;
  return Math.ceil((ends.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

/** Demo clinic never expires — the public demo always works. */
export function isSubscriptionActive(clinic: Clinic, now = new Date()): boolean {
  if (clinic.isDemo) return true;
  if (clinic.planStatus !== "active") return false;
  if (clinic.plan === "basic") {
    if (!clinic.subscriptionEndsAt) return true; // activated, no end set yet
    const ends = new Date(clinic.subscriptionEndsAt);
    return !Number.isNaN(ends.getTime()) && ends.getTime() > now.getTime();
  }
  // trial: active only while the trial clock is running
  const days = trialDaysLeft(clinic, now);
  return days !== null && days > 0;
}

/**
 * Effective plan status (DB_DESIGN.md §11 lifecycle): a trial whose clock
 * ran out, or a Basic whose subscription ended, is `past_due` — even if the
 * stored row still says `active` (no cron job flips it). Callers that load
 * a clinic should persist the flip via syncPlanStatusIfNeeded().
 */
export function effectivePlanStatus(clinic: Clinic, now = new Date()): Clinic["planStatus"] {
  if (clinic.isDemo) return clinic.planStatus;
  if (clinic.planStatus !== "active") return clinic.planStatus;
  return isSubscriptionActive(clinic, now) ? "active" : "past_due";
}

/** Persist the lazy active → past_due flip when a trial/subscription expired.
 *  Returns the (possibly updated) clinic. No audit entry — it is derived
 *  state, not a human decision. */
export async function syncPlanStatusIfNeeded(
  db: import("../types").Db,
  clinic: Clinic,
  now = new Date(),
): Promise<Clinic> {
  const effective = effectivePlanStatus(clinic, now);
  if (effective === clinic.planStatus) return clinic;
  const updated = await db.updateClinic(clinic.id, { planStatus: effective });
  return updated ?? clinic;
}

/** True when the clinic may read but not write (expired trial / past due). */
export function isReadOnly(clinic: Clinic, now = new Date()): boolean {
  return !isSubscriptionActive(clinic, now);
}

export function patientLimit(clinic: Clinic): number {
  return clinic.plan === "basic" ? BASIC_PATIENT_LIMIT : TRIAL_PATIENT_LIMIT;
}
