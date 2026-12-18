// Shared session store.
//
// express-session's default in-memory store is fine for v1 (single
// backend process), but password reset needs to reach into it to kill a
// user's existing sessions — so the store is created here once and handed
// to both the session middleware (index.ts) and the auth routes.
//
// Limitation (documented, accepted for v1): in-memory + single process.
// If the backend ever runs multiple instances, sessions must move to a
// shared store (e.g. Mongo) and this invalidation must move with them.

import session from "express-session";
import type { SessionUser } from "../middleware/auth";

export const sessionStore = new session.MemoryStore();

interface StoredSession {
  user?: SessionUser;
  admin?: { email?: string };
  [key: string]: unknown;
}

/** Destroy every clinic session belonging to `userId` (password reset:
 *  a reset must log out whoever held the old password). Admin sessions
 *  are untouched. Best-effort — never throws. */
export async function destroySessionsForUser(userId: string): Promise<number> {
  const sessions = await new Promise<Record<string, StoredSession> | null>((resolve) => {
    sessionStore.all((err, all) => {
      if (err || !all) resolve(null);
      else resolve(all as unknown as Record<string, StoredSession>);
    });
  });
  if (!sessions) return 0;
  let destroyed = 0;
  await Promise.all(
    Object.entries(sessions)
      .filter(([, s]) => s?.user?.userId === userId)
      .map(
        ([sid]) =>
          new Promise<void>((resolve) => {
            sessionStore.destroy(sid, () => {
              destroyed++;
              resolve();
            });
          }),
      ),
  );
  return destroyed;
}
