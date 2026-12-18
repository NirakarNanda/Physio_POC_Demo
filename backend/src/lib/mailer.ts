// Outbound email — nodemailer, env-driven (MAIL_HOST/MAIL_PORT/MAIL_USER/
// MAIL_PASS). Booking emails are addressed to THAT clinic's own email,
// never a hard-coded inbox (modelled on HealingHere's AppointmentMail).
// Onboarding emails (signup / verify / approval / trial) go to the clinic
// owner's login email.
//
// Never throws: a missing config or a send failure is reported, never
// raised — signup, approval and bookings must never fail because email
// is down. When MAIL_* is unset the send is skipped and logged; for
// reset/verify links the link itself is logged server-side so the dev
// flow works without a mail server.

import nodemailer from "nodemailer";
import { frontendUrl } from "./tokens";

function mailEnv(): { host: string; port: number; user: string; pass: string } | null {
  const host = (process.env.MAIL_HOST ?? "").trim();
  const user = (process.env.MAIL_USER ?? "").trim();
  const pass = (process.env.MAIL_PASS ?? "").trim();
  if (!host || !user || !pass) return null;
  const port = Number(process.env.MAIL_PORT ?? "587") || 587;
  return { host, port, user, pass };
}

/** True when outbound email is wired up (MAIL_HOST/USER/PASS set). */
export function isMailConfigured(): boolean {
  return mailEnv() !== null;
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Sender display name; defaults to "MoveWell". */
  fromName?: string;
  /** Short label for log lines, e.g. "booking", "approval". */
  label: string;
  /** When mail is unconfigured, log this instead of the generic skip line
   *  (used to surface reset/verify links in dev). */
  unconfiguredLog?: string;
}

