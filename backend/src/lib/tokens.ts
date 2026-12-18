// Single-use account tokens (password reset, email verification).
//
// The raw token only ever exists in the emailed link; the user record
// stores its SHA-256 hash + expiry, so a database leak does not hand out
// live reset links. Tokens are single-use: the hash is cleared the moment
// the token is redeemed.

import { createHash, randomBytes } from "crypto";

export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
export const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/** New raw token (goes in the email link, never stored). */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex of a raw token — this is what gets stored + looked up. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** ISO expiry `ttlMs` from now. */
export function tokenExpiry(ttlMs: number): string {
  return new Date(Date.now() + ttlMs).toISOString();
}

/** True when an ISO expiry is in the past (or unparseable/missing). */
export function isExpired(iso: string | undefined): boolean {
  if (!iso) return true;
  const t = Date.parse(iso);
  return Number.isNaN(t) || t <= Date.now();
}

/** Public frontend origin for links in emails. FRONTEND_URL is the
 *  production origin (also the CORS origin); dev defaults to the local
 *  Next.js port. No trailing slash. */
export function frontendUrl(): string {
  const raw = (process.env.FRONTEND_URL ?? "").trim();
  return (raw || "http://localhost:3000").replace(/\/+$/, "");
}
