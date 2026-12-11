import { createHash, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";

/** The developer (super-admin) session — set only by POST /api/admin/login.
 *  It carries no clinicId: an admin session can never access clinic routes. */
export interface AdminSession {
  email: string;
}

/** Developer allow-list: comma-separated emails from ADMIN_EMAILS,
 *  falling back to ADMIN_EMAIL (single email, also the demo-doctor env).
 *  Only these accounts may use the developer login. */
export function adminEmails(): string[] {
  const raw = (process.env.ADMIN_EMAILS ?? process.env.ADMIN_EMAIL ?? "").trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string): boolean {
  return adminEmails().includes(email.trim().toLowerCase());
}

/** True when the developer login is usable: at least one allow-listed
 *  email AND a password set in the backend .env. */
export function adminConfigured(): boolean {
  return (
    adminEmails().length > 0 && (process.env.ADMIN_PASSWORD ?? "").trim().length > 0
  );
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Timing-safe password check: both sides are hashed first (SHA-256), so
 * the compared buffers are always the same length and the comparison runs
 * in constant time. Returns false when no admin password is configured.
 */
export function verifyAdminPassword(candidate: string): boolean {
  const stored = process.env.ADMIN_PASSWORD ?? "";
  if (!stored) return false;
  return timingSafeEqual(sha256(candidate), sha256(stored));
}

export function sessionAdmin(req: Request): AdminSession | null {
  const session = req.session as unknown as { admin?: AdminSession };
  return session?.admin ?? null;
}

/**
 * The ONE admin path: a dedicated admin session from POST /api/admin/login.
 * No clinic session — however allow-listed — grants admin access anymore.
 * 401 when there is no admin session, 403 when the session email is not
 * on the allow-list (should not happen; defence in depth).
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const admin = sessionAdmin(req);
  if (!admin?.email) {
    res.status(401).json({ ok: false, message: "Admin sign-in required" });
    return;
  }
  if (!isAdminEmail(admin.email)) {
    res.status(403).json({ ok: false, message: "Admin access only" });
    return;
  }
  next();
}
