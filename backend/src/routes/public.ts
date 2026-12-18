// Public booking — no auth. A visitor books a visit at a clinic; the
// booking lands as a `scheduled` appointment for that clinic and an email
// goes to the clinic's own email address (never a hard-coded inbox).
//
// The booking never fails because email is down: the appointment is saved
// first, the email is best-effort, and the response reports emailSent.
// Rate-limited per IP so the open endpoint can't be spammed.

import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { rateLimit } from "express-rate-limit";
import { getDb } from "../db";
import { isMailConfigured, sendBookingEmail } from "../lib/mailer";
import { storePhone } from "../lib/phones";
import { isSubscriptionActive } from "../lib/plans";
import { istDateKey } from "../lib/dates";

export const publicRouter = Router();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const bookLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    ok: false,
    message: "Too many booking attempts — please try again in a few minutes.",
  },
});

function isRealDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

// GET /api/public/clinics -> active clinics only, public fields.
// The seeded demo clinic is NEVER offered for public booking, and neither
// is a clinic whose trial/subscription has lapsed (the stored planStatus
// flips lazily, so check the clock, not just the stored status).
// Treatment names + fees are public (they're on the landing already).
publicRouter.get("/clinics", asyncHandler(async (_req, res) => {
  const clinics = (await getDb().listClinics()).filter(
    (c) => !c.isDemo && isSubscriptionActive(c),
  );
  res.json({
    clinics: clinics.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      city: c.city,
      treatments: c.settings.treatments,
      defaultFee: c.settings.defaultFee,
    })),
  });
}));

// POST /api/public/book -> 201 {appointment, emailSent}
// Body: { clinic | clinicId | slug, name, phone, email?, date, time?,
//         treatment?, problem?, message? }
publicRouter.post("/book", bookLimiter, asyncHandler(async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const db = getDb();

  const clinicRef =
    (typeof body.clinicId === "string" && body.clinicId.trim()) ||
    (typeof body.slug === "string" && body.slug.trim()) ||
    (typeof body.clinic === "string" && body.clinic.trim()) ||
    "";
  let clinic = null;
  if (clinicRef) {
    clinic = (await db.getClinicById(clinicRef)) ?? (await db.getClinicBySlug(clinicRef));
  }
  if (!clinic || clinic.isDemo || !isSubscriptionActive(clinic)) {
    res.status(404).json({
      ok: false,
      message: "This clinic is not accepting online bookings right now.",
    });
    return;
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  const phoneRaw = typeof body.phone === "string" ? body.phone.trim().slice(0, 20) : "";
  const email = typeof body.email === "string" ? body.email.trim().slice(0, 254) : "";
  const date = typeof body.date === "string" ? body.date.trim() : "";
  const time =
    typeof body.time === "string" && TIME_RE.test(body.time.trim()) ? body.time.trim() : "09:00";
  const problem = typeof body.problem === "string" ? body.problem.trim().slice(0, 1000) : "";
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";

  if (!name) {
    res.status(400).json({ ok: false, message: "name is required" });
    return;
  }
  if (phoneRaw.replace(/\D/g, "").length < 10) {
    res.status(400).json({ ok: false, message: "Enter a valid phone number" });
    return;
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ ok: false, message: "Enter a valid email address" });
    return;
  }
  if (!isRealDate(date) || date < istDateKey()) {
    res.status(400).json({ ok: false, message: "date must be today or a future date (yyyy-mm-dd)" });
    return;
  }

  const treatmentName =
    typeof body.treatment === "string" && body.treatment.trim()
      ? body.treatment.trim().slice(0, 120)
      : "General Checkup";
  const matched = clinic.settings.treatments.find((t) => t.name === treatmentName);
  const fee = matched ? matched.fee : clinic.settings.defaultFee;

  // No patient record is created for a public booking — the clinic
  // converts the visit into a patient on arrival (as HealingHere does).
  const appointment = await db.addAppointment(clinic.id, {
    patientId: "",
    patientName: name,
    date,
    time,
    treatment: treatmentName,
    fee,
    status: "scheduled",
  });

  // Email is best-effort: the booking is already saved.
  let emailSent = false;
  if (isMailConfigured()) {
    const sent = await sendBookingEmail({
      to: clinic.email,
      clinicName: clinic.name,
      name,
      phone: storePhone(phoneRaw),
      email: email || undefined,
      date,
      time,
      treatment: treatmentName,
      fee,
      problem: problem || undefined,
      message: message || undefined,
    });
    emailSent = sent.ok;
  } else {
    console.log("[mail] booking saved without email (MAIL_* not configured)");
  }

  res.status(201).json({
    ok: true,
    appointment,
    emailSent,
    mailConfigured: isMailConfigured(),
  });
}));
