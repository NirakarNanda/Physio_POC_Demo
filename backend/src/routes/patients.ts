import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { getDb } from "../db";
import { sessionClinicId } from "../middleware/auth";
import { patientLimit } from "../lib/plans";
import { cleanPtReport } from "../lib/report";
import { isPatientStatus, type CreatePatientInput, type UpdatePatientInput } from "../types";

export const patientsRouter = Router();

const TREATMENTS = new Set([
  "Back & Spine Care",
  "Sports Injury Rehab",
  "Neck & Shoulder Pain",
  "Post-Surgical Rehab",
  "Neurological Rehab",
  "Geriatric Mobility Care",
  "General Physiotherapy",
  "Joint Mobilization",
  "Dry Needling",
  "Posture Correction",
]);

function validate(input: Record<string, unknown>, partial: boolean): string | null {
  const check = (field: string, pred: (v: unknown) => boolean, msg: string) => {
    if (partial && input[field] === undefined) return null;
    if (!pred(input[field])) return msg;
    return null;
  };
  const str = (max: number) => (v: unknown) =>
    typeof v === "string" && v.trim().length > 0 && v.length <= max;
  return (
    check("name", str(120), "name is required (max 120 characters)") ??
    check(
      "age",
      (v) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 120,
      "age must be a whole number 0-120",
    ) ??
    check("phone", str(20), "phone is required (max 20 characters)") ??
    check("treatment", str(120), "treatment is required (max 120 characters)") ??
    check("status", (v) => isPatientStatus(v), "status must be active|completed|follow-up") ??
    check(
      "nextVisit",
      (v) => {
        if (typeof v !== "string") return false;
        const t = Date.parse(v);
        if (Number.isNaN(t)) return false;
        const year = new Date(t).getUTCFullYear();
        return year >= 2000 && year <= 2100;
      },
      "nextVisit must be a valid date",
    ) ??
    (input.email !== undefined &&
    input.email !== "" &&
    (typeof input.email !== "string" ||
      input.email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))
      ? "email must be a valid email address"
      : null) ??
    (input.problem !== undefined &&
    (typeof input.problem !== "string" || input.problem.length > 1000)
      ? "problem must be a string (max 1000 characters)"
      : null) ??
    (input.notes !== undefined &&
    (typeof input.notes !== "string" || input.notes.length > 5000)
      ? "notes must be a string (max 5000 characters)"
      : null) ??
    (input.ptReport !== undefined && (typeof input.ptReport !== "object" || input.ptReport === null || Array.isArray(input.ptReport))
      ? "ptReport must be an object"
      : null)
  );
}

// GET /api/patients?search=&status= -> 200 {patients:[...]} (this clinic only)
patientsRouter.get("/", asyncHandler(async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
  let patients = await getDb().getPatients(clinicId);
  if (status && isPatientStatus(status)) {
    patients = patients.filter((p) => p.status === status);
  }
  if (search) {
    patients = patients.filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.phone.toLowerCase().includes(search) ||
        p.treatment.toLowerCase().includes(search)
    );
  }
  res.json({ patients });
}));

// POST /api/patients -> 201 {patient} | 402 when the plan's patient cap is hit
patientsRouter.post("/", asyncHandler(async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const err = validate(req.body ?? {}, false);
  if (err) {
    res.status(400).json({ ok: false, message: err });
    return;
  }
  const db = getDb();
  const clinic = await db.getClinicById(clinicId);
  if (!clinic) {
    res.status(403).json({ ok: false, message: "Clinic not found — please sign in again" });
    return;
  }
  const count = await db.countPatients(clinicId);
  if (count >= patientLimit(clinic)) {
    res.status(402).json({
      ok: false,
      message: `Patient limit reached for the ${clinic.plan === "basic" ? "Basic" : "Trial"} plan (${patientLimit(clinic)} patients). Upgrade to keep adding patients.`,
    });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const input: CreatePatientInput = {
    name: String(body.name).trim(),
    age: Number(body.age),
    phone: String(body.phone).trim(),
    email: body.email ? String(body.email).trim() : undefined,
    treatment: String(body.treatment).trim(),
    status: body.status as CreatePatientInput["status"],
    nextVisit: new Date(String(body.nextVisit)).toISOString(),
    problem: body.problem ? String(body.problem).trim() || undefined : undefined,
    notes: body.notes ? String(body.notes) : "",
    ptReport: cleanPtReport(body.ptReport),
  };
  const patient = await db.createPatient(clinicId, input);
  res.status(201).json({ patient });
}));

// GET /api/patients/:id/report -> 200 {patient, clinic} (this clinic only)
// The PT report header (clinic name, doctor, phone, address, reg no.,
// Google review link) comes from the Clinic record — never hard-coded.
patientsRouter.get("/:id/report", asyncHandler(async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const db = getDb();
  const [patient, clinic] = await Promise.all([
    db.getPatientById(clinicId, req.params.id),
    db.getClinicById(clinicId),
  ]);
  if (!patient) {
    res.status(404).json({ ok: false, message: "Patient not found" });
    return;
  }
  if (!clinic) {
    res.status(404).json({ ok: false, message: "Clinic not found" });
    return;
  }
  res.json({ patient, clinic });
}));

// PUT /api/patients/:id -> 200 {patient} (this clinic only)
patientsRouter.put("/:id", asyncHandler(async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const err = validate(req.body ?? {}, true);
  if (err) {
    res.status(400).json({ ok: false, message: err });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const patch: UpdatePatientInput = {};
  if (body.name !== undefined) patch.name = String(body.name).trim();
  if (body.age !== undefined) patch.age = Number(body.age);
  if (body.phone !== undefined) patch.phone = String(body.phone).trim();
  if (body.email !== undefined) patch.email = String(body.email).trim() || undefined;
  if (body.treatment !== undefined) patch.treatment = String(body.treatment).trim();
  if (body.status !== undefined) patch.status = body.status as UpdatePatientInput["status"];
  if (body.nextVisit !== undefined) patch.nextVisit = new Date(String(body.nextVisit)).toISOString();
  if (body.problem !== undefined) patch.problem = String(body.problem).trim();
  if (body.notes !== undefined) patch.notes = String(body.notes);
  if (body.ptReport !== undefined) patch.ptReport = cleanPtReport(body.ptReport);

  const patient = await getDb().updatePatient(clinicId, req.params.id, patch);
  if (!patient) {
    res.status(404).json({ ok: false, message: "Patient not found" });
    return;
  }
  res.json({ patient });
}));

// DELETE /api/patients/:id -> 200 {ok:true} (this clinic only)
patientsRouter.delete("/:id", asyncHandler(async (req, res) => {
  const clinicId = sessionClinicId(req);
  if (!clinicId) {
    res.status(403).json({ ok: false, message: "No clinic on this session" });
    return;
  }
  const deleted = await getDb().deletePatient(clinicId, req.params.id);
  if (!deleted) {
    res.status(404).json({ ok: false, message: "Patient not found" });
    return;
  }
  res.json({ ok: true });
}));

export { TREATMENTS };
