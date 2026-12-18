import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { getDb } from "../db";
import {
  adminConfigured,
  isAdminEmail,
  sessionAdmin,
  verifyAdminPassword,
} from "../middleware/admin";
import { logAdminAction } from "../lib/adminService";
import { regenerateSession } from "../lib/sessionStore";

// Dedicated developer login — the ONE way to become admin.
// Separate from Clinic Login (/api/auth/login): an admin session carries
// no clinicId and can never access clinic routes, and no clinic session
// can access /api/admin. Mounted at /api/admin BEFORE adminRouter.
export const adminAuthRouter = Router();

const NOT_CONFIGURED =
  "Admin login is not configured — set ADMIN_EMAILS and ADMIN_PASSWORD on the backend";

// The developer password guards every clinic's data — brute-force guard
// (failed attempts only, same shape as clinic login).
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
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

// POST /api/admin/login {email, password} -> 200 {ok, email} or 401/503
// 503 when the backend has no ADMIN_EMAILS / ADMIN_PASSWORD configured.
// 401 is generic — it never says whether the email or the password failed.
// Both checks always run, so a wrong email costs the same as a wrong password.
adminAuthRouter.post("/login", adminLoginLimiter, asyncHandler(async (req, res) => {
  if (!adminConfigured()) {
    res.status(503).json({ ok: false, message: NOT_CONFIGURED });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const emailOk = email.length > 0 && isAdminEmail(email);
  const passwordOk = verifyAdminPassword(password);
  if (!emailOk || !passwordOk) {
    res.status(401).json({ ok: false, message: "Invalid admin credentials" });
    return;
  }
  // Fresh session id at sign-in (fixation defence); keeps any clinic
  // identity sharing this cookie.
  await regenerateSession(req);
  req.session.admin = { email };
  // Audit-log the login; a log failure must never block a good login.
  try {
    await logAdminAction(
      getDb(),
      { asAdmin: true, actorEmail: email },
      "",
      "admin.login",
      "admin",
      email,
    );
  } catch (err) {
    console.error("[admin] audit log failed:", (err as Error).message);
  }
  res.json({ ok: true, email });
}));

// GET /api/admin/me -> 200 {ok, admin:{email}} or 401
adminAuthRouter.get("/me", (req, res) => {
  const admin = sessionAdmin(req);
  if (!admin?.email) {
    res.status(401).json({ ok: false, message: "Not authenticated" });
    return;
  }
  res.json({ ok: true, admin: { email: admin.email } });
});

// POST /api/admin/logout -> 200 {ok:true}
// Clears only the admin flag — a clinic session in the same cookie stays
// signed in.
adminAuthRouter.post("/logout", asyncHandler(async (req, res) => {
  const admin = sessionAdmin(req);
  if (admin?.email) {
    try {
      await logAdminAction(
        getDb(),
        { asAdmin: true, actorEmail: admin.email },
        "",
        "admin.logout",
        "admin",
        admin.email,
      );
    } catch (err) {
      console.error("[admin] audit log failed:", (err as Error).message);
    }
  }
  req.session.admin = undefined;
  req.session.save((err) => {
    if (err) {
      res.status(500).json({ ok: false, message: "Failed to log out" });
      return;
    }
    res.json({ ok: true });
  });
}));
