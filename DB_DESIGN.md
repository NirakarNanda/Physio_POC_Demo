# MoveWell SaaS — Database Design

**Status:** draft for review · **Date:** 2026-12-11
**Store:** MongoDB Atlas, one shared cluster (not one DB per clinic)
**Product:** multi-clinic physiotherapy SaaS for India — Trial 7 days free, Basic ₹399/mo, manual UPI payment, Nirakar approves every clinic and has full super-admin access.

---

## 1. Principles

1. **Tenancy is a data rule, not a UI rule.** Every patient, appointment, doctor and payment belongs to exactly one clinic via `clinicId`. All normal reads/writes are scoped by it at the repo layer. The client never supplies `clinicId` — it comes only from the session.
2. **One shared cluster, six collections.** Simpler ops than a DB per clinic, and `clinicId` indexes keep clinics isolated at query level.
3. **Super admin is explicit, never silent.** Nirakar's full access runs through separate admin functions with an explicit `asAdmin` flag, and every admin read/write is audit-logged.
4. **Never lose patient data.** Soft deletes, `createdAt`/`updatedAt` on everything.
5. **Money is integer rupees.** No floats anywhere.
6. **The sheet is a mirror, not the DB.** Registry fields go to the sheet; patient data never does.

---

## 2. Collections at a glance

| Collection | What it holds | Owned by |
|---|---|---|
| `clinics` | One row per physiotherapy clinic + its plan, settings, branding | — (the tenant) |
| `users` | Clinic login accounts: owner (the doctor) + assistants who feed data | `clinicId` |
| `patients` | Patients, incl. PT-report fields + sync state | `clinicId` |
| `appointments` | Bookings, fees, status | `clinicId` |
| `payments` | Manual UPI/bank payments Nirakar records | `clinicId` |
| `auditLogs` | Who did what — approvals, plan changes, admin views | `clinicId?` |

---

## 3. Relationships

```
clinics 1 ─── * users          (1 owner + N assistants)
clinics 1 ─── * patients
clinics 1 ─── * appointments
clinics 1 ─── * payments
clinics 1 ─── * auditLogs
patients 1 ─── * appointments  (via patientId)
users 1 ─── * auditLogs         (via actorEmail)
```

---

## 4. `clinics`

One document per clinic. This is the tenant root — everything else hangs off it.

| Field | Type | Notes |
|---|---|---|
| `id` | string | App-level id (uuid) |
| `name` | string | Clinic display name, e.g. "MoveWell Physiotherapy Studio" |
| `slug` | string, unique (sparse) | Lowercase URL slug, reserved for future public booking pages (`/book/<slug>`). Only set when assigned |
| `doctorName` | string | Owner doctor's full name |
| `email` | string, unique | Owner login email (globally unique) |
| `phone` | string | +91, stored as `91XXXXXXXXXX` |
| `city` | string | e.g. "Bhubaneswar" |
| `state` | string? | Optional |
| `address` | string? | Optional |
| `registrationNo` | string? | e.g. PT council reg, optional |
| `plan` | `"trial" \| "basic"` | Only two tiers in v1 — no Pro |
| `planStatus` | `"pending" \| "active" \| "past_due" \| "cancelled"` | `pending` = waiting for Nirakar's approval; login refused while pending |
| `trialEndsAt` | string (ISO) | Set on approval: approval time + 7 days |
| `subscriptionEndsAt` | string (ISO)? | Set when Nirakar activates Basic |
| `settings` | object | Per-clinic settings (see below) |
| `sheetRowId` | string? | Row in Nirakar's registry sheet (audit link); null if sheet write failed |
| `isDemo` | boolean | `true` only for the seeded demo clinic. Demo is excluded from public booking (`GET /api/public/clinics`, `POST /api/public/book`) and labelled DEMO in the developer dashboard |
| `trialWarningSentAt` | string (ISO)? | Set when the "trial ending soon" email was actually sent (daily reminder job; prevents repeats). Unset while mail is unconfigured, so the warning still goes out once `MAIL_*` is set |
| `trialExpiredEmailSentAt` | string (ISO)? | Set when the "trial ended" email was actually sent (same job, same rule) |
| `createdAt` / `updatedAt` | string (ISO) | |

