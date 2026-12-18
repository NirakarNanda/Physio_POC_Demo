import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { SESSION_COOKIE_NAME } from "../config";
import { getDb } from "../db";
import { requireAuth, type SessionUser } from "../middleware/auth";
import { appendClinicRow } from "../lib/sheets";
import {
  sendPasswordResetEmail,
  sendSignupConfirmationEmail,
  sendVerificationEmail,
} from "../lib/mailer";
import { destroySessionsForUser, regenerateSession } from "../lib/sessionStore";
import {
  EMAIL_VERIFY_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  hashToken,
  isExpired,
  newToken,
  tokenExpiry,
} from "../lib/tokens";
import { isReadOnly, syncPlanStatusIfNeeded, trialDaysLeft } from "../lib/plans";
import { normalizeIndianPhone } from "../lib/phones";
import { slugify } from "../lib/clinicDefaults";
import type { Clinic } from "../types";

export const authRouter = Router();

// Account-recovery endpoints are public — rate-limit per IP so they can't
// be used to spam inboxes or grind tokens.
const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    ok: false,
    message: "Too many attempts — please wait a few minutes and try again.",
  },
});

// Login brute-force guard: only FAILED attempts count, so a busy clinic
// behind one NAT IP is never locked out by successful sign-ins.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  // Key by IP + account: brute-forcing one clinic's email must not lock
  // every other clinic sharing the same network (clinic Wi-Fi NAT) out.
  keyGenerator: (req) => {
    const email =
      typeof (req.body as { email?: unknown })?.email === "string"
        ? (req.body as { email: string }).email.trim().toLowerCase()
        : "";
    return `${ipKeyGenerator(req.ip ?? "")}:${email}`;
  },
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    ok: false,
    message: "Too many failed sign-in attempts — please wait a few minutes and try again.",
  },
});

// Signup spam guard (each signup also sends two emails + a sheet row).
const signupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    ok: false,
    message: "Too many registration attempts — please wait a few minutes and try again.",
  },
});

// Precomputed bcrypt hash compared against when the email is unknown, so
// "no such account" costs the same time as "wrong password" (no timing
// oracle for account enumeration).
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("movewell-timing-equalizer", 10);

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
authRouter.post("/signup", signupLimiter, asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const clinicName = typeof body.clinicName === "string" ? body.clinicName.trim().slice(0, 120) : "";
  const doctorName = typeof body.doctorName === "string" ? body.doctorName.trim().slice(0, 120) : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 254) : "";
  const phoneRaw = typeof body.phone === "string" ? body.phone.trim().slice(0, 20) : "";
  const city = typeof body.city === "string" ? body.city.trim().slice(0, 80) : "";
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
  if (password.length < 8 || password.length > 256) {
    res.status(400).json({ ok: false, message: "Password must be 8–256 characters" });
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
      state: typeof body.state === "string" ? body.state.trim().slice(0, 80) : undefined,
      address: typeof body.address === "string" ? body.address.trim().slice(0, 300) : undefined,
      registrationNo:
        typeof body.registrationNo === "string" ? body.registrationNo.trim().slice(0, 60) : undefined,
    });
    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date().toISOString();
    // Email verification token (hash stored, raw token emailed). Login and
    // approval never depend on it — it is shown in the developer dashboard.
    const verifyToken = newToken();
    await db.createUser({
      id: randomUUID(),
      clinicId: clinic.id,
      name: doctorName,
      email,
      phone,
      passwordHash,
      role: "owner",
      emailVerified: false,
      emailVerifyTokenHash: hashToken(verifyToken),
      emailVerifyExpiresAt: tokenExpiry(EMAIL_VERIFY_TTL_MS),
      createdAt: now,
      updatedAt: now,
    });

    // Onboarding emails — best-effort, never fail signup (mailer never
    // throws; with MAIL_* unset the verify link is logged server-side).
    // Wrapped anyway: a mail hiccup must not roll back a registration.
    try {
      const emailBase = { to: email, clinicName: clinic.name, doctorName };
      await sendSignupConfirmationEmail(emailBase);
      await sendVerificationEmail({ ...emailBase, token: verifyToken });
    } catch (err) {
      console.error("[auth] onboarding email failed (signup unaffected):", (err as Error).message);
    }
  } catch (err) {
    // Roll back the clinic so a half-created signup can't block a retry.
    if (clinic) {
      try {
        await db.deleteClinic(clinic.id);
      } catch {
        /* best effort — the orphan is visible in the admin list */
      }
    }
    // Lost a duplicate-email race (unique index fired after the pre-check):
    // that is a 409, not a server error.
    if ((err as Error & { code?: string }).code === "DUPLICATE_EMAIL") {
      res.status(409).json({ ok: false, message: "An account with this email already exists — try signing in instead" });
      return;
    }
    console.error("[auth] signup failed:", (err as Error).message);
    res.status(500).json({ ok: false, message: "Signup failed — please try again" });
    return;
  }

  // Registry row — best-effort, never blocks signup. Guarded end-to-end:
  // the clinic already exists at this point, so a sheet/DB hiccup here
  // must not turn a successful registration into an error response.
  try {
    const sheet = await appendClinicRow(clinic);
    if (sheet.ok && sheet.rowId) {
      await db.updateClinic(clinic.id, { sheetRowId: sheet.rowId });
    }
  } catch (err) {
    console.error("[auth] registry row failed (signup unaffected):", (err as Error).message);
  }

  res.status(201).json({
    ok: true,
    message:
      "Registration received — your clinic is awaiting approval. We'll activate your 7-day free trial once approved.",
    clinic: { id: clinic.id, name: clinic.name, planStatus: clinic.planStatus },
  });
}));

