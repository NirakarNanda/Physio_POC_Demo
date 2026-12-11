import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "../types";

// Session type augmentation for express-session.
// The session carries the tenant AND the role: a user belongs to exactly
// one clinic, as its owner or an assistant. A developer (super-admin)
// session is separate — `admin` carries no clinicId and can never access
// clinic routes.
declare module "express-session" {
  interface SessionData {
    user?: { name: string; email: string; userId: string; clinicId: string; role: UserRole };
    admin?: { email: string };
  }
}

export interface SessionUser {
  name: string;
  email: string;
  userId: string;
  clinicId: string;
  role: UserRole;
}

export interface AuthedRequest extends Request {
  session: Request["session"] & { user?: SessionUser };
}

/** The clinic id for this request — always from the session, never from client input. */
export function sessionClinicId(req: Request): string | null {
  const session = req.session as unknown as { user?: SessionUser };
  return session?.user?.clinicId ?? null;
}

export function sessionUser(req: Request): SessionUser | null {
  const session = req.session as unknown as { user?: SessionUser };
  return session?.user ?? null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = req.session as unknown as { user?: SessionUser };
  if (session?.user?.email) {
    next();
    return;
  }
  res.status(401).json({ ok: false, message: "Not authenticated" });
}

/** After requireAuth: guarantees the session carries a clinic (tenant). */
export function requireClinic(req: Request, res: Response, next: NextFunction): void {
  if (sessionClinicId(req)) {
    next();
    return;
  }
  res.status(403).json({ ok: false, message: "No clinic on this session — please sign in again" });
}

/**
 * Role gate (DB_DESIGN.md §10): only the given roles may use the route.
 * Assistants are blocked from settings, clinic profile, team, plan/billing
 * and user management — those routes use requireRole("owner").
 */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = sessionUser(req);
    if (user && roles.includes(user.role)) {
      next();
      return;
    }
    res.status(403).json({ ok: false, message: "Only the clinic owner can do this" });
  };
}