**`settings` (embedded in `clinics`):**

| Field | Type | Notes |
|---|---|---|
| `defaultFee` | number (₹) | Default appointment fee, default 500 |
| `treatments` | `[{ name, fee }]` | Clinic's own price list; defaults to the 10 standard physio treatments (₹500–1000) |
| `workingHours` | object? | e.g. `{ mon: "9:00–19:00", ... }` |
| `branding` | `{ logoUrl?, primaryColor? }` | Per-clinic branding |
| `googleReviewUrl` | string? | Link shown on the PT report so patients can leave 5 stars |

**Indexes:** `{ email: 1 }` unique · `{ slug: 1 }` unique (sparse) · `{ planStatus: 1, createdAt: -1 }` (admin list: pending first)

**Example:**

```json
{
  "id": "cl_9f2…",
  "name": "MoveWell Physiotherapy Studio",
  "slug": "movewell-bhubaneswar",
  "doctorName": "Dr. Arjun Rao",
  "email": "doctor@movewell.physio",
  "phone": "919876543210",
  "city": "Bhubaneswar",
  "plan": "trial",
  "planStatus": "active",
  "trialEndsAt": "2026-12-18T10:00:00Z",
  "settings": {
    "defaultFee": 500,
    "treatments": [
      { "name": "Back & Spine Care", "fee": 600 },
      { "name": "Sports Injury Rehab", "fee": 800 }
    ],
    "googleReviewUrl": "https://g.page/r/…/review"
  },
  "isDemo": false,
  "createdAt": "2026-12-11T07:30:00Z",
  "updatedAt": "2026-12-11T07:30:00Z"
}
```

---

## 5. `users` — clinic login (doctor or assistant)

**Login is per clinic, not per doctor.** The clinic is the account; inside it, the
owner (the doctor who signed up) or an assistant logs in with their own email +
password. In practice the assistant is the one feeding the data day to day.

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `clinicId` | string | The clinic this user belongs to |
| `name` | string | |
| `email` | string, unique | Login email — globally unique across all clinics |
| `phone` | string | |
| `passwordHash` | string | bcrypt, 10 rounds. Never returned by any API |
| `role` | `"owner" \| "assistant"` | `owner` = the doctor who signed up (full access in the clinic). `assistant` = staff who feed data. Reserved for later: `"doctor"` (additional doctors) |
| `emailVerified` | boolean? | Owner email confirmed via the verification link. **Non-blocking**: login and approval never depend on it; shown in the developer dashboard. `true` for the local demo user, `false` from signup until verified |
| `emailVerifyTokenHash` | string? | SHA-256 hex of the single-use verification token (raw token only in the emailed link). Cleared on redemption |
| `emailVerifyExpiresAt` | string (ISO)? | Verification token expiry (24h from issue) |
| `passwordResetTokenHash` | string? | SHA-256 hex of the single-use password-reset token. Cleared on redemption; reset also destroys the user's existing sessions |
| `passwordResetExpiresAt` | string (ISO)? | Reset token expiry (1h from issue) |
| `createdAt` / `updatedAt` | string (ISO) | |

**Indexes:** `{ email: 1 }` unique · `{ clinicId: 1, email: 1 }` · `{ clinicId: 1, role: 1 }` · `{ passwordResetTokenHash: 1 }` sparse · `{ emailVerifyTokenHash: 1 }` sparse

**Adding an assistant:** the owner adds assistants from Settings → Team
(`POST /api/clinics/users`, owner-only): name, email, password ≥ 8 chars, role
`"assistant"`. The assistant then logs in on the same Clinic Login page and lands
in the same clinic, scoped to that `clinicId`.

---