/** Generic best-effort send. Returns {ok} — never throws. */
export async function sendEmail(
  input: SendEmailInput,
): Promise<{ ok: boolean; error?: string }> {
  const env = mailEnv();
  if (!env) {
    console.log(
      input.unconfiguredLog ??
        `[mail] MAIL_HOST/USER/PASS not set — ${input.label} email to ${input.to} skipped`,
    );
    return { ok: false, error: "Mail is not configured" };
  }
  try {
    const transporter = nodemailer.createTransport({
      host: env.host,
      port: env.port,
      secure: env.port === 465,
      auth: { user: env.user, pass: env.pass },
      // Nodemailer's defaults wait up to 2 minutes on a dead SMTP server —
      // that would hang signup/approval/booking responses. Fail fast;
      // email is best-effort everywhere it is used.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    const info = await transporter.sendMail({
      from: `"${input.fromName ?? "MoveWell"}" <${env.user}>`,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    console.log(`[mail] ${input.label} email sent to ${input.to} (${info.messageId ?? "no-id"})`);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown mail error";
    console.error(`[mail] ${input.label} email to ${input.to} failed: ${msg}`);
    return { ok: false, error: msg };
  }
}

/** Shared simple layout for onboarding emails — plain, readable, no
 *  images or tracking. `bodyHtml` is trusted (built here, escaped). */
function layout(title: string, bodyHtml: string): string {
  return `
    <div style="font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #23403d; max-width: 560px; margin: 0 auto; padding: 24px;">
      <p style="font-size: 12px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: #0f766e;">MoveWell</p>
      <h2 style="font-size: 22px; font-weight: 600; margin: 8px 0 16px;">${escapeHtml(title)}</h2>
      ${bodyHtml}
      <p style="margin-top: 28px; font-size: 12px; color: #6b7f7c;">MoveWell — clinic software for physiotherapy practices in India.</p>
    </div>
  `;
}

function button(url: string, label: string): string {
  return `<p style="margin: 20px 0;"><a href="${url}" style="display: inline-block; background: #23403d; color: #fbf9f5; padding: 12px 26px; border-radius: 999px; text-decoration: none; font-weight: 600;">${escapeHtml(label)}</a></p>
      <p style="font-size: 13px; color: #4a625e;">Or open this link: <a href="${url}" style="color: #0f766e;">${url}</a></p>`;
}

// ── Booking email (public booking form → the clinic) ──────────────────

export interface BookingEmailInput {
  to: string; // the clinic's own email
  clinicName: string;
  name: string;
  phone: string;
  email?: string;
  date: string; // yyyy-mm-dd
  time: string; // HH:MM
  treatment: string;
  fee: number;
  problem?: string;
  message?: string;
}

export async function sendBookingEmail(
  input: BookingEmailInput,
): Promise<{ ok: boolean; error?: string }> {
  const rows: Array<[string, string]> = [
    ["Name", input.name],
    ["Phone", input.phone],
    ["Email", input.email ?? "—"],
    ["Date", input.date],
    ["Time", input.time],
    ["Treatment", input.treatment],
    ["Fee", `₹${input.fee}`],
    ["Problem", input.problem ?? "—"],
  ];
  const html = `
    <h2>New booking request — ${escapeHtml(input.clinicName)}</h2>
    <p>A patient booked a visit from your public booking page.</p>
    <ul>
      ${rows.map(([k, v]) => `<li><strong>${k}:</strong> ${escapeHtml(v)}</li>`).join("\n      ")}
    </ul>
    ${input.message ? `<p><strong>Message:</strong><br>${escapeHtml(input.message)}</p>` : ""}
  `;
  return sendEmail({
    to: input.to,
    subject: `New booking — ${input.name} (${input.date} ${input.time})`,
    html,
    fromName: "MoveWell Bookings",
    label: "booking",
    unconfiguredLog: "[mail] MAIL_HOST/USER/PASS not set — booking email skipped",
  });
}

// ── Onboarding emails (signup → approval → trial) ─────────────────────

export interface ClinicEmailInput {
  to: string; // owner login email
  clinicName: string;
  doctorName: string;
}

/** Signup received — clinic is pending approval. */
export async function sendSignupConfirmationEmail(
  input: ClinicEmailInput,
): Promise<{ ok: boolean; error?: string }> {
  const html = layout(
    "Registration received",
    `<p>Namaste ${escapeHtml(input.doctorName)},</p>
     <p>Thank you for registering <strong>${escapeHtml(input.clinicName)}</strong> on MoveWell.
     Every clinic is reviewed before activation, usually within a day.</p>
     <p>Your <strong>7-day free trial starts the moment you are approved</strong> — nothing is
     lost while you wait. We will email you as soon as your clinic is live.</p>`,
  );
  return sendEmail({
    to: input.to,
    subject: `MoveWell — registration received for ${input.clinicName}`,
    html,
    label: "signup-confirmation",
  });
}

/** Email-ownership verification link (24h, single-use). Non-blocking. */
export async function sendVerificationEmail(
  input: ClinicEmailInput & { token: string },
): Promise<{ ok: boolean; error?: string }> {
  const url = `${frontendUrl()}/verify-email?token=${encodeURIComponent(input.token)}`;
  const html = layout(
    "Confirm your email",
    `<p>Namaste ${escapeHtml(input.doctorName)},</p>
     <p>Please confirm this email address for <strong>${escapeHtml(input.clinicName)}</strong> on MoveWell.
     The link works for 24 hours.</p>
     ${button(url, "Confirm my email")}
     <p style="font-size: 13px; color: #4a625e;">If you did not register a clinic on MoveWell, you can ignore this email.</p>`,
  );
  return sendEmail({
    to: input.to,
    subject: "MoveWell — confirm your email",
    html,
    label: "email-verification",
    unconfiguredLog: `[mail] MAIL_* not set — email verification link for ${input.to}: ${url}`,
  });
}

/** Password-reset link (1h, single-use). */
export async function sendPasswordResetEmail(input: {
  to: string;
  name: string;
  token: string;
}): Promise<{ ok: boolean; error?: string }> {
  const url = `${frontendUrl()}/reset-password?token=${encodeURIComponent(input.token)}`;
  const html = layout(
    "Reset your password",
    `<p>Namaste ${escapeHtml(input.name)},</p>
     <p>Someone asked to reset the MoveWell password for this email address.
     The link below works once and expires in 1 hour.</p>
     ${button(url, "Reset my password")}
     <p style="font-size: 13px; color: #4a625e;">If this was not you, ignore this email — your password stays unchanged.</p>`,
  );
  return sendEmail({
    to: input.to,
    subject: "MoveWell — reset your password",
    html,
    label: "password-reset",
    unconfiguredLog: `[mail] MAIL_* not set — password reset link for ${input.to}: ${url}`,
  });
}

/** Approval — trial started. First step: complete the clinic profile. */
export async function sendApprovalEmail(
  input: ClinicEmailInput & { trialEndsAt: string },
): Promise<{ ok: boolean; error?: string }> {
  const loginUrl = `${frontendUrl()}/login`;
  const ends = new Date(input.trialEndsAt);
  const endsLabel = Number.isNaN(ends.getTime())
    ? ""
    : ends.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const html = layout(
    "Your clinic is live on MoveWell",
    `<p>Namaste ${escapeHtml(input.doctorName)},</p>
     <p><strong>${escapeHtml(input.clinicName)}</strong> is approved and your
     <strong>7-day free trial has started</strong>${endsLabel ? ` (runs until ${escapeHtml(endsLabel)})` : ""}.
     Everything is unlocked — patients, appointments, PT reports, WhatsApp send and public booking.</p>
     ${button(loginUrl, "Sign in to your clinic")}
     <p><strong>First step:</strong> complete your clinic profile (Settings → Clinic profile) —
     registration number, address and your Google review link. They appear on every PT report
     you print or send.</p>
     <p style="font-size: 13px; color: #4a625e;">After the trial, MoveWell Basic is ₹399/month, paid by UPI.
     We will remind you before the trial ends — your data is never deleted.</p>`,
  );
  return sendEmail({
    to: input.to,
    subject: `MoveWell — ${input.clinicName} is approved, your 7-day trial has started`,
    html,
    label: "approval",
  });
}

/** Trial ending within 3 days. */
export async function sendTrialWarningEmail(
  input: ClinicEmailInput & { trialEndsAt: string; daysLeft: number },
): Promise<{ ok: boolean; error?: string }> {
  const loginUrl = `${frontendUrl()}/login`;
  const ends = new Date(input.trialEndsAt);
  const endsLabel = Number.isNaN(ends.getTime())
    ? ""
    : ends.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const days =
    input.daysLeft <= 1 ? "tomorrow" : `in ${input.daysLeft} days`;
  const html = layout(
    "Your MoveWell trial ends soon",
    `<p>Namaste ${escapeHtml(input.doctorName)},</p>
     <p>The free trial for <strong>${escapeHtml(input.clinicName)}</strong> ends ${days}${endsLabel ? ` (${escapeHtml(endsLabel)})` : ""}.
     After that your clinic becomes <strong>read-only</strong> — you can still see everything,
     but adding patients and appointments pauses until you continue.</p>
     <p>MoveWell Basic is <strong>₹399/month</strong>, paid by UPI. Reply to this email or contact us
     to continue, and we will activate your clinic the same day. Your data stays safe either way.</p>
     ${button(loginUrl, "Open my clinic")}`,
  );
  return sendEmail({
    to: input.to,
    subject: `MoveWell — trial for ${input.clinicName} ends ${days}`,
    html,
    label: "trial-warning",
  });
}

/** Trial has lapsed — clinic is read-only. */
export async function sendTrialExpiredEmail(
  input: ClinicEmailInput,
): Promise<{ ok: boolean; error?: string }> {
  const loginUrl = `${frontendUrl()}/login`;
  const html = layout(
    "Your MoveWell trial has ended",
    `<p>Namaste ${escapeHtml(input.doctorName)},</p>
     <p>The 7-day free trial for <strong>${escapeHtml(input.clinicName)}</strong> has ended, so your
     clinic is now <strong>read-only</strong>. Nothing is deleted — your patients, appointments and
     reports are all still there.</p>
     <p>To continue with MoveWell Basic (<strong>₹399/month</strong>, UPI), reply to this email or
     contact us and we will reactivate your clinic the same day.</p>
     ${button(loginUrl, "Open my clinic")}`,
  );
  return sendEmail({
    to: input.to,
    subject: `MoveWell — trial ended for ${input.clinicName}`,
    html,
    label: "trial-expired",
  });
}
