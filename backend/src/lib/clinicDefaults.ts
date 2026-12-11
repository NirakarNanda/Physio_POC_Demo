// Default clinic settings for a newly created clinic.
// The treatment catalogue is the standard 10 physio treatments with the
// demo fees; each clinic can edit its own list later.

import type { ClinicSettings, TreatmentFee } from "../types";

export const DEFAULT_TREATMENTS: TreatmentFee[] = [
  { name: "Back & Spine Care", fee: 600 },
  { name: "Sports Injury Rehab", fee: 800 },
  { name: "Neck & Shoulder Pain", fee: 600 },
  { name: "Post-Surgical Rehab", fee: 900 },
  { name: "Neurological Rehab", fee: 1000 },
  { name: "Geriatric Mobility Care", fee: 700 },
  { name: "General Physiotherapy", fee: 500 },
  { name: "Joint Mobilization", fee: 550 },
  { name: "Dry Needling", fee: 750 },
  { name: "Posture Correction", fee: 500 },
];

export const DEFAULT_WORKING_HOURS: Record<string, string> = {
  mon: "09:00–18:00",
  tue: "09:00–18:00",
  wed: "09:00–18:00",
  thu: "09:00–18:00",
  fri: "09:00–18:00",
  sat: "09:00–18:00",
  sun: "Closed",
};

export function defaultClinicSettings(): ClinicSettings {
  return {
    defaultFee: 500,
    treatments: DEFAULT_TREATMENTS.map((t) => ({ ...t })),
    workingHours: { ...DEFAULT_WORKING_HOURS },
    branding: {},
  };
}

/** Lowercase URL slug from a clinic name, e.g. "Shanti Physio" → "shanti-physio". */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "clinic";
}