## 6. `patients`

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `clinicId` | string | Tenant scope — every query filters on this |
| `name` | string | |
| `age` | number | |
| `phone` | string | `91XXXXXXXXXX` — also the WhatsApp number for the report |
| `email` | string? | Optional |
| `treatment` | string | From the clinic's own treatment list |
| `status` | `"active" \| "completed" \| "follow-up"` | |
| `nextVisit` | string (yyyy-mm-dd) | Drives "upcoming visits" |
| `problem` | string? | Chief complaint — the PROBLEM section of the PT report |
| `notes` | string | |
| `ptReport` | object | PT-report fields (HealingHere model, wired 2026-12-11) |
| `syncState` | `"PENDING" \| "SYNCED" \| "FAILED"` | Google Sheets sync state |
| `syncError` | string? | Last sync failure, surfaced in UI retry queue |
| `deletedAt` | string (ISO)? | Soft delete — set instead of removing; excluded from all reads by default |
| `createdAt` / `updatedAt` | string (ISO) | |

**`ptReport` (embedded, HealingHere model — wired 2026-12-11):** `height?` / `weight?` free-text strings printed exactly as entered ("5.2 ft" / "65 kg"); `observation?`, `advice?` free text; `electrotherapy[]` / `exerciseTherapy[]` of `{ treatment, instructions }` (e.g. `{ treatment: "TENS", instructions: "8 min" }`). Pain score is written into `observation` via a chip ("Pain 5/10"); duration / reps are per-treatment instructions via chips — there are deliberately no separate `painScore` / `duration` / `reps` fields (the earlier reserved shape is superseded). An all-empty report is stored as absent (cleared on save). The "Patients" sheet stores the same columns, with the two treatment lists serialised as `TENS (8 MIN); IFT` text.

**Indexes:** `{ clinicId: 1, createdAt: -1 }` (list) · `{ clinicId: 1, phone: 1 }` (lookup/dedupe) · `{ clinicId: 1, status: 1 }` (filters)

**Example:**

```json
{
  "id": "pt_41a…",
  "clinicId": "cl_9f2…",
  "name": "Ramesh Kumar",
  "age": 45,
  "phone": "919988776655",
  "treatment": "Back & Spine Care",
  "status": "active",
  "nextVisit": "2026-12-15",
  "problem": "Lower back pain since 2 weeks",
  "notes": "Lower back pain, 2 sessions done",
  "ptReport": {
    "height": "5.8 ft",
    "weight": "72 kg",
    "observation": "Pain 6/10 · Tenderness present",
    "advice": "Icing after therapy",
    "electrotherapy": [{ "treatment": "IFT", "instructions": "10 min" }, { "treatment": "Ultrasound", "instructions": "" }],
    "exerciseTherapy": [{ "treatment": "MET", "instructions": "3 sets × 10 reps" }]
  },
  "syncState": "SYNCED",
  "createdAt": "2026-12-11T08:00:00Z",
  "updatedAt": "2026-12-11T08:00:00Z"
}
```

---

## 7. `appointments`

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `clinicId` | string | |
| `patientId` | string | Link to `patients.id` |
| `patientName` | string | Denormalised — so the dashboard never needs a join to show a name |
| `date` | string (yyyy-mm-dd) | |
| `time` | string (HH:MM) | |
| `treatment` | string | |
| `fee` | number (₹, integer) | |
| `status` | `"scheduled" \| "completed" \| "cancelled"` | |
| `createdAt` / `updatedAt` | string (ISO) | |

