export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

export type PatientStatus = "active" | "completed" | "follow-up";

/** One row of a PT management plan (electrotherapy or exercise therapy). */
export interface TreatmentEntry {
  treatment: string;
  /** Duration / dosage / notes, e.g. "8 min" or "3 sets × 10 reps". */
  instructions: string;
}

/** PT report fields (HealingHere model): free-text height/weight, treatment
 *  entries with per-treatment instructions. Pain score lives in
 *  `observation` via a chip; duration/reps are instructions. */
export interface PtReportFields {
  height?: string;
  weight?: string;
  observation?: string;
  advice?: string;
  electrotherapy?: TreatmentEntry[];
  exerciseTherapy?: TreatmentEntry[];
}

export type SyncState = "PENDING" | "SYNCED" | "FAILED";

export interface Patient {
  id: string;
  name: string;
  age: number;
  phone: string;
  email?: string;
  treatment: string;
  status: PatientStatus;
  nextVisit: string;
  /** Chief complaint — the PROBLEM section of the PT report. */
  problem?: string;
  notes?: string;
  ptReport?: PtReportFields;
  syncState?: SyncState;
  syncError?: string;
  updatedAt?: string;
  createdAt: string;
}

export interface Appointment {
  id: string;
  patientName: string;
  time: string;
  treatment: string;
  status: string;
  fee: number;
  date?: string;
  patientId?: string;
}

export interface NewAppointment {
  patientId?: string;
  patientName?: string;
  date: string; // yyyy-mm-dd
  time: string; // HH:MM
  treatment?: string;
  fee?: number;
}

export interface RevenueSummary {
  total: number;
  count: number;
}

export interface User {
  name: string;
  email: string;
  role: "owner" | "assistant" | "doctor";
}

export type Plan = "trial" | "basic";
export type PlanStatus = "pending" | "active" | "past_due" | "cancelled";

export interface ClinicSummary {
  id: string;
  name: string;
  plan: Plan;
  planStatus: PlanStatus;
  trialDaysLeft: number | null;
  readOnly: boolean;
  defaultFee: number;
  isDemo: boolean;
}

export interface TreatmentFee {
  name: string;
  fee: number;
}

export interface Clinic {
  id: string;
  name: string;
  slug: string;
  doctorName: string;
  email: string;
  phone: string;
  city: string;
  state?: string;
  address?: string;
  registrationNo?: string;
  plan: Plan;
  planStatus: PlanStatus;
  trialEndsAt: string;
  subscriptionEndsAt?: string;
  settings: {
    defaultFee: number;
    treatments: TreatmentFee[];
    workingHours: Record<string, string>;
    branding: { logoUrl?: string; primaryColor?: string };
    googleReviewUrl?: string;
  };
  sheetRowId?: string;
  isDemo?: boolean;
  trialWarningSentAt?: string;
  trialExpiredEmailSentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "owner" | "assistant" | "doctor";
  createdAt: string;
}

export interface AdminClinic extends Clinic {
  patientCount: number;
  sheetStatus: "synced" | "not synced";
  /** Owner email confirmed via verification link (non-blocking flag). */
  ownerEmailVerified: boolean;
}

export interface ClinicOverview {
  clinic: Clinic;
  patientCount: number;
  appointmentCount: number;
  monthRevenue: { total: number; count: number };
  trialDaysLeft: number | null;
  readOnly: boolean;
}

