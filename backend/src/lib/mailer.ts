// Booking emails — nodemailer, env-driven (MAIL_HOST/MAIL_PORT/MAIL_USER/
// MAIL_PASS), modelled on HealingHere's AppointmentMail but addressed to
// THAT clinic's own email, never a hard-coded inbox.
//
// Never throws: a missing config or a send failure is reported, never
// raised — a booking must never fail because email is down.

import nodemailer from "nodemailer";

function mailEnv(): { host: string; port: number; user: string; pass: string } | null {
  const host = (process.env.MAIL_HOST ?? "").trim();
  const user = (process.env.MAIL_USER ?? "").trim();
  const pass = (process.env.MAIL_PASS ?? "").trim();
  if (!host || !user || !pass) return null;
  const port = Number(process.env.MAIL_PORT ?? "587") || 587;
  return { host, port, user, pass };
}

/** True when booking emails are wired up (MAIL_HOST/USER/PASS set). */
export function isMailConfigured(): boolean {
  return mailEnv() !== null;
}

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
  const env = mailEnv();
  if (!env) {
    console.log("[mail] MAIL_HOST/USER/PASS not set — booking email skipped");
    return { ok: false, error: "Mail is not configured" };
  }
  const escape = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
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
    <h2>New booking request — ${escape(input.clinicName)}</h2>
    <p>A patient booked a visit from your public booking page.</p>
    <ul>
      ${rows.map(([k, v]) => `<li><strong>${k}:</strong> ${escape(v)}</li>`).join("\n      ")}
    </ul>
    ${input.message ? `<p><strong>Message:</strong><br>${escape(input.message)}</p>` : ""}
  `;
  try {
    const transporter = nodemailer.createTransport({
      host: env.host,
      port: env.port,
      secure: env.port === 465,
      auth: { user: env.user, pass: env.pass },
    });
    const info = await transporter.sendMail({
      from: `"MoveWell Bookings" <${env.user}>`,
      to: input.to,
      subject: `New booking — ${input.name} (${input.date} ${input.time})`,
      html,
    });
    console.log(`[mail] booking email sent to ${input.to} (${info.messageId ?? "no-id"})`);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown mail error";
    console.error(`[mail] booking email to ${input.to} failed: ${msg}`);
    return { ok: false, error: msg };
  }
}
