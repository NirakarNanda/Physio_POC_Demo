import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import { Router } from "express";
import { getDb } from "../db";
import { normalizeIndianPhone } from "../lib/phones";
import { requireRole, sessionClinicId } from "../middleware/auth";
import type { Clinic, ClinicSettings, TreatmentFee } from "../types";

export const clinicsRouter = Router();

function publicUser(user: Record<string, unknown>): Record<string, unknown> {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function publicClinic(clinic: Clinic): Record<string, unknown> {
  return {
    id: clinic.id,
    name: clinic.name,
    slug: clinic.slug,
    doctorName: clinic.doctorName,
    email: clinic.email,
    phone: clinic.phone,
    city: clinic.city,
    state: clinic.state,
    address: clinic.address,
    registrationNo: clinic.registrationNo,
    plan: clinic.plan,
    planStatus: clinic.planStatus,
    trialEndsAt: clinic.trialEndsAt,
    subscriptionEndsAt: clinic.subscriptionEndsAt,
    settings: clinic.settings,
    sheetRowId: clinic.sheetRowId,
    isDemo: clinic.isDemo,
    createdAt: clinic.createdAt,
    updatedAt: clinic.updatedAt,
  };
}

// GET /api/clinics/me -> 200 {clinic} — the signed-in clinic's own profile.
clinicsRouter.get("/me", async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const clinic = await getDb().getClinicById(clinicId);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  res.json({ clinic: publicClinic(clinic) });
});

function validTreatments(v: unknown): TreatmentFee[] | null {
  if (!Array.isArray(v)) return null;
  const out: TreatmentFee[] = [];
  for (const t of v) {
    const row = t as Record<string, unknown>;
    if (typeof row?.name !== "string" || !row.name.trim()) return null;
    const fee = Number(row.fee);
    if (!Number.isFinite(fee) || fee < 0 || !Number.isInteger(fee)) return null;
    out.push({ name: row.name.trim(), fee });
  }
  return out;
}

// PATCH /api/clinics/me {name?, doctorName?, phone?, city?, state?, address?,
//   registrationNo?, defaultFee?, settings?{treatments?, workingHours?,
//   branding?, googleReviewUrl?}} -> 200 {clinic}
// Plan / status / trial fields are NOT editable here — only via the admin API.
// Owner only (assistants cannot change clinic settings).
clinicsRouter.patch("/me", requireRole("owner"), async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const db = getDb();
  const clinic = await db.getClinicById(clinicId);
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  const settings: ClinicSettings = JSON.parse(JSON.stringify(clinic.settings)) as ClinicSettings;

  const str = (field: string, max = 200): string | null => {
    if (body[field] === undefined) return null;
    if (typeof body[field] !== "string") return "__invalid__";
    return body[field].trim().slice(0, max);
  };

  // Required-when-present fields: name, doctorName, city.
  for (const field of ["name", "doctorName", "city"]) {
    const v = str(field);
    if (v === "__invalid__" || v === "") {
      res.status(400).json({ ok: false, message: `${field} must be a non-empty string` });
      return;
    }
    if (v !== null) patch[field] = v;
  }
  // Optional fields: empty string clears them.
  for (const field of ["state", "address", "registrationNo"]) {
    const v = str(field);
    if (v === "__invalid__") {
      res.status(400).json({ ok: false, message: `${field} must be a string` });
      return;
    }
    if (v !== null) patch[field] = v === "" ? undefined : v;
  }
  if (body.phone !== undefined) {
    if (typeof body.phone !== "string") {
      res.status(400).json({ ok: false, message: "phone must be a string" });
      return;
    }
    const phone = normalizeIndianPhone(body.phone);
    if (!phone) {
      res.status(400).json({ ok: false, message: "Enter a valid 10-digit Indian mobile number" });
      return;
    }
    patch.phone = phone;
  }
  // Default fee lives in settings.defaultFee.
  if (body.defaultFee !== undefined) {
    const fee = Number(body.defaultFee);
    if (!Number.isFinite(fee) || fee < 0 || !Number.isInteger(fee)) {
      res.status(400).json({ ok: false, message: "defaultFee must be a non-negative integer (₹)" });
      return;
    }
    settings.defaultFee = fee;
  }
  if (body.settings !== undefined) {
    const s = body.settings as Record<string, unknown>;
    if (typeof s !== "object" || s === null || Array.isArray(s)) {
      res.status(400).json({ ok: false, message: "settings must be an object" });
      return;
    }
    if (s.treatments !== undefined) {
      const t = validTreatments(s.treatments);
      if (!t) {
        res.status(400).json({ ok: false, message: "settings.treatments must be [{name, fee}] with integer ₹ fees" });
        return;
      }
      settings.treatments = t;
    }
    if (s.workingHours !== undefined) {
      if (typeof s.workingHours !== "object" || s.workingHours === null || Array.isArray(s.workingHours)) {
        res.status(400).json({ ok: false, message: "settings.workingHours must be an object" });
        return;
      }
      settings.workingHours = s.workingHours as Record<string, string>;
    }
    if (s.branding !== undefined) {
      const b = s.branding as Record<string, unknown>;
      if (typeof b !== "object" || b === null || Array.isArray(b)) {
        res.status(400).json({ ok: false, message: "settings.branding must be an object" });
        return;
      }
      settings.branding = {
        logoUrl: typeof b.logoUrl === "string" ? b.logoUrl : undefined,
        primaryColor: typeof b.primaryColor === "string" ? b.primaryColor : undefined,
      };
    }
    if (s.googleReviewUrl !== undefined) {
      if (typeof s.googleReviewUrl !== "string") {
        res.status(400).json({ ok: false, message: "settings.googleReviewUrl must be a string" });
        return;
      }
      settings.googleReviewUrl = s.googleReviewUrl.trim() || undefined;
    }
  }
  patch.settings = settings;
  const updated = await db.updateClinic(clinicId, patch as never);
  if (!updated) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  res.json({ clinic: publicClinic(updated) });
});

