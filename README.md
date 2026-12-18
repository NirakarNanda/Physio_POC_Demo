# MoveWell Physiotherapy Studio — POC

Full-stack demo POC for a physiotherapy clinic: **Next.js frontend** + **Express/MongoDB backend**,
session-cookie doctor auth, patient CRUD, appointments, revenue, settings.

## Local demo clinic

`npm run seed` (in `backend/`) creates a local demo clinic with sample
patients so you can explore the product. The demo login credentials live in
your own `backend/.env` (`DEMO_DOCTOR_EMAIL` / `DEMO_DOCTOR_PASSWORD`) —
they are deliberately not published here or shown in the app. The demo
clinic is isolated from real clinics (marked `isDemo`, excluded from public
booking, labelled DEMO in the developer dashboard). **Never run the seed
against a production database.**

## Quick start (demo runs offline — no Atlas needed)

```bash
# 1. Backend (port 5000)
cd backend
npm install
npm run seed     # creates demo doctor + 12 physio patients (works without MONGODB_URI)
npm run dev

# 2. Frontend (port 3000) — start AFTER the backend
cd ../frontend
npm install
npm run dev
```

Then open http://localhost:3000 — the landing page, log in at **/login** with the demo login
from your `backend/.env`, explore **/dashboard**, **/patients**, and **/settings**.

> **Login shows 401?** The demo doctor is missing from the store the server is reading.
> Run `npm run seed` in `backend/`, then restart the server. The server prints
> `[db] users=N` at startup — it must not say `users=0`.

> **Port 5000 already in use?** A stale server is still running. In PowerShell:
> ```powershell
> netstat -ano | findstr :5000
> taskkill /PID <pid> /F
> ```
> Or run the backend on another port: `$env:PORT=5001; npm run dev`
> (then set `$env:NEXT_PUBLIC_API_URL="http://localhost:5001"` before starting the frontend).

## What's inside

- **Landing** — minimalist pastel: a cinematic animated-film-style illustration
  (`public/hero-physio-animated.jpg`) of a guided shoulder-rehab session in a
  rounded card with slow Ken Burns drift and floating glass chips; practice
  marquee, six pastel practice cards with fees, doctor band, and CTA.
  Doctor Login CTA in the nav.
- **Login** — split screen: editorial physio-clinic photo panel + "Welcome back"
  clinic login card (owner or assistant, forgot-password flow included).
- **Dashboard** — greeting, stat cards (today's appointments, patients, monthly
  revenue, follow-ups), today's appointment list with Complete/Cancel, weekly
  visits chart, upcoming visits strip, book-appointment modal with fee auto-fill.
- **Patients** — search/filter, add/edit modal, delete, CSV export.
- **Settings** — treatment price list, working hours, clinic profile.
- **Theme** — light/dark toggle, persisted in localStorage (dark default).

## Project layout

```
frontend/   Next.js 16 + React 19 + Tailwind v4 + GSAP
  app/      / (landing)  /login  /dashboard  /patients  /settings
  lib/      api.ts (NEXT_PUBLIC_API_URL, default http://localhost:5000), auth hooks,
            fonts.ts, gsap.ts, csv.ts, settings.tsx
  components/ Logo (SVG pulse mark), PotScene (orchid + butterflies), JointBuddy,
              AppShell, BookAppointmentModal, PatientModal, Toast, StatusBadge,
              PasswordField, AmbientBackground, theme/ (ThemeProvider + ThemeToggle)

backend/    Express + TypeScript
  src/      index.ts (EADDRINUSE-friendly), config.ts, types.ts, seed.ts
  src/db/   mongoRepo.ts / jsonRepo.ts  (repository interface, offline-first)
  src/routes/ auth.ts (login/me/logout/change-password), patients.ts, appointments.ts
  data/db.json  offline JSON store (created at runtime when MongoDB is unreachable)

desktop/    Electron shell (optional offline desktop build)
```

## Backend env

```bash
# backend/.env — copy from .env.example
MONGODB_URI=                  # empty = offline JSON-file store at ./data/db.json
ADMIN_EMAIL=you@example.com   # developer login email (see ADMIN_EMAILS below)
ADMIN_PASSWORD=<redacted>
DEMO_DOCTOR_EMAIL=            # local demo clinic only (seed); never seed production
DEMO_DOCTOR_PASSWORD=<redacted>
SESSION_SECRET=<redacted>
PORT=5000
FRONTEND_URL=                 # production CORS origin + base URL for email links; dev reflects any localhost
```

If `MONGODB_URI` is set but unreachable, the server falls back to the JSON store
with a warning — **seed and server must use the same store**, or login 401s.

## API contract

