# MoveWell SaaS Plan — multi-clinic physiotherapy subscriptions for India

Date: 2026-12-11 · Status: **plan only — no code written, nothing committed**
**Database spec:** [`DB_DESIGN.md`](DB_DESIGN.md) is the single source of truth for the database (6 collections, indexes, soft deletes, auditLogs, payments ledger, admin bypass) — this plan defers to it for all DB design.
Source repos surveyed (read-only):
- MoveWell POC — `~/workspace/projects/Physio_POC/` (git `main` @ `7520d4b`, clean)
- Healing_Here — `~/workspace/repos/Healing_Here/` (git `main`, ahead 3 local commits: `bed92de`, `73aa809`, `1d197ab`)

## Headline findings (read before the detail)

1. **MoveWell is single-tenant everywhere.** There is no `clinicId` in any type, any
   repo method, or any session. The "clinic" is implied: one doctor, one patient list,
   one appointment list. Multi-tenancy is a data-model change first, UI second.
2. **The Healing_Here clone's dashboard is a stub.** `src/app/(app)/dashboard/page.tsx`
   renders literally `<div>page</div>`. The real dashboard features the user wants ported
   (PT report, WhatsApp send, Google Sheets sync) do **not** live in this clone — they live
   in **HealingHere_POC** (`github.com/NirakarNanda/HealingHere_POC`, commits `1befc16`,
   `a54b23b`, `f3d1557`, `c4bd870`, Dec 2026), which is **not cloned locally**. Step 0 of
   the port is: `git clone` HealingHere_POC. What the local Healing_Here clone *does*
   contribute: public appointment booking + email notification, the `clinic.ts`
   single-source-of-truth pattern, and the Google-reviews shelf.
3. **MongoDB is the only viable SaaS store.** MoveWell's JSON fallback
   (`backend/src/db/jsonRepo.ts`, `backend/data/db.json`) is a per-install single-clinic
   file. It stays for the Electron desktop shell; the hosted SaaS must run MongoDB Atlas
   with `clinicId`-scoped collections. One shared Atlas cluster, not one DB per clinic.
4. **The Google Sheet registry should reuse the proven Apps Script pattern** from
   HealingHere_POC (backend `POST`s a row to an Apps Script `/exec` URL on signup),
   not the Sheets API — no service-account keys to manage, and Nirakar already owns and
   operates that exact setup. See §C.

---

## A. MoveWell today — architecture as surveyed

### Stack & layout

| Layer | Tech | Entry / notes |
|---|---|---|
| Frontend | Next.js 16 (App Router), React 19, Tailwind v4, GSAP, recharts | `frontend/app/` — `page.tsx` (landing), `login/page.tsx`, `dashboard/page.tsx`, `patients/page.tsx`, `settings/page.tsx` |
| Backend | Express 4 + TypeScript, `express-session` cookies | `backend/src/index.ts` — mounts `/api/auth`, `/api/patients` (behind `requireAuth`), `/api/appointments` (behind `requireAuth`) |
| Data | Mongoose **or** JSON-file fallback | `backend/src/db/index.ts` — uses Mongo when `MONGODB_URI` is set and reachable, else silently falls back to `backend/data/db.json` (`jsonRepo.ts`) |
| Desktop | Electron shell (copied from Dental_POC) | `desktop/` — serves the static-exported frontend from the backend on one origin; fully offline, empty clinic on first launch |
| Auth transport | Session cookie `movewell.sid`, `httpOnly`, 12 h, `sameSite: lax` | `backend/src/config.ts` (cookie name only), `backend/src/index.ts` (session config) |

### Auth model — `backend/src/routes/auth.ts`, `backend/src/middleware/auth.ts`

- `POST /api/auth/login` — looks up doctor by email (`getDoctorByEmail`), `bcrypt.compare`,
  stores `{ name, email }` in the session. **No doctor id, no clinic id in the session.**
- `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/change-password` (min 8 chars,
  must differ). **No signup/register endpoint at all.**
- `requireAuth` (`middleware/auth.ts`) only checks `session.user.email` exists.
- Frontend: `frontend/lib/api.ts` (`login`, `me`, `logout`, `changePassword`), `frontend/lib/auth.ts`
  (`useRequireAuth` guard), `frontend/app/login/page.tsx`. Login page has **no "Sign up" link**.
- Password hashing: `bcrypt` (hash rounds 10) in `auth.ts` / `seed.ts`.

### Data model — `backend/src/types.ts` (the single source of truth for both repos)

```ts
Doctor     { email, name, passwordHash }                    // no id, no clinicId
Patient    { id, name, age, phone, email?, treatment, status: active|completed|follow-up,
             nextVisit, notes, createdAt }                  // no clinicId
Appointment{ id, patientId, patientName, date: yyyy-mm-dd, time: HH:MM,
             treatment, fee: ₹, status: scheduled|completed|cancelled, createdAt } // no clinicId
```