export interface Payment {
  id: string;
  clinicId: string;
  amount: number;
  method: "upi" | "bank";
  reference?: string;
  paidAt: string;
  recordedBy: string;
  notes?: string;
  createdAt: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    // Never spin forever on a hung backend. Generous: Sheets sync of a
    // large patient list legitimately takes a while.
    signal: init?.signal ?? AbortSignal.timeout(120_000),
  });
  if (res.status === 204) return {} as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (data as { message?: string }).message ??
      `Request failed (${res.status})`;
    const err = new Error(msg) as Error & { status: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ ok: boolean; user: User; clinic: ClinicSummary }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  signup: (payload: {
    clinicName: string;
    doctorName: string;
    email: string;
    phone: string;
    city: string;
    password: string;
  }) =>
    request<{ ok: boolean; message: string; clinic: { id: string; name: string; planStatus: string } }>(
      "/api/auth/signup",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  me: () =>
    request<{ ok: boolean; user: User; clinic: ClinicSummary | null }>("/api/auth/me"),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  // Account recovery — forgot always succeeds (no account enumeration).
  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    }),
  verifyEmail: (token: string) =>
    request<{ ok: boolean; message: string }>(
      `/api/auth/verify-email?token=${encodeURIComponent(token)}`,
    ),

  getMyClinic: () => request<{ clinic: Clinic }>("/api/clinics/me"),
  updateMyClinic: (payload: Record<string, unknown>) =>
    request<{ clinic: Clinic }>("/api/clinics/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listUsers: () => request<{ users: ClinicUser[] }>("/api/clinics/users"),
  createUser: (payload: { name: string; email: string; password: string; phone?: string }) =>
    request<{ user: ClinicUser }>("/api/clinics/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteUser: (id: string) =>
    request<{ ok: boolean }>(`/api/clinics/users/${id}`, { method: "DELETE" }),

  adminLogin: (email: string, password: string) =>
    request<{ ok: boolean; email: string }>("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  adminLogout: () => request<{ ok: boolean }>("/api/admin/logout", { method: "POST" }),
  adminMe: () =>
    request<{ ok: boolean; admin: { email: string } }>("/api/admin/me"),

  listAdminClinics: () => request<{ clinics: AdminClinic[] }>("/api/admin/clinics"),
  getAdminClinic: (id: string) => request<{ clinic: AdminClinic }>(`/api/admin/clinics/${id}`),
  getAdminOverview: (id: string) =>
    request<{ overview: ClinicOverview }>(`/api/admin/clinics/${id}/overview`),
  getAdminPatients: (id: string) =>
    request<{ patients: Patient[] }>(`/api/admin/clinics/${id}/patients`),
  getAdminAppointments: (id: string) =>
    request<{ appointments: Appointment[] }>(`/api/admin/clinics/${id}/appointments`),
  getAdminPayments: (id: string) =>
    request<{ payments: Payment[] }>(`/api/admin/clinics/${id}/payments`),
  approveClinic: (id: string) =>
    request<{ clinic: Clinic }>(`/api/admin/clinics/${id}/approve`, { method: "POST" }),
  cancelClinic: (id: string) =>
    request<{ clinic: Clinic }>(`/api/admin/clinics/${id}/cancel`, { method: "POST" }),
  recordPayment: (id: string, payload: { amount: number; method: "upi" | "bank"; reference?: string; paidAt?: string; notes?: string }) =>
    request<{ payment: Payment; clinic: Clinic }>(`/api/admin/clinics/${id}/payments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  registrySync: () =>
    request<{ ok: boolean; sheetRows: number; clinics: number; updated: number; pushed: number; errors: string[]; sheetsConfigured: boolean }>(
      "/api/admin/registry-sync",
      { method: "POST" },
    ),

  listPatients: (search = "", status = "") => {
    const q = new URLSearchParams();
    if (search) q.set("search", search);
    if (status) q.set("status", status);
    const qs = q.toString();
    return request<{ patients: Patient[] }>(
      `/api/patients${qs ? `?${qs}` : ""}`,
    );
  },
  createPatient: (payload: Partial<Patient>) =>
    request<{ patient: Patient }>("/api/patients", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePatient: (id: string, payload: Partial<Patient>) =>
    request<{ patient: Patient }>(`/api/patients/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deletePatient: (id: string) =>
    request<{ ok: boolean }>(`/api/patients/${id}`, { method: "DELETE" }),
  getPatientReport: (id: string) =>
    request<{ patient: Patient; clinic: Clinic }>(`/api/patients/${id}/report`),

  getSyncStatus: () =>
    request<{
      configured: boolean;
      pending: number;
      failed: number;
      synced: number;
      total: number;
    }>("/api/sync/status"),
  syncNow: () =>
    request<{
      ok: boolean;
      configured: boolean;
      synced: number;
      failed: number;
      message?: string;
      results: Array<{ id: string; status: string; error?: string }>;
    }>("/api/sync", { method: "POST" }),

  listPublicClinics: () =>
    request<{
      clinics: Array<{
        id: string;
        slug: string;
        name: string;
        city: string;
        treatments: TreatmentFee[];
        defaultFee: number;
      }>;
    }>("/api/public/clinics"),
  bookVisit: (payload: {
    clinic?: string;
    clinicId?: string;
    slug?: string;
    name: string;
    phone: string;
    email?: string;
    date: string;
    time?: string;
    treatment?: string;
    problem?: string;
    message?: string;
  }) =>
    request<{
      ok: boolean;
      appointment: Appointment;
      emailSent: boolean;
      mailConfigured: boolean;
    }>("/api/public/book", { method: "POST", body: JSON.stringify(payload) }),

  todayAppointments: () =>
    request<{ appointments: Appointment[] }>("/api/appointments/today"),
  listAppointments: (from = "", to = "") => {
    const q = new URLSearchParams();
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    const qs = q.toString();
    return request<{ appointments: Appointment[] }>(
      `/api/appointments${qs ? `?${qs}` : ""}`,
    );
  },
  createAppointment: (payload: NewAppointment) =>
    request<{ appointment: Appointment }>("/api/appointments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAppointment: (id: string, payload: { status: string }) =>
    request<{ appointment: Appointment }>(`/api/appointments/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  monthRevenue: (month = "") =>
    request<RevenueSummary>(
      `/api/appointments/revenue${month ? `?month=${encodeURIComponent(month)}` : ""}`,
    ),
};

export const TREATMENTS = [
  "Back & Spine Care",
  "Sports Injury Rehab",
  "Neck & Shoulder Pain",
  "Post-Surgical Rehab",
  "Neurological Rehab",
  "Geriatric Mobility Care",
  "General Physiotherapy",
  "Joint Mobilization",
  "Dry Needling",
  "Posture Correction",
];

export const STATUSES: PatientStatus[] = ["active", "completed", "follow-up"];

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function toDateInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}