// POST /api/auth/login {email, password} -> 200 {ok:true, user, clinic} or 401/403
// Approval gate: clinics with planStatus "pending" or "cancelled" cannot log in.
authRouter.post("/login", loginLimiter, asyncHandler(async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ ok: false, message: "email and password are required" });
    return;
  }
  const db = getDb();
  // Trim the email: protects against copy-paste trailing-space typos.
  const user = await db.getUserByEmail(email.trim());
  // Always run a bcrypt compare (dummy hash for unknown emails) so the
  // response time does not reveal whether the account exists.
  const match = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!user || !match) {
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
  // Fresh session id at sign-in (fixation defence); keeps any admin
  // identity sharing this cookie.
  await regenerateSession(req);
  req.session.user = sessionUser;
  res.json({
    ok: true,
    user: { name: sessionUser.name, email: sessionUser.email, role: sessionUser.role },
    clinic: clinicSummary(current),
  });
}));

// GET /api/auth/me -> 200 {ok:true, user, clinic} when session valid, 401 otherwise
// (Admin status is NOT reported here — admin is a separate session now,
// see /api/admin/me.)
authRouter.get("/me", asyncHandler(async (req, res) => {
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
  });
}));

// POST /api/auth/change-password {currentPassword, newPassword} -> 200 {ok:true}
// Requires a valid session. Verifies the current password before replacing it.
authRouter.post("/change-password", requireAuth, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    res.status(400).json({ ok: false, message: "currentPassword and newPassword are required" });
    return;
  }
  if (newPassword.length < 8 || newPassword.length > 256) {
    res.status(400).json({ ok: false, message: "New password must be 8–256 characters" });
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
  // A password change should evict every OTHER session (same rule as
  // reset) — keep only the session that proved the current password.
  await destroySessionsForUser(user.id, req.sessionID);
  res.json({ ok: true });
}));

// POST /api/auth/forgot-password {email} -> always 200 (no enumeration).
// If the account exists, a single-use reset token (SHA-256 hash + 1h
// expiry on the user record) is emailed; with MAIL_* unset the link is
// logged server-side so the dev flow still works.
authRouter.post("/forgot-password", recoveryLimiter, asyncHandler(async (req, res) => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const generic = {
    ok: true,
    message:
      "If that email is registered with MoveWell, a password reset link is on its way. It works once and expires in 1 hour.",
  };
  if (!isEmail(email)) {
    res.json(generic);
    return;
  }
  try {
    const db = getDb();
    const user = await db.getUserByEmail(email);
    if (user) {
      const token = newToken();
      await db.updateUser(user.id, {
        passwordResetTokenHash: hashToken(token),
        passwordResetExpiresAt: tokenExpiry(PASSWORD_RESET_TTL_MS),
      });
      await sendPasswordResetEmail({ to: user.email, name: user.name, token });
    }
  } catch (err) {
    // Still answer generically — a 500 here would leak account existence.
    console.error("[auth] forgot-password failed:", (err as Error).message);
  }
  res.json(generic);
}));

// POST /api/auth/reset-password {token, newPassword} -> 200 {ok:true}
// Single-use: the token hash is cleared on redemption, and every existing
// session for the user is destroyed (whoever held the old password is
// logged out everywhere).
authRouter.post("/reset-password", recoveryLimiter, asyncHandler(async (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const newPassword =
    typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (!token) {
    res.status(400).json({ ok: false, message: "This reset link is invalid or has expired. Request a new one." });
    return;
  }
  if (newPassword.length < 8 || newPassword.length > 256) {
    res.status(400).json({ ok: false, message: "Password must be 8–256 characters" });
    return;
  }
  const db = getDb();
  const user = await db.getUserByPasswordResetTokenHash(hashToken(token));
  if (!user || isExpired(user.passwordResetExpiresAt)) {
    res.status(400).json({ ok: false, message: "This reset link is invalid or has expired. Request a new one." });
    return;
  }
  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.updateUser(user.id, {
    passwordHash,
    passwordResetTokenHash: undefined,
    passwordResetExpiresAt: undefined,
  });
  const killed = await destroySessionsForUser(user.id);
  console.log(`[auth] password reset for ${user.email} (${killed} session(s) invalidated)`);
  res.json({ ok: true, message: "Password updated — sign in with your new password." });
}));

// GET /api/auth/verify-email?token=... -> 200 {ok:true}
// Marks the owner's email verified. NON-BLOCKING by design: login and
// approval never check this flag.
authRouter.get("/verify-email", recoveryLimiter, asyncHandler(async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
  if (!token) {
    res.status(400).json({ ok: false, message: "This verification link is invalid or has expired." });
    return;
  }
  const db = getDb();
  const user = await db.getUserByEmailVerifyTokenHash(hashToken(token));
  if (!user || isExpired(user.emailVerifyExpiresAt)) {
    res.status(400).json({ ok: false, message: "This verification link is invalid or has expired." });
    return;
  }
  await db.updateUser(user.id, {
    emailVerified: true,
    emailVerifyTokenHash: undefined,
    emailVerifyExpiresAt: undefined,
  });
  console.log(`[auth] email verified for ${user.email}`);
  res.json({ ok: true, message: "Email confirmed — thank you." });
}));

// POST /api/auth/logout -> 200 {ok:true} (destroys session)
authRouter.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      res.status(500).json({ ok: false, message: "Failed to log out" });
      return;
    }
    // Clear with the same attributes the cookie was set with, or some
    // browsers keep the (now dead) cookie around.
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
    res.json({ ok: true });
  });
});