- Repository interface `Db` (`types.ts`) exposes unscoped methods: `getPatients()`,
  `getAppointments()`, `getDoctorByEmail()`, `upsertDoctor()`, etc. Both implementations
  (`backend/src/db/mongoRepo.ts` — Mongoose schemas `Doctor`/`Patient`/`Appointment`;
  `backend/src/db/jsonRepo.ts` — in-memory + `db.json`, shape `FileDbShape`) implement it.
- **Single-tenant assumptions to remove:** every `find({})` in `mongoRepo.ts`
  (`getPatients`, `getAppointments`), every array scan in `jsonRepo.ts`, and every route
  handler in `routes/patients.ts` / `routes/appointments.ts` assumes the whole store
  belongs to the one logged-in doctor. There is no ownership check on `PUT /:id` /
  `DELETE /:id` / `PATCH /:id` — any authenticated session can touch any record.
- Validation: `routes/patients.ts` — fixed `TREATMENTS` set (10 physio treatments,
  also duplicated in `frontend/lib/api.ts`); `routes/appointments.ts` — date/time regexes,
  fee default ₹500, `GET /revenue?month=` sums non-cancelled fees.

### Routes / pages and what they do

| Frontend page | Backend used | Features |
|---|---|---|
| `app/page.tsx` (landing) | — | Minimalist pastel hero, animated-film illustration (`public/hero-physio-animated.jpg`, Ken Burns drift), practice marquee, 6 practice cards w/ fees, doctor band, CTA |
| `app/login/page.tsx` | `POST /api/auth/login` | "Clinic Login" — email + password; owner or assistant, role in session; no signup |
| `app/dashboard/page.tsx` | `todayAppointments`, `listPatients`, `monthRevenue` | 4 stat cards (today's appts, total patients, month revenue ₹, pending follow-ups), today's appointments w/ Complete/Cancel, weekly visits bar chart (recharts), upcoming visits, booking modal (`components/BookAppointmentModal.tsx`) |
| `app/patients/page.tsx` | `listPatients?search&status`, create/update/delete | Search (name/phone/treatment), status filter, sort, add/edit modal (`components/PatientModal.tsx`), delete, CSV export (`lib/csv.ts`) |
| `app/settings/page.tsx` | `changePassword` only | 4 sections (`lib/settings-sections.ts`): Booking defaults (default fee), Appearance (theme), Data export (CSV patients + appointments), Security (change password) |
| `components/AppShell.tsx` | — | Sidebar nav: Dashboard / Patients / Settings; mobile nav; sign-out |

### Settings storage — important gotcha

Clinic settings are **per-browser, not per-clinic**: `frontend/lib/settings.tsx` stores
`{ defaultFee: 500 }` in `localStorage` under key `movewell-settings`. In SaaS this must
move server-side onto the Clinic record (see §C), or every doctor's browser will disagree
about fees.

### Seed data — `backend/src/seed.ts`

- One doctor: `doctor@movewell.physio` / `demo1234`, "Dr. Arjun Rao"
  (env-overridable via `ADMIN_EMAIL` / `ADMIN_PASSWORD`). Also hard-coded as the desktop
  first-launch account in `backend/src/index.ts` (`DESKTOP_DOCTOR_*`).
- 12 demo patients (Indian names, physio notes) + one appointment per patient derived from
  `nextVisit`; fees by treatment (`FEE_BY_TREATMENT`, ₹500–1000). Idempotent: skips when
  records already exist.
- Startup log contract: `[db] mode=...`, `[db] doctors=N patients=N` (`backend/src/index.ts`).

---

## B. HealingHere feature inventory — what exists and where

### B1. In the local Healing_Here clone (`~/workspace/repos/Healing_Here/`)

This is primarily a **public marketing site + public booking**, Next.js 14, Mongoose, JWT.

| Feature | What it does | Files |
|---|---|---|
| Public clinic site | Hero, CTA, recovery story, achievements carousel (patient-recovery videos), key services, education, contact form, services w/ prices, Google reviews shelf (57 verbatim reviews, 132 total, 5.0★, Behance-style 3D shelf w/ clinic photo covers + 1 s autoplay), address + hours, footer | `src/app/page.tsx`, `src/components/{hero,CTA-Section,RecoverySection,Acheivement,keyServices,Education,Contact,ServiceSection,Review,Address,Footer,header}.tsx` |
| Clinic content as code | **Single source of truth** for brand, doctor credentials (BPT, MPT (Orthopedic), Reg-PT00369), phone +91 80932 84536, address, hours, services + prices, achievements, reviews | `src/config/clinic.ts` (`CLINIC`, `SERVICES`, `ACHIEVEMENTS`, `REVIEWS`, `REVIEW_PHOTOS`) |
| Login | Email + password, zod validation (incl. strong-password regex), JWT signed 1 h, set as cookie `token` (**`httpOnly: false` — weaker than MoveWell's session; do not copy**) | `src/app/login/page.tsx`, `src/app/api/login/route.ts`, `src/model/user.model.ts` (`{email, password}` only, no clinic) |
| Route guard | Redirects to `/login` when no `token` cookie; redirects logged-in users from `/login` to `/dashboard` | `src/middleware.ts` (matcher: `/`, `/login`, `/dashboard`) |
| Public appointment booking | Patient submits name/phone/email/date/service/problem/message/policy → saved to Mongo → **email sent to clinic inbox** (`healinghere18@gmail.com`) via nodemailer | `src/app/api/bookAppointment/route.ts`, `src/model/appointment.model.ts`, `src/helper/AppointmentMail.ts`, `src/config/mailer.ts` (env `MAIL_HOST/MAIL_USER/MAIL_PASS`) |
| Dashboard | **STUB — `<div>page</div>` only. There is no dashboard here.** | `src/app/(app)/dashboard/page.tsx`, `src/app/(app)/layout.tsx`, `src/app/(app)/home/page.tsx` |
| DB | Mongoose, `connectDB()`; **calls `process.exit(1)` on failure** (no offline fallback) | `src/database/dbConfig.ts` |
| Reviews data | 57 written Google reviews verbatim + counts, loaded in `clinic.ts` | `src/config/clinic.ts`, `src/helper/review.ts` |

**Do NOT port from this clone:** the JWT login (MoveWell's `httpOnly` session cookie is
strictly better), the 1-hour token, the hard-coded clinic inbox, the stub dashboard.

### B2. In HealingHere_POC — NOT in the local clone (clone first; see §E step 0)

Per project memory (Dec 2026 work, pushed to `NirakarNanda/HealingHere_POC` main), the
real dashboard features live here. File names below are from that work; verify against the
clone in step 0 — do not assume them blindly.

| Feature | What it does | Source (HealingHere_POC) |
|---|---|---|
| PT report — data model | Per-patient report fields: height, weight, observation, advice, electrotherapy list, exercise-therapy list, pain score, duration, reps; treatment catalogue (Electrotherapy: IFT, TENS, Ultrasound, IR, Traction cervical/lumbar, Laser, MS muscle stimulator, VMS, Micro, Ultra Raiz, Russian current, Diadynamic; Exercise: resisted, muscle strengthening, MET, PNF, flexibility/stretching, balance/neuromuscular) | `PtReportFields` shared editor (in Add/Edit Patient form + report dialog); Sheet columns `height, weight, observation, advice, electrotherapy, exerciseTherapy` |
| PT report — render/print | One-page A4 printable report w/ clinic header (doctor credentials, reg no., address, phone) + Google review link; print CSS fix (was 4 sheets — app layout height leaked into print); verified 1 page via headless Chromium print-to-PDF and jsPDF for typical/maximal/extreme reports | Report dialog component + print CSS + jsPDF one-page PDF download |
| PT report — WhatsApp send | **Free "Save & Send" flow:** validates registered phone, builds `wa.me/<number>?text=<summary>`, opens it; one-page PDF download alongside. Deliberately NOT WhatsApp Business API (explored: Meta Cloud API / BSP, India utility ≈ ₹0.115/msg + GST, BSP ₹1,500–3,000/mo — user chose free wa.me) | Report dialog "Save & Send on WhatsApp" |
| PT report — suggestion chips | Quick-pick chips for problem cases, observation, advice, instructions, custom exercise names; toggle / no-duplicate / exclusive pain-score, duration, reps | Report editor components |
| Google Sheets two-way sync | Frontend keeps local patient store w/ sync states `PENDING / SYNCED / FAILED / SYNCING`; push-then-pull on login, Manual Sync Now, Retry; deletions propagate; failed sheet cleanup stays in retry queue and backend sheet errors surface in UI | Frontend sync layer + backend sheet endpoint |
| Sheets — Apps Script | `Code.gs` web app: `HEADERS` array, patient upsert, DOB→age backfill (`backfillAge_`, `maybeBackfillAgeOnce_`, idempotent, script properties flag); backend calls its `/exec` URL via env `APPS_SCRIPT_URL` | `google-apps-script/Code.gs` (note: repo copy still has placeholder `SPREADSHEET_ID` — the live deployment holds the real one; redeploy as a **new version of the existing deployment**, never a new `/exec` URL) |
| Deployment note | Frontend auto-deploys from GitHub (Vercel Git-linked); backend is **not** Git-linked — manual Vercel deploy per release; backend `/api/health` + MongoDB check | — |

---

## C. Multi-tenancy design

### C1. Data model — add `Clinic`, scope everything by `clinicId`

New types in `backend/src/types.ts` (extend, don't rewrite):

```ts
Clinic {
  id: string;
  name: string;                 // clinic display name
  doctorName: string;           // owner doctor
  email: string;                // owner login email (unique)
  phone: string;                // +91 validated, also the WhatsApp number
  city: string; state?: string; address?: string;
  registrationNo?: string;      // e.g. PT council reg, optional
  plan: "trial" | "basic" | "pro";
  planStatus: "active" | "past_due" | "cancelled";
  trialEndsAt: string;          // ISO; 7 days from signup (decided 2026-12-11)
  subscriptionEndsAt?: string;  // set when Nirakar activates a paid plan
  createdAt: string;
  sheetRowId?: string;          // row in Nirakar's registry sheet (audit link)
  isDemo?: boolean;             // the seeded demo clinic
}
User { ..., clinicId: string, role: "owner" | "assistant" }  // a user belongs to exactly one clinic (v1); login is per clinic — owner (doctor) or assistant
Patient { ..., clinicId: string }
Appointment { ..., clinicId: string }
```

  - **Session carries the tenant:** `req.session.user = { name, email, userId, clinicId, role }`
  (`backend/src/middleware/auth.ts` — extend `SessionData`; `routes/auth.ts` login).
  Login is "Clinic Login": owner (doctor) or assistant, same page, role in the session;
  assistants get patients/appointments/dashboard, owners get everything (see DB_DESIGN.md §5, §10).
- **Repo layer enforces tenancy:** every `Db` method takes `clinicId`
  (`getPatients(clinicId)`, `getAppointments(clinicId)`, `getPatientById(clinicId, id)`,
  `createPatient(clinicId, input)` …). In `mongoRepo.ts`: add `clinicId` to all three
  schemas + compound indexes `{ clinicId: 1, id: 1 }` (patients/appointments),
  `{ clinicId: 1, email: 1 }` (doctors); replace `find({})` with `find({ clinicId })`.
  In `jsonRepo.ts`: same filter on the in-memory arrays — but see C4: JSON stays
  desktop-only.
- **Routes never trust the client for tenancy:** `clinicId` comes only from the session.
  Any `/:id` lookup must be `findOne({ clinicId, id })` — this closes the current
  cross-record hole (§A). Add a `requireClinic` guard after `requireAuth` in
  `backend/src/index.ts` (or fold the check into `requireAuth`).
- **Per-clinic settings move server-side:** `defaultFee`, treatment price list, working
  hours, clinic branding (name, phone, address, doctor credentials, Google review link)
  become fields on `Clinic` (replacing `frontend/lib/settings.tsx` localStorage and the
  Healing_Here `src/config/clinic.ts` hard-coded pattern). Settings page
  (`frontend/app/settings/page.tsx`) gets a new "Clinic profile" section backed by
  `GET/PATCH /api/clinics/me`.
- **Per-clinic treatment catalogue:** the fixed 10-treatment set in
  `routes/patients.ts` (`TREATMENTS`) and `frontend/lib/api.ts` becomes the *default*
  catalogue; each clinic can edit its own list + fees (stored on `Clinic.treatments[]`).
  The PT report's electrotherapy/exercise lists (§B2) are per-clinic editable the same way.

### C2. Signup flow (new)

1. **Landing CTA** — `frontend/app/page.tsx`: add "Register your clinic" beside
   "Doctor Login" → new `frontend/app/signup/page.tsx`.
2. **Signup form** — clinic name, owner doctor name, email, phone (+91), city,
   password (≥ 8 chars, reuse the change-password rule from `routes/auth.ts`).
   Client validation mirrors Healing_Here's zod approach (`src/app/login/page.tsx`)
   but keep MoveWell's stack (no new form lib needed — plain controlled inputs like
   the login page).
3. **`POST /api/auth/signup`** (new, `backend/src/routes/auth.ts`):
   - Validate; reject duplicate email (`409` — check across all clinics, email is
     globally unique).
   - `bcrypt.hash(password, 10)`; create `Clinic` (`plan: "trial"`, `planStatus: "pending"`,
     NO trial yet) + `User` (`clinicId`, role `"owner"`) in one step; on Mongo
     failure roll back the clinic (or use a transaction — single Atlas cluster, so a
     session transaction is available; v1 may do ordered creates + compensating delete).
   - **Write the registry row** (see C3) — fire-and-forget with failure logged, never
     blocking signup (a failed sheet write must not fail a paying-customer signup;
     surface it in an admin retry view).
   - **DECIDED 2026-12-11 — approval gate: NO auto-login and NO trial on signup.**
     The clinic is created with `planStatus: "pending"` and the signup response says
     "waiting for approval". Login is refused (`403`, "awaiting approval") while
     `planStatus` is `pending`. Only when Nirakar approves (developer dashboard §C5
     or sheet sync) does `planStatus` become `active` AND the 7-day trial start
     (`trialEndsAt = approval time + 7d`).
4. **Login stays as-is** (`POST /api/auth/login`) but session now includes `clinicId`;
   `GET /api/auth/me` returns the clinic summary too (plan, trial days left) so the
   frontend can show trial status and gate features.
5. **Approval also gates the trial clock** — the 7 days run from approval, not signup,
   so a clinic waiting 3 days for approval still gets a full 7-day trial.
6. **Demo clinic:** keep the seeded demo doctor/patients as a separate clinic
   (`isDemo: true`, `doctor@movewell.physio` / `demo1234`) so the public demo still works
   and never mixes with real clinics' data. `seed.ts` gains a `--demo` path that creates
   the demo clinic + its 12 patients + appointments with `clinicId` set.

### C3. Google Sheet registry — recommended wiring

**Recommendation: Apps Script web app, write-on-signup (same pattern as HealingHere_POC).
Do not use the Sheets API.**

| Option | How it works | Verdict |
|---|---|---|
| **A. Apps Script `/exec` (recommended)** | Signup handler `POST`s `{ clinicName, doctorName, email, phone, city, plan, createdAt, status: "pending" }` to the Apps Script URL (env `APPS_SCRIPT_URL`); `Code.gs` appends a row to Nirakar's sheet. A `GET` on the same script returns rows for an admin view. | **Use this.** Already proven in HealingHere_POC (two-way patient sync + DOB→age backfill on the same mechanism); no service-account keys, no OAuth dance, Nirakar already publishes/owns these deployments; sheet stays human-editable. |
| B. Sheets API + service account | Backend uses `googleapis` with a JSON key to append/read rows. | More moving parts (key storage/rotation, sharing the sheet with the service account, quota handling) for zero user-visible benefit. Reject for v1. |
| C. Sheet as the *live* source of truth (app reads approval from sheet on every login) | Login checks sheet status before allowing access. | Reject: couples login latency/availability to Sheets + Apps Script; approval is a human step that belongs in the app's admin view with the sheet as the audit mirror. |

- **Sheet columns (proposed):** `clinicId | clinicName | doctorName | email | phone | city |
  plan | trialEndsAt | status (pending/active/past_due/cancelled) | createdAt | notes`.
  Status is maintained by Nirakar in the sheet; a small admin sync (`GET /api/admin/registry-sync`,
  Nirakar-only, reads the Apps Script `GET` and updates `Clinic.planStatus`) mirrors it back
  into the app. Approving in the sheet (status → active) starts the trial the same way
  approving in the developer dashboard does (§C5). The sheet stays the registry of record;
  login itself never calls the sheet — it only reads `Clinic.planStatus` in the DB.
- **New files:** `backend/src/lib/sheets.ts` (Apps Script client: `appendClinicRow`,
  `fetchRegistryRows`, timeout + failure logging), `google-apps-script/Code.gs` (new,
  copied/adapted from HealingHere_POC's `Code.gs` — `HEADERS`, `doPost` append, `doGet` list),
  `backend/src/routes/admin.ts` (registry sync + clinic list; protected by an `ADMIN_EMAIL`
  env allow-list, not by a new role system).
- **Failure handling:** sheet write is best-effort; on failure log + store
  `clinic.sheetRowId = null` and queue a retry (reuse the `PENDING/FAILED` retry-queue
  idea from HealingHere_POC's sync layer, §B2). Signup never fails because Sheets did.

### C5. Developer dashboard (Nirakar-only admin) — ADDED 2026-12-11 (user)

A dedicated admin area for Nirakar to check every clinic's details and approve them.
It is the human counterpart of the sheet registry — same data, clickable.

- **Route:** `frontend/app/admin/page.tsx` (new), behind the same `ADMIN_EMAIL`
  env allow-list as `routes/admin.ts` (see §C3): a signed-in user whose email is in
  the allow-list can open it; everyone else gets 403. No separate admin login system in v1.
- **What it shows (one row per clinic):** clinic name, doctor name, email, phone, city,
  plan (trial/basic), status (pending/active/past_due/cancelled), trial days left,
  patient count, signup date, sheet row link/status (row written? pending retry?).
  Row expands (or a detail view) to show the full record: address, registration no.,
  `clinicId`, `createdAt`, `trialEndsAt`, `subscriptionEndsAt`.
- **Actions:** Approve (sets `planStatus: active`, starts the 7-day trial,
  `trialEndsAt = now + 7d`, mirrors status back to the sheet row), Reject / Cancel
  (sets `cancelled`; login stays refused), and a "Sync from sheet" button
  (`GET /api/admin/registry-sync`) that pulls Nirakar's sheet edits into the app.
- **New backend:** `backend/src/routes/admin.ts` — `GET /api/admin/clinics`
  (list + patient counts), `GET /api/admin/clinics/:id`, `POST /api/admin/clinics/:id/approve`,
  `POST /api/admin/clinics/:id/cancel`, `GET /api/admin/registry-sync`.
  All behind `requireAdmin` middleware (session email ∈ `ADMIN_EMAIL` list).
- **Frontend:** `frontend/app/admin/page.tsx` + `frontend/lib/api.ts` admin calls;
  add an "Admin" link in `AppShell` visible only to allow-listed emails.

### C4. What runs where

- **Hosted SaaS (web):** MongoDB Atlas only. `backend/src/db/index.ts` — add an env
  `REQUIRE_MONGO=true` for the SaaS deployment so a missing/unreachable Atlas fails
  loudly at boot instead of silently falling back to a local JSON file (the silent
  fallback is a demo convenience that would hide a production outage and split data).
- **Electron desktop:** unchanged single-clinic offline mode on the JSON store; it now
  creates *one* clinic record (`isDemo`-style local clinic) instead of a bare doctor.
  Desktop and SaaS do not sync in v1 — say so explicitly to users.
- **Frontend:** one deployment serves all clinics (no per-clinic subdomains in v1;
  tenancy is session-based). Per-clinic branding (clinic name in `AppShell`, logo,
  colors) comes from `GET /api/clinics/me` — no hard-coded "MoveWell Physiotherapy
  Studio" strings in the app shell after this change.

---

## D. Subscription model (data + gates; no payment collection in v1)

### Tiers — DECIDED 2026-12-11 (user): Trial 7 days free, then one paid plan only: Basic ₹399/mo. No Pro tier in v1.

| Tier | Price | Limits / features |
|---|---|---|
| **Trial** | ₹0, 7 days, full features | 1 doctor, up to 50 patients; PT reports + WhatsApp + Sheets sync included so clinics feel the value; expires to read-only + upgrade prompt |
| **Basic** | ₹399 / month | 1 doctor, up to 200 patients; patients, appointments, dashboard, CSV export, email booking notifications, PT report + WhatsApp send, Google Sheets sync, public booking page + email notifications, clinic branding |

### Where it lives

- **Data:** `Clinic.plan`, `Clinic.planStatus`, `Clinic.trialEndsAt`,
  `Clinic.subscriptionEndsAt` (§C1). Patient-count limit enforced by a count query in
  `POST /api/patients` (`402 Payment Required` + upgrade message when over the cap —
  use 402 so the frontend can distinguish it from a 400).
   **UPDATE 2026-12-11:** with only Trial + Basic, there are no feature gates between
   paid tiers — every feature is in Basic. The only gate is trial/plan expiry → read-only.
- **Gates — backend:** `backend/src/middleware/plan.ts` (new):
  `requireActiveSubscription` on all `/api/patients` + `/api/appointments` routes —
  expired trial / `past_due` → read-only mode (GETs allowed, writes 402).
  Plan→feature map in one place: `backend/src/lib/plans.ts`
  (`{ trial: [...all], basic: [...], pro: [...] }`).
- **Gates — frontend:** `GET /api/auth/me` returns `{ clinic: { plan, trialEndsAt } }`;
  `frontend/lib/api.ts` gains `me()` clinic data; gated UI (PT report button, WhatsApp
  send, Sheets sync, "Upgrade" banner) hidden/disabled by plan with an upgrade prompt
  linking to a pricing section on the landing page (`frontend/app/page.tsx` — new
  "Pricing" section, static in v1).
- **Payment (v1 — manual):** no payment gateway. Clinic pays Nirakar by UPI/bank;
  Nirakar flips `plan`/`subscriptionEndsAt` in the registry sheet (or the admin view,
  §C3) and the sync mirrors it into the app. **Razorpay / UPI-autopay is explicitly
  Phase 2** — do not build it now; the data model already carries the fields it will need.
- **Trial expiry UX:** 3 days before expiry show a banner; on expiry the dashboard
  becomes read-only with an "Upgrade to continue" card (data is never deleted).

---

## E. Porting plan — ordered, source → destination

**Status 2026-12-11: steps 0, 4, 5, 6, 7 BUILT + verified** (commit pending below).
HealingHere_POC cloned to `~/workspace/repos/HealingHere_POC`; PT report, WhatsApp,
Sheets patient sync and public booking + email all ported, typechecked, built and
smoke-tested (API 18/18, print-to-PDF exactly 1 A4 page for a typical and a maximal
report, cross-clinic isolation, sync degrades cleanly without `APPS_SCRIPT_URL`,
booking saves with `emailSent:false` when mail env is unset). Remaining: step 8
(clinic branding — partly done via Clinic profile/AppShell) and step 9 (Phase 2).

**Step 0 — fetch the real source (prerequisite for steps 4–6).** — DONE 2026-12-11:
cloned to `~/workspace/repos/HealingHere_POC`, PT-report + sync files verified on disk.

| # | Work | Source | Destination / change |
|---|---|---|---|
| 1 | **Multi-tenancy core** | — | `backend/src/types.ts` (+`Clinic`, `+clinicId` everywhere); `backend/src/db/mongoRepo.ts` + `jsonRepo.ts` (scoped queries, indexes); `backend/src/middleware/auth.ts` (session carries `clinicId`); `backend/src/routes/{patients,appointments}.ts` (tenant from session only); `backend/src/index.ts` (mount `requireClinic`) |
| 2 | **Signup + clinic model** | MoveWell `routes/auth.ts`, `seed.ts`; Healing_Here `src/app/login/page.tsx` (zod pattern) | New `POST /api/auth/signup` (`routes/auth.ts`); new `frontend/app/signup/page.tsx` + landing CTA (`app/page.tsx`); `seed.ts` demo-clinic path; `GET/PATCH /api/clinics/me` (new `routes/clinics.ts`) + "Clinic profile" settings section (`app/settings/page.tsx`, `lib/settings-sections.ts`) |
| 3 | **Sheet registry** | HealingHere_POC `google-apps-script/Code.gs` + `APPS_SCRIPT_URL` pattern | New `backend/src/lib/sheets.ts`, new `google-apps-script/Code.gs`, new `backend/src/routes/admin.ts` (Nirakar-only sync/list); signup calls `appendClinicRow` best-effort |
| 3b | **Developer dashboard + approval gate** | Plan §C5 | New `frontend/app/admin/page.tsx` + `backend/src/routes/admin.ts` (list/detail/approve/cancel/registry-sync) + `requireAdmin` middleware; login refuses `pending` clinics (403 "awaiting approval"); approval starts the 7-day trial |
| 4 | **PT report — DONE 2026-12-11** | HealingHere_POC PtReportFields editor + report dialog + print CSS + jsPDF | `frontend/components/PtReportDialog.tsx` + `PtReportFields.tsx` + `SuggestionChips.tsx`, `frontend/lib/report.ts` (pure helpers + jsPDF generator); `Patient` gains `problem` + `ptReport` (`types.ts`, both repos, Sheet columns); report button on `app/patients/page.tsx` row + dashboard; `GET /api/patients/:id/report` (scoped, returns patient + Clinic for the header); `jspdf` added. Model = HealingHere shape (`{treatment, instructions}[]`, height/weight strings, pain score as chips — NOT the reserved `painScore/duration/reps` fields; DB_DESIGN.md §6 updated). 1-page A4 via visibility/position print fix + measure-and-scale. Hardening: `clinic.settings?.googleReviewUrl` optional-chained (report lib ×2, dialog ×1). |
| 5 | **WhatsApp send — DONE 2026-12-11** | HealingHere_POC wa.me Save & Send flow | Inside `PtReportDialog.tsx`: phone validation (Indian 10-digit → `91…`), `wa.me/<phone>?text=<summary>` popup-safe open, PDF download alongside, native share sheet when available; **no** WhatsApp Business API in v1 (§B2 — cost decision already made) |
| 6 | **Google Sheets patient sync — DONE 2026-12-11** | HealingHere_POC sync layer + `Code.gs` | Server-first (no IndexedDB): `backend/src/routes/sync.ts` (`GET /status`, `POST /sync`), `frontend/lib/sync.ts` (PENDING/SYNCED/FAILED states, Sync Now, per-row dots, "Sheets not connected" badge); `google-apps-script/Code.gs` extended with `Patients` sheet (upsert keyed on `patientId`, delete, HEADERS incl. report columns); any patient edit re-queues PENDING; **patients only in v1**, appointments sync is Phase 2. Redeploy `Code.gs` as a new version of the same deployment (URL stable); `SPREADSHEET_ID` still to paste. |
| 7 | **Public booking + email — DONE 2026-12-11** | Healing_Here `src/app/api/bookAppointment/route.ts`, `src/helper/AppointmentMail.ts`, `src/config/mailer.ts`, `src/model/appointment.model.ts` | `GET /api/public/clinics` (active only) + rate-limited `POST /api/public/book` (20/15 min/IP, `?clinic=<slug>` or id); `backend/src/lib/mailer.ts` (nodemailer, env `MAIL_HOST/MAIL_PORT/MAIL_USER/MAIL_PASS` — optional, booking still saves and reports `emailSent`); booking lands as `scheduled` appointment (no patient record — clinic converts on arrival) + email to the clinic's own email (not a hard-coded inbox); "Book a visit" section on the landing page (clinic picker, treatment + fee, date/time slots, success confirmation) |
| 8 | **Clinic branding / content** | Healing_Here `src/config/clinic.ts` pattern | Replace hard-coded clinic strings with `Clinic` fields (§C1); `AppShell` shows clinic name; landing "doctor band" becomes per-clinic when viewed on a clinic page |
| 9 | **Defer to Phase 2 (do not port now)** | Healing_Here reviews shelf, achievements videos, public site sections | Per-clinic public profile pages w/ Google reviews + achievements; multi-doctor invites; Razorpay; appointment sync; per-clinic subdomains |

### Verification after each step (same bar as the POC)
`backend: npm run typecheck`, `frontend: npx tsc --noEmit && npm run build`, then a
headless smoke pass: signup → login → create patient → book → complete → revenue,
as a second clinic, proving no cross-clinic leakage (create in clinic A, assert invisible
to clinic B). The PT report keeps its 1-page-A4 check (headless print-to-PDF).

### Launch blockers — BUILT 2026-12-18 (user-approved)

Four gaps from the completeness audit, closed in one pass:

1. **Password reset + email verification.** `POST /api/auth/forgot-password`
   (always 200, no enumeration) → single-use token (SHA-256 hash + 1h expiry on
   the user record) emailed via the nodemailer mailer; `POST /api/auth/reset-password`
   redeems it, clears the hash and destroys the user's existing sessions
   (shared in-memory session store, `lib/sessionStore.ts`). Signup sends a
   verification email (24h token); `GET /api/auth/verify-email` marks
   `emailVerified`. **Non-blocking by design** — login/approval never depend on
   it; the developer dashboard shows verified/unverified so Nirakar sees it
   before approving. Recovery endpoints rate-limited (10/15 min/IP). With
   `MAIL_*` unset, reset/verify links are logged server-side (dev flow works).
   Frontend: `/forgot-password`, `/reset-password`, `/verify-email`, "Forgot
   password?" on Clinic Login.
2. **Demo account isolated.** `isDemo` already existed (seed + desktop
   first-launch); now the demo clinic is excluded from
   `GET /api/public/clinics` and rejected by `POST /api/public/book`, labelled
   DEMO in the developer dashboard, and its credentials are removed from the
   README and the login page (they live in `backend/.env` `DEMO_DOCTOR_EMAIL` /
   `DEMO_DOCTOR_PASSWORD`; never seed production). Demo login still works
   locally. This answers open question F2: the demo stays, but isolated and
   unpublished.
3. **Onboarding emails.** Signup confirmation ("registration received"),
   approval email (trial started, sign-in link, complete-your-profile first
   step) from both the dashboard approve path and sheet-sync approval, and a
   daily in-process trial check (`lib/trialReminders.ts`, unref'd interval):
   warning at ≤3 days left and a lapsed-trial email, each once, tracked via
   `trialWarningSentAt` / `trialExpiredEmailSentAt` (only stamped when the
   email actually sends, so configuring `MAIL_*` later still delivers).
   All best-effort — mail down never fails signup/approval/boot.
4. **Terms + Privacy Policy.** `/terms` and `/privacy`, tailored to this
   product (7-day trial, Basic ₹399/mo, manual UPI, read-only on expiry,
   clinic owns patient data, clinic = Data Fiduciary / MoveWell = Data
   Processor under the DPDP Act 2023, consent by the clinic, retention +
   deletion on cancellation, security measures). Footer links on the landing;
   "By registering you agree…" line on signup. Contact email is a placeholder
   (`support@movewell.example`) — replace before real launch, and get the text
   reviewed.

Still open from the audit: deployment (hosting + env), Apps Script live
deploy, Razorpay (Phase 2), appointments calendar page, tests/CI, login
rate-limiting.

---

## F. Open questions for the user (3)

1. **DECIDED 2026-12-11: approval gate — Nirakar approves.** Signup creates a pending
   clinic (row written to the sheet, status "pending"); no login, no trial until he
   approves via the developer dashboard or the sheet. Approval starts the 7-day trial.
   Plus a new requirement the same day: a developer dashboard for checking all clinic
   details (see §C5).**
2. **DECIDED 2026-12-18: demo stays, isolated.** The seeded demo clinic remains
   for local exploration but is marked `isDemo`, excluded from public booking,
   labelled DEMO in the developer dashboard, and its credentials are unpublished
   (backend/.env `DEMO_*` only; never seed production). See "Launch blockers".
3. **DECIDED 2026-12-11: Trial 7 days free, Basic ₹399/mo only — no Pro tier in v1.**
   Payment stays manual (UPI to you, you flip the plan); Razorpay is Phase 2.**
