import type { NextFunction, Request, Response } from "express";
import type { SessionUser } from "./auth";

/** Developer allow-list: comma-separated emails from ADMIN_EMAILS,
 *  falling back to ADMIN_EMAIL (single email, also the demo-doctor env).
 *  Only these accounts may use the developer dashboard / admin API. */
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

/** After requireAuth: only allow-listed developer emails. Everyone else 403. */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = req.session as unknown as { user?: SessionUser };
  const email = session?.user?.email;
  if (email && isAdminEmail(email)) {
    next();
    return;
  }
  res.status(403).json({ ok: false, message: "Admin access only" });
}