- `POST /api/auth/login {email,password}` → `{ok, user}` (session cookie)
- `GET /api/auth/me` → `{ok, user}` / 401
- `POST /api/auth/logout` · `POST /api/auth/change-password`
- `GET /api/patients?search=&status=` → `{patients:[...]}` (auth required)
- `POST /api/patients` · `PUT /api/patients/:id` · `DELETE /api/patients/:id`
- `GET /api/appointments/today` → `{appointments:[...]}`
- `POST /api/appointments` · `PATCH /api/appointments/:id`
- `GET /api/appointments/revenue?month=YYYY-MM` → `{total, count}`

Patient fields: `name, age, phone, email?, treatment, status (active|completed|follow-up), nextVisit, notes`.

## Multi-clinic SaaS (v1)

The POC is now a multi-clinic subscription product. Full spec: [SAAS_PLAN.md](./SAAS_PLAN.md); database spec: [DB_DESIGN.md](./DB_DESIGN.md).

- **Clinic Login, not doctor login.** The clinic is the account. The owner (doctor who signed up) or an assistant signs in with their own email + password on the same page. Assistants feed data day to day (dashboard/patients/appointments, full CRUD) but cannot change settings, clinic profile, team, plan or billing — enforced in the backend (`requireRole("owner")`) and hidden in the UI.
- **Approval gate.** `POST /api/auth/signup` creates a pending clinic (7-day trial starts on approval, not signup). Login refuses pending/cancelled clinics with 403 "awaiting approval". Approve from the developer dashboard or the Google Sheet registry.
- **Plans.** Trial 7 days (full features) → Basic ₹399/mo. Payments are manual UPI in v1 — Nirakar records them from the developer dashboard (`POST /api/admin/clinics/:id/payments`), which activates/extends Basic by 30 days. Expired trial / past_due → read-only (GETs allowed, writes 402).
- **Developer dashboard** (`/admin`, super-admin only): all clinics with status pills and trial countdowns, approve/cancel, drill into any clinic's patients/appointments/revenue (read-only), record payments, "Sync from sheet". Every admin action is audit-logged.
  - **Developer login (the entry point).** A dedicated sign-in at `/admin/login` — separate from Clinic Login, with its own session that carries no clinic and can never touch clinic routes. Find it via the small "Developer login →" link under the Clinic Login card and in the landing footer. Enable it in `backend/.env`: `ADMIN_EMAILS` (comma-separated developer emails) + `ADMIN_PASSWORD` (strong password, backend `.env` only, never committed). Without them, `/admin/login` answers 503 "Admin login is not configured" and the backend logs a warning at boot. No clinic sign-in — however allow-listed — can reach `/admin` anymore.
- **Tenancy.** Every record is scoped by `clinicId`; `/:id` lookups are `findOne({ clinicId, id })`. Admin reads bypass tenancy only through explicit `asAdmin` service functions, audit-logged. Patients are soft-deleted (`deletedAt`).
- **Sheet registry.** Signup writes a row (best-effort) to the Google Sheet via Apps Script; `GET /api/admin/registry-sync` pulls sheet rows and pushes missing clinics. See [google-apps-script/Code.gs](./google-apps-script/Code.gs). The backend tolerates an unset `APPS_SCRIPT_URL` — signup never blocks on the sheet.

### SaaS env (backend/.env)

- `ADMIN_EMAILS` — comma-separated developer (super-admin) emails for the developer login (`/admin/login`) and `/api/admin`; falls back to `ADMIN_EMAIL`.
- `ADMIN_PASSWORD` — developer login password (strong, backend `.env` only, never committed). Checked timing-safe; wrong credentials answer a generic 401. This is NOT the demo clinic password.
- `DEMO_DOCTOR_EMAIL` / `DEMO_DOCTOR_PASSWORD` — local demo clinic login used by the seed. Credentials live only in `backend/.env`; never seed a production database.
- `APPS_SCRIPT_URL` — Apps Script web-app `/exec` URL for the clinic registry (optional; signup works without it).
- `REQUIRE_MONGO=true` — hosted SaaS: fail loudly at boot if Atlas is unreachable instead of silently falling back to the JSON file.

## Rename map (to rebrand this POC for a real clinic)

| Replace | Where |
|---|---|
| `MoveWell` / `movewell` | `frontend/components/Logo.tsx`, `frontend/app/*`, `backend/src/*`, `desktop/*` |
| `doctor-portrait.jpg`, `physio-clinic-editorial.jpg` | `frontend/public/` |
| demo doctor email default | `backend/src/seed.ts`, `backend/.env.example` (`DEMO_DOCTOR_EMAIL`) |
| `TREATMENTS` + `FEE_BY_TREATMENT` | `frontend/lib/api.ts`, `backend/src/routes/patients.ts`, `backend/src/seed.ts` |

## Notes

- CORS in dev reflects any `http://localhost:<port>` / `127.0.0.1` origin with credentials.
- `express-session` uses the default in-memory session store — fine for the demo; swap in a Mongo store for production.
- No real secrets are committed — `.env` is gitignored, only `.env.example` ships.

## License

MIT — see [LICENSE](./LICENSE). © 2026 Nirakar Nanda.
