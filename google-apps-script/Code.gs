/**
 * MoveWell clinic registry — Google Apps Script web app.
 *
 * One sheet ("Clinics") is the registry of record for every clinic that
 * registers on MoveWell. The backend calls this script:
 *   POST {action:"append", ...row}  — signup writes a "pending" row
 *   POST {action:"update", ...row}  — approval / cancel mirrors status back
 *   GET  ?action=list               — admin registry-sync pulls all rows
 *
 * Deploy: Extensions → Apps Script → paste this file → Deploy → New
 * deployment → Web app → Execute as: Me → Who has access: Anyone.
 * Put the /exec URL in the backend .env as APPS_SCRIPT_URL.
 * Redeploy as a NEW VERSION of the same deployment to keep the URL stable.
 *
 * v2 adds a second sheet ("Patients") for patient sync, including the PT
 * report columns. The backend calls it:
 *   POST {action:"upsertPatient", patient:{...}} — upsert keyed on patientId
 *   POST {action:"deletePatient", patientId}    — delete the row (idempotent)
 * The Clinics registry above is unchanged.
 */

// TODO: paste the registry spreadsheet id here (the live deployment holds
// the real one — never commit it to the repo).
const SPREADSHEET_ID = "PASTE_SPREADSHEET_ID_HERE";
const SHEET_NAME = "Clinics";

const HEADERS = [
  "clinicId",
  "clinicName",
  "doctorName",
  "email",
  "phone",
  "city",
  "plan",
  "trialEndsAt",
  "status",
  "createdAt",
  "notes",
];

function getSheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
  } else {
    // Keep headers in place even if the sheet was created by hand.
    const first = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (first.join("") === "") sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
  return sheet;
}

function rowToObject_(values) {
  const obj = {};
  HEADERS.forEach(function (h, i) {
    obj[h] = values[i] !== undefined && values[i] !== null ? String(values[i]) : "";
  });
  return obj;
}

function objectToRow_(o) {
  return HEADERS.map(function (h) {
    return o[h] !== undefined && o[h] !== null ? o[h] : "";
  });
}

function findRowByClinicId_(sheet, clinicId) {
  const last = sheet.getLastRow();
  if (last < 2) return -1;
  const ids = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(clinicId)) return i + 2; // 1-based row
  }
  return -1;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/* ------------------------------------------------------------------ */
/* Patients sheet — patient sync (incl. PT report columns).            */
/* ------------------------------------------------------------------ */

const PATIENTS_SHEET_NAME = "Patients";

// patientId is the upsert key (the backend's uuid). Report columns are
// stored as readable text: electrotherapy / exerciseTherapy are
// semicolon-joined ("TENS (8 MIN); IFT") so the sheet stays human-readable.
const PATIENT_HEADERS = [
  "patientId",
  "clinicId",
  "clinicName",
  "patientName",
  "age",
  "phone",
  "email",
  "treatment",
  "status",
  "nextVisit",
  "problem",
  "notes",
  "height",
  "weight",
  "observation",
  "advice",
  "electrotherapy",
  "exerciseTherapy",
  "createdAt",
  "updatedAt",
  "syncedAt",
];

function getPatientsSheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName(PATIENTS_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(PATIENTS_SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(PATIENT_HEADERS);
  } else {
    const first = sheet.getRange(1, 1, 1, PATIENT_HEADERS.length).getValues()[0];
    if (first.join("") === "") {
      sheet.getRange(1, 1, 1, PATIENT_HEADERS.length).setValues([PATIENT_HEADERS]);
    }
  }
  return sheet;
}

function patientToRow_(p) {
  return PATIENT_HEADERS.map(function (h) {
    return p[h] !== undefined && p[h] !== null ? p[h] : "";
  });
}

function findRowByPatientId_(sheet, patientId) {
  const last = sheet.getLastRow();
  if (last < 2) return -1;
  const ids = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(patientId)) return i + 2; // 1-based row
  }
  return -1;
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || "{}");
    // Patient sync actions use their own sheet — handled before the
    // Clinics registry so a patient push never depends on it.
    if (body.action === "upsertPatient") {
      const sheet = getPatientsSheet_();
      const patient = body.patient || {};
      const existing = findRowByPatientId_(sheet, patient.patientId);
      if (existing > 0) {
        sheet.getRange(existing, 1, 1, PATIENT_HEADERS.length).setValues([patientToRow_(patient)]);
        return json_({ ok: true, row: existing, updated: true });
      }
      sheet.appendRow(patientToRow_(patient));
      return json_({ ok: true, row: sheet.getLastRow() });
    }
    if (body.action === "deletePatient") {
      const sheet = getPatientsSheet_();
      const row = findRowByPatientId_(sheet, body.patientId);
      if (row < 0) return json_({ ok: true, deleted: false, note: "row not found" });
      sheet.deleteRow(row);
      return json_({ ok: true, deleted: true, row: row });
    }
    const sheet = getSheet_();
    if (body.action === "append") {
      // Idempotent: if the clinic is already there, update it instead.
      const existing = findRowByClinicId_(sheet, body.clinicId);
      if (existing > 0) {
        sheet.getRange(existing, 1, 1, HEADERS.length).setValues([objectToRow_(body)]);
        return json_({ ok: true, row: existing, updated: true });
      }
      sheet.appendRow(objectToRow_(body));
      return json_({ ok: true, row: sheet.getLastRow() });
    }
    if (body.action === "update") {
      const row = findRowByClinicId_(sheet, body.clinicId);
      if (row < 0) {
        // Row missing (signup-time write failed) — append it now.
        sheet.appendRow(objectToRow_(body));
        return json_({ ok: true, row: sheet.getLastRow(), appended: true });
      }
      sheet.getRange(row, 1, 1, HEADERS.length).setValues([objectToRow_(body)]);
      return json_({ ok: true, row: row });
    }
    return json_({ ok: false, error: "unknown action: " + body.action });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  try {
    const action = (e.parameter && e.parameter.action) || "list";
    if (action !== "list") return json_({ ok: false, error: "unknown action: " + action });
    const sheet = getSheet_();
    const last = sheet.getLastRow();
    if (last < 2) return json_({ ok: true, rows: [] });
    const values = sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
    const rows = values
      .filter(function (r) {
        return String(r[0]).trim() !== "";
      })
      .map(rowToObject_);
    return json_({ ok: true, rows: rows });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}