**Indexes:** `{ clinicId: 1, date: 1 }` (today's + weekly views) · `{ clinicId: 1, patientId: 1 }` (patient history)

---

## 8. `payments` — the manual-UPI ledger

Payments are manual in v1 (clinic pays Nirakar by UPI, he flips the plan). This collection is the record — not just the sheet — so revenue per clinic is always answerable from the DB.

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `clinicId` | string | |
| `amount` | number (₹, integer) | e.g. 399 |
| `method` | `"upi" \| "bank"` | |
| `reference` | string? | UPI transaction id / note |
| `paidAt` | string (ISO) | When the clinic paid |
| `recordedBy` | string | Admin email who recorded it (Nirakar) |
| `notes` | string? | |
| `createdAt` | string (ISO) | |

**Indexes:** `{ clinicId: 1, paidAt: -1 }`

---

## 9. `auditLogs` — who did what

Every admin action and every tenancy-bypass read is logged here. This is how "I have all the access" stays accountable.

| Field | Type | Notes |
|---|---|---|
| `id` | string | |
| `actorEmail` | string | Who acted |
| `actorRole` | `"admin" \| "owner" \| "assistant"` | |
| `clinicId` | string? | Which clinic it touched (null for global admin actions) |
| `action` | string | `clinic.approved`, `clinic.cancelled`, `plan.changed`, `payment.recorded`, `registry.synced`, `admin.clinic.viewed`, … |
| `entityType` | string? | e.g. `"clinic"`, `"payment"` |
| `entityId` | string? | |
| `createdAt` | string (ISO) | |

**Indexes:** `{ clinicId: 1, createdAt: -1 }` · `{ actorEmail: 1, createdAt: -1 }`

---

## 10. Access rules

| Who | Can do | How it is enforced |
|---|---|---|
| Owner / doctor (signed in) | Everything in their own clinic: patients, appointments, settings, clinic profile, team, plan | Session carries `clinicId` + `role`; repo methods take `clinicId` and every `/:id` lookup is `findOne({ clinicId, id })` |
| Assistant (signed in) | Their clinic's dashboard, patients and appointments (feed data, book, complete/cancel) | Same `clinicId` scoping; role check blocks the rest |
| Assistant | Cannot change settings, clinic profile, team, plan/billing, or manage users | `requireRole("owner")` on those routes + hidden in the UI |
| Any clinic user | Nothing from another clinic — not even by guessing an id | Ownership check on every record access (closes the current cross-record hole) |
| Nirakar (super admin) | Everything: any clinic's patients, appointments, revenue, payments; approve / cancel / change plan; sync from sheet | Separate admin functions with explicit `asAdmin: true`; each call writes an `auditLogs` row |
| Nobody | Read another clinic's data through the normal API | No unscoped queries in shared code — admin paths are the only exception |
| Login | Refused while `planStatus = "pending"` (403 "awaiting approval"); refused when trial expired / `past_due` for writes (402, reads allowed) | Checked in the auth + plan middleware, not in the frontend |

---

## 11. Lifecycle flows

**Signup → approval → trial → Basic**
1. Doctor signs up → `clinics` row created (`planStatus: "pending"`, no trial yet) + `users` row (role `"owner"`) → registry row written to the sheet (status `pending`, best-effort). The owner adds assistants later from Settings → Team.
2. Login attempt while pending → 403 "awaiting approval".
3. Nirakar approves (developer dashboard or sheet) → `planStatus: "active"`, `trialEndsAt = now + 7 days`, `auditLogs: clinic.approved`, sheet row updated.
4. Trial ends → `planStatus: "past_due"` → dashboard read-only + upgrade prompt (data never deleted).
5. Clinic pays ₹399 by UPI → Nirakar records a `payments` row → `plan: "basic"`, `planStatus: "active"`, `subscriptionEndsAt = now + 30 days`, `auditLogs: plan.changed`.

**Sheet sync:** "Sync from sheet" in the developer dashboard pulls rows via Apps Script and updates `planStatus`/`plan` in the DB; approving in the sheet starts the trial exactly like approving in the dashboard.

---

## 12. What this design deliberately defers (Phase 2)

- Additional doctors per clinic (schema ready: `users.role`, `clinicId`; assistants already in v1)
- Per-clinic public pages + subdomains (schema ready: `clinics.slug`)
- Razorpay / UPI autopay (schema ready: `payments`, `subscriptionEndsAt`)
- Appointment sync to sheets (patients only in v1)
- Patient portal / patient login (no patient auth in v1)

---

## 13. Desktop (Electron) note

The offline desktop shell keeps the JSON store (`backend/data/db.json`) with the **same shapes** (`clinicId` everywhere) but a single local clinic only. Desktop and SaaS do not sync in v1. The hosted SaaS must run with `REQUIRE_MONGO=true` so a missing Atlas connection fails loudly at boot instead of silently falling back to a local JSON file.
