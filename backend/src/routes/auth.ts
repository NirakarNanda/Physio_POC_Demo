import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import { Router } from "express";
import { SESSION_COOKIE_NAME } from "../config";
import { getDb } from "../db";
import { isAdminEmail } from "../middleware/admin";
import { requireAuth, type SessionUser } from "../middleware/auth";
import { appendClinicRow } from "../lib/sheets";
import { isReadOnly, syncPlanStatusIfNeeded, trialDaysLeft } from "../lib/plans";
import { normalizeIndianPhone } from "../lib/phones";
import { slugify } from "../lib/clinicDefaults";
import type { Clinic } from "../types";

export const authRouter = Router();

/** Public clinic summary returned by /me (and after login). */
export interface ClinicSummary {
  id: string;
  name: string;
  plan: Clinic["plan"];
  planStatus: Clinic["planStatus"];
  trialDaysLeft: number | null;
  readOnly: boolean;
  defaultFee: number;
  isDemo: boolean;
}

export function clinicSummary(clinic: Clinic): ClinicSummary {
  return {
    id: clinic.id,
    name: clinic.name,
    plan: clinic.plan,
    planStatus: clinic.planStatus,
    trialDaysLeft: trialDaysLeft(clinic),
    readOnly: isReadOnly(clinic),
    defaultFee: clinic.settings.defaultFee,
    isDemo: clinic.isDemo === true,
  };
}

// Non-sensitive troubleshooting hint included in login 401s outside
// production. Never leaks credentials — just points at the seed step.
function loginHint(): { hint?: string } {
  if (process.env.NODE_ENV === "production") return {};
  return { hint: "seed the demo account with `npm run seed` (from the backend folder) and restart the server" };
}

function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

/** Unique slug for the clinic (future public booking URL /book/<slug>). */
async function uniqueSlug(name: string): Promise<string> {
  const db = getDb();
  const base = slugify(name);
  let slug = base;
  let n = 2;
  while (await db.getClinicBySlug(slug)) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

// POST /api/auth/signup {clinicName, doctorName, email, phone, city, password}
// -> 201 {ok:true, clinic:{id,name,planStatus}} — NO auto-login, NO trial yet.
// The clinic is created "pending"; Nirakar approves it (developer dashboard
// or sheet), which starts the 7-day trial. 409 on duplicate email.
authRouter.post("/signup", async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const clinicName = typeof body.clinicName === "string" ? body.clinicName.trim() : "";
  const doctorName = typeof body.doctorName === "string" ? body.doctorName.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phoneRaw = typeof body.phone === "string" ? body.phone.trim() : "";
  const city = typeof body.city === "string" ? body.city.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!clinicName) {
    res.status(400).json({ ok: false, message: "Clinic name is required" });
    return;
  }
  if (!doctorName) {
    res.status(400).json({ ok: false, message: "Doctor name is required" });
    return;
  }
  if (!isEmail(email)) {
    res.status(400).json({ ok: false, message: "Enter a valid email address" });
    return;
  }
  const phone = normalizeIndianPhone(phoneRaw);
  if (!phone) {
    res.status(400).json({ ok: false, message: "Enter a valid 10-digit Indian mobile number" });
    return;
  }
  if (!city) {
    res.status(400).json({ ok: false, message: "City is required" });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ ok: false, message: "Password must be at least 8 characters" });
    return;
  }

  const db = getDb();
  // Email is globally unique — one login per clinic owner.
  const [existingUser, existingClinic] = await Promise.all([
    db.getUserByEmail(email),
    db.getClinicByEmail(email),
  ]);
  if (existingUser || existingClinic) {
    res.status(409).json({ ok: false, message: "An account with this email already exists — try signing in instead" });
    return;
  }

  // Ordered creates with compensating delete: clinic first, then doctor.
  let clinic: Clinic | null = null;
  try {
    clinic = await db.createClinic({
      name: clinicName,
      slug: await uniqueSlug(clinicName),
      doctorName,
      email,
      phone,
      city,
      state: typeof body.state === "string" ? body.state.trim() : undefined,
      address: typeof body.address === "string" ? body.address.trim() : undefined,
      registrationNo:
        typeof body.registrationNo === "string" ? body.registrationNo.trim() : undefined,
    });
    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date().toISOString();
    await db.createUser({
      id: randomUUID(),
      clinicId: clinic.id,
      name: doctorName,
      email,
      phone,
      passwordHash,
      role: "owner",
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    // Roll back the clinic so a half-created signup can't block a retry.
    if (clinic) {
      try {
        await db.deleteClinic(clinic.id);
      } catch {
        /* best effort — the orphan is visible in the admin list */
      }
    }
    console.error("[auth] signup failed:", (err as Error).message);
    res.status(500).json({ ok: false, message: "Signup failed — please try again" });
    return;
  }

  // Registry row — best-effort, never blocks signup.
  const sheet = await appendClinicRow(clinic);
  if (sheet.ok && sheet.rowId) {
    await db.updateClinic(clinic.id, { sheetRowId: sheet.rowId });
  }

  res.status(201).json({
    ok: true,
    message:
      "Registration received — your clinic is awaiting approval. We'll activate your 7-day free trial once approved.",
    clinic: { id: clinic.id, name: clinic.name, planStatus: clinic.planStatus },
  });
});

