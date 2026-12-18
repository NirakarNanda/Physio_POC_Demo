import type { NextFunction, Request, Response } from "express";
import { getDb } from "../db";
import { isSubscriptionActive, syncPlanStatusIfNeeded } from "../lib/plans";
import { sessionClinicId } from "./auth";

/**
 * Subscription gate for writes. Reads (GET/HEAD) are always allowed —
 * an expired clinic can still see its data (read-only mode). Writes
 * (POST/PUT/PATCH/DELETE) need an active subscription, otherwise 402
 * so the frontend can distinguish it from a 400.
 *
 * Mount after requireAuth + requireClinic.
 */
export async function requireActiveSubscription(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      next();
      return;
    }
    const clinicId = sessionClinicId(req);
    if (!clinicId) {
      res.status(403).json({ ok: false, message: "No clinic on this session — please sign in again" });
      return;
    }
    const clinic = await getDb().getClinicById(clinicId);
    if (!clinic) {
      res.status(403).json({ ok: false, message: "Clinic not found — please sign in again" });
      return;
    }
    // Lazy lifecycle flip: an expired trial / subscription becomes past_due.
    const current = await syncPlanStatusIfNeeded(getDb(), clinic);
    if (!isSubscriptionActive(current)) {
      res.status(402).json({
        ok: false,
        message:
          "Your trial or subscription has expired — the clinic is read-only. Upgrade to Basic (₹399/mo) to keep adding patients and appointments.",
      });
      return;
    }
    next();
  } catch (err) {
    // Express 4 does not catch async middleware rejections — forward to
    // the JSON error handler instead of hanging/crashing.
    next(err);
  }
}