// ── Team (owner only) ──────────────────────────────────────────────────

// GET /api/clinics/users -> 200 {users:[{id, name, email, phone, role, createdAt}]}
// Password hashes are never returned.
clinicsRouter.get("/users", requireRole("owner"), async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const users = await getDb().listUsers(clinicId);
  res.json({ users: users.map((u) => publicUser(u as unknown as Record<string, unknown>)) });
});

// POST /api/clinics/users {name, email, password, phone?} -> 201 {user}
// Adds an assistant to this clinic. Only role "assistant" can be created
// here — the owner is created at signup. 409 on duplicate email.
clinicsRouter.post("/users", requireRole("owner"), async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const phoneRaw = typeof body.phone === "string" ? body.phone.trim() : "";
  const role = typeof body.role === "string" ? body.role : "assistant";
  if (!name) {
    res.status(400).json({ ok: false, message: "Assistant name is required" });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ ok: false, message: "Enter a valid email address" });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ ok: false, message: "Password must be at least 8 characters" });
    return;
  }
  if (role !== "assistant") {
    res.status(400).json({ ok: false, message: "Only assistants can be added here" });
    return;
  }
  let phone = "";
  if (phoneRaw) {
    const normalized = normalizeIndianPhone(phoneRaw);
    if (!normalized) {
      res.status(400).json({ ok: false, message: "Enter a valid 10-digit Indian mobile number" });
      return;
    }
    phone = normalized;
  }
  const db = getDb();
  if (await db.getUserByEmail(email)) {
    res.status(409).json({ ok: false, message: "A user with this email already exists" });
    return;
  }
  const now = new Date().toISOString();
  try {
    const user = await db.createUser({
      id: randomUUID(),
      clinicId,
      name,
      email,
      phone,
      passwordHash: await bcrypt.hash(password, 10),
      role: "assistant",
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ user: publicUser(user as unknown as Record<string, unknown>) });
  } catch (err) {
    if ((err as Error & { code?: string }).code === "DUPLICATE_EMAIL") {
      res.status(409).json({ ok: false, message: "A user with this email already exists" });
      return;
    }
    console.error("[clinics] add assistant failed:", (err as Error).message);
    res.status(500).json({ ok: false, message: "Could not add assistant — please try again" });
  }
});