// POST /api/auth/login {email, password} -> 200 {ok:true, user, clinic} or 401/403
// Approval gate: clinics with planStatus "pending" or "cancelled" cannot log in.
authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ ok: false, message: "email and password are required" });
    return;
  }
  const db = getDb();
  // Trim the email: protects against copy-paste trailing-space typos.
  const user = await db.getUserByEmail(email.trim());
  if (!user) {
    res.status(401).json({ ok: false, message: "Invalid email or password", ...loginHint() });
    return;
  }
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) {
    res.status(401).json({ ok: false, message: "Invalid email or password", ...loginHint() });
    return;
  }
  const clinic = await db.getClinicById(user.clinicId);
  if (!clinic) {
    res.status(403).json({ ok: false, message: "Clinic not found — please contact support" });
    return;
  }
  // Lazy lifecycle flip: an expired trial / subscription becomes past_due
  // (DB_DESIGN.md §11) — the stored row catches up on next login.
  const current = await syncPlanStatusIfNeeded(db, clinic);
  if (current.planStatus === "pending") {
    res.status(403).json({
      ok: false,
      message:
        "Your clinic is awaiting approval — Nirakar reviews every registration before activating the 7-day free trial.",
    });
    return;
  }
  if (current.planStatus === "cancelled") {
    res.status(403).json({
      ok: false,
      message: "This clinic's subscription has been cancelled — please contact support.",
    });
    return;
  }
  const sessionUser: SessionUser = {
    name: user.name,
    email: user.email,
    userId: user.id,
    clinicId: user.clinicId,
    role: user.role,
  };
  req.session.user = sessionUser;
  res.json({
    ok: true,
    user: { name: sessionUser.name, email: sessionUser.email, role: sessionUser.role },
    clinic: clinicSummary(current),
  });
});

// GET /api/auth/me -> 200 {ok:true, user, clinic, isAdmin} when session valid, 401 otherwise
authRouter.get("/me", async (req, res) => {
  const user = req.session.user;
  if (!user?.email) {
    res.status(401).json({ ok: false, message: "Not authenticated" });
    return;
  }
  const clinic = user.clinicId ? await getDb().getClinicById(user.clinicId) : null;
  const current = clinic ? await syncPlanStatusIfNeeded(getDb(), clinic) : null;
  res.json({
    ok: true,
    user: { name: user.name, email: user.email, role: user.role },
    clinic: current ? clinicSummary(current) : null,
    isAdmin: isAdminEmail(user.email),
  });
});

// POST /api/auth/change-password {currentPassword, newPassword} -> 200 {ok:true}
// Requires a valid session. Verifies the current password before replacing it.
authRouter.post("/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    res.status(400).json({ ok: false, message: "currentPassword and newPassword are required" });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ ok: false, message: "New password must be at least 8 characters" });
    return;
  }
  if (newPassword === currentPassword) {
    res.status(400).json({ ok: false, message: "New password must be different from the current one" });
    return;
  }
  const email = (req.session as unknown as { user?: { email?: string } }).user?.email;
  const db = getDb();
  const user = email ? await db.getUserByEmail(email) : null;
  if (!user) {
    res.status(401).json({ ok: false, message: "Not authenticated" });
    return;
  }
  const match = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!match) {
    res.status(401).json({ ok: false, message: "Current password is incorrect" });
    return;
  }
  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.upsertUser({ ...user, passwordHash });
  res.json({ ok: true });
});

// POST /api/auth/logout -> 200 {ok:true} (destroys session)
authRouter.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      res.status(500).json({ ok: false, message: "Failed to log out" });
      return;
    }
    res.clearCookie(SESSION_COOKIE_NAME);
    res.json({ ok: true });
  });
});
