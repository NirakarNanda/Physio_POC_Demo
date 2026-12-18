// Trial lifecycle emails — daily in-process check.
//
// Kills the silent onboarding at the other end: a clinic hears from us
// before its trial ends (≤3 days left, once) and when it lapses (once),
// instead of discovering read-only mode at the login screen.
//
// Best-effort throughout: mail unconfigured or a send failure is logged
// and retried on the next daily run — the *SentAt marker is only written
// when the email actually went out, so configuring MAIL_* later still
// delivers a pending warning. Never crashes boot or requests.

import { getDb } from "../db";
import { isMailConfigured, sendTrialExpiredEmail, sendTrialWarningEmail } from "./mailer";
import { trialDaysLeft } from "./plans";
import type { Clinic } from "../types";

const DAY_MS = 24 * 60 * 60 * 1000;
const WARN_WITHIN_DAYS = 3;

async function checkClinic(clinic: Clinic, now: Date): Promise<void> {
  // Only real trial clinics: demo never expires, pending has no clock,
  // cancelled is done, Basic is paid (subscription reminders are Phase 2).
  if (clinic.isDemo || clinic.plan !== "trial") return;
  if (clinic.planStatus !== "active" && clinic.planStatus !== "past_due") return;
  if (!clinic.trialEndsAt) return;

  const db = getDb();
  const ends = new Date(clinic.trialEndsAt);
  if (Number.isNaN(ends.getTime())) return;
  const base = { to: clinic.email, clinicName: clinic.name, doctorName: clinic.doctorName };

  if (ends.getTime() <= now.getTime()) {
    // Trial lapsed.
    if (clinic.trialExpiredEmailSentAt) return;
    if (!isMailConfigured()) {
      console.log(
        `[trial] ${clinic.name} (${clinic.email}) trial ended — expired email pending (MAIL_* not set)`,
      );
      return;
    }
    const sent = await sendTrialExpiredEmail(base);
    if (sent.ok) {
      await db.updateClinic(clinic.id, { trialExpiredEmailSentAt: now.toISOString() });
    }
    return;
  }

  // Trial still running — warn once inside the last 3 days.
  const daysLeft = trialDaysLeft(clinic, now);
  if (daysLeft === null || daysLeft > WARN_WITHIN_DAYS) return;
  if (clinic.trialWarningSentAt) return;
  if (!isMailConfigured()) {
    console.log(
      `[trial] ${clinic.name} (${clinic.email}) trial ends in ${daysLeft} day(s) — warning email pending (MAIL_* not set)`,
    );
    return;
  }
  const sent = await sendTrialWarningEmail({
    ...base,
    trialEndsAt: clinic.trialEndsAt,
    daysLeft,
  });
  if (sent.ok) {
    await db.updateClinic(clinic.id, { trialWarningSentAt: now.toISOString() });
  }
}

/** One pass over all clinics. Exported for tests/manual runs. */
export async function runTrialReminderCheck(now = new Date()): Promise<void> {
  const clinics = await getDb().listClinics();
  for (const clinic of clinics) {
    try {
      await checkClinic(clinic, now);
    } catch (err) {
      console.error(
        `[trial] reminder check failed for ${clinic.name} (${clinic.id}):`,
        (err as Error).message,
      );
    }
  }
}

/** Boot hook: run once shortly after startup, then daily. The interval
 *  is unref'd so it never keeps the process alive on its own. */
export function startTrialReminderJob(): void {
  const run = () => {
    runTrialReminderCheck().catch((err) =>
      console.error("[trial] reminder check failed:", (err as Error).message),
    );
  };
  // First pass a few seconds after boot (DB is up by then), then daily.
  const first = setTimeout(run, 10_000);
  first.unref?.();
  const timer = setInterval(run, DAY_MS);
  timer.unref?.();
  console.log("[trial] daily trial-reminder check scheduled");
}
