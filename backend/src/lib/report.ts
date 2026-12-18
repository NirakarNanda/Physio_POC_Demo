// PT Report value cleaning — shared by the patients route and both repos.
// Same rules as HealingHere_POC's cleanTreatments / cleanReportValues:
// trim everything, drop blank treatment rows, never store junk.

import type { PtReportFields, TreatmentEntry } from "../types";

const MAX_ENTRIES = 30;

function asString(v: unknown, max = 2000): string {
  const s = typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  return s.slice(0, max);
}

/** Trim + drop blank rows so saved reports never carry empty entries. */
export function cleanTreatmentEntries(entries?: unknown): TreatmentEntry[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .slice(0, MAX_ENTRIES)
    .map((e) => {
      const row = (e ?? {}) as Record<string, unknown>;
      return {
        treatment: asString(row.treatment, 120),
        instructions: asString(row.instructions, 200),
      };
    })
    .filter((e) => e.treatment.length > 0);
}

/**
 * Normalize a client-supplied ptReport patch. Returns undefined when the
 * whole section is empty (so an empty report clears the stored one instead
 * of leaving an empty object behind).
 */
export function cleanPtReport(input?: unknown): PtReportFields | undefined {
  if (!input || typeof input !== "object") return undefined;
  const v = input as Record<string, unknown>;
  const electrotherapy = cleanTreatmentEntries(v.electrotherapy);
  const exerciseTherapy = cleanTreatmentEntries(v.exerciseTherapy);
  const cleaned: PtReportFields = {
    height: asString(v.height, 40) || undefined,
    weight: asString(v.weight, 40) || undefined,
    observation: asString(v.observation) || undefined,
    advice: asString(v.advice) || undefined,
    electrotherapy,
    exerciseTherapy,
  };
  const empty =
    !cleaned.height &&
    !cleaned.weight &&
    !cleaned.observation &&
    !cleaned.advice &&
    electrotherapy.length === 0 &&
    exerciseTherapy.length === 0;
  return empty ? undefined : cleaned;
}

/**
 * Tolerantly read a stored ptReport (including the earlier reserved shape:
 * height/weight as numbers, electrotherapy as plain string arrays).
 * Used by the repos when hydrating rows.
 */
export function normalizePtReport(raw?: unknown): PtReportFields | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const v = raw as Record<string, unknown>;
  const entries = (key: string): TreatmentEntry[] => {
    const list = v[key];
    if (!Array.isArray(list)) return [];
    return list
      .map((e) => {
        if (typeof e === "string") return { treatment: e.trim(), instructions: "" };
        const row = (e ?? {}) as Record<string, unknown>;
        return { treatment: asString(row.treatment), instructions: asString(row.instructions) };
      })
      .filter((e) => e.treatment.length > 0);
  };
  const electrotherapy = entries("electrotherapy");
  const exerciseTherapy = entries("exerciseTherapy");
  const cleaned: PtReportFields = {
    height: asString(v.height, 40) || undefined,
    weight: asString(v.weight, 40) || undefined,
    observation: asString(v.observation) || undefined,
    advice: asString(v.advice) || undefined,
    electrotherapy,
    exerciseTherapy,
  };
  const empty =
    !cleaned.height &&
    !cleaned.weight &&
    !cleaned.observation &&
    !cleaned.advice &&
    electrotherapy.length === 0 &&
    exerciseTherapy.length === 0;
  return empty ? undefined : cleaned;
}

/** "TENS (8 MIN); IFT" — readable one-line form used for Sheets + summaries. */
export function serializeTreatments(entries?: TreatmentEntry[] | null): string {
  return cleanTreatmentEntries(entries)
    .map((e) => (e.instructions ? `${e.treatment} (${e.instructions})` : e.treatment))
    .join("; ");
}
