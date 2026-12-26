# Placely — Career Hub

Placely is a full-stack career workspace for tracking job applications, scheduling and preparing for interviews, managing resume versions, and reviewing workspace activity and notifications. Admin-configurable governance (launch login gate, system announcements, account tiers) and an optional Gemini-powered interview-prep assistant round out the product.

## Architecture

```text
Root workspace
├── src/                     React 19 + Vite + Tailwind frontend (single-page Career Hub shell)
│   ├── components/          Sidebar, TopBar (notification center), ScheduleInterviewModal, Avatar
│   ├── services/            Typed API clients (adminApi, profileApi, applicationsApi,
│   │                        interviewsApi, resumesApi, feedApi, aiApi) over /api/v1
│   ├── store/               AdminAuthContext + CareerContext (server-backed workspace state)
│   └── views/               Dashboard, Applications list/details/add, Interviews,
│                            Resumes & Profile, Settings & Support, Admin portal
├── server.ts                Dev/prod entry: serves the frontend, reverse-proxies /api/v1 & /health
├── backend/                Standalone Express + TypeScript API service (port 4000)
│   ├── src/config/          Validated environment configuration
│   ├── src/common/          Logger, error classes, response envelopes
│   ├── src/database/        node:sqlite client + transactional SQL migration runner
│   ├── src/middleware/      Request id/logging, CORS, 404, centralized error handler
│   └── src/modules/
│       ├── admin/           Module 1 — admin auth, governance config, audit log
│       ├── users/           Module 2 — user accounts, profile, education, skills, support
│       ├── applications/    Module 3 — applications CRUD, timeline, notes, checklist, stats
│       ├── interviews/      Module 4 — interview scheduling/prep/reminders
│       ├── resumes/         Module 4 — resume versions + server-side content storage
│       ├── feed/             Module 4 — activity feed + notifications (cross-module events)
│       └── ai/               Module 4 — Gemini interview-prep assistance
└── design/                  Original HTML design references
```

The frontend never talks to a database: every mutation goes through `/api/v1/*`, which the dev Vite server and the production `server.js` both reverse-proxy to the backend service on port `4000`. The backend persists everything in SQLite (`node:sqlite`, WAL mode) and enforces per-user isolation, admin inspection (`?userId=...`), role boundaries, and Module 1's optional launch login gate.

## Modules

1. **Admin & governance** — first-run admin setup (or `ADMIN_PASSCODE`), bearer sessions with revocation and lockout, workspace governance config (`requireLoginOnLaunch`, system announcement, account tier), security audit log.
2. **Users & profile** — user registration/login/password rotation with separate user session secrets, profile and preferences, education, core skills, support requests with admin triage.
3. **Applications** — CRUD with server-side search/filter/sort/pagination, pipeline stats, status transitions with automatic timeline milestones, notes, and preparation checklists.
4. **Interviews, resumes, feed & AI** — interview scheduling linked to applications (auto status promotion), reschedule/delete, prep notes and reminder lead times; resume upload/download/primary promotion with content stored server-side; activity feed and notification center fed by every workspace mutation; optional Gemini interview-prep generation (`POST /api/v1/ai/interview-prep`).

See `backend/README.md` for the complete endpoint list and database migration inventory.

## Prerequisites

- Node.js `>=22.5` (verified on `v26`) — required for the built-in `node:sqlite` module
- npm (use `npm.cmd` on Windows PowerShell if script execution is restricted)

## Environment configuration

Copy the provided templates and adjust:

```bash
cp .env.example .env            # root: GEMINI_API_KEY, GEMINI_MODEL, ADMIN_PASSCODE, BACKEND_URL
cp backend/.env.example backend/.env   # backend: PORT, DATABASE_PATH, session secrets, GEMINI_API_KEY
```

Key variables:

- `GEMINI_API_KEY` (backend) — enables AI interview prep; without it the app runs fully, and AI controls show a configuration hint.
- `GEMINI_MODEL` (backend, default `gemini-2.5-flash`) — model used for prep generation.
- `ADMIN_SESSION_SECRET` / `USER_SESSION_SECRET` (backend, min 16 chars) — set both in production so sessions survive restarts.
- `ADMIN_PASSCODE` (backend) — when set, disables first-run admin setup and password rotation.
- `BACKEND_URL` (root) — backend target for `/api/v1` proxying (default `http://127.0.0.1:4000`).
- `DATABASE_PATH` (backend) — SQLite file location (default `./data/placely.db`).

## Run locally (development)

Two terminals (or one, using the helper script):

```bash
npm install

# terminal 1 — backend API on :4000
npm run dev:backend

# terminal 2 — frontend + dev proxy on :3000
npm run dev
```

Open `http://localhost:3000`. Apply pending database migrations at any time with:

```bash
npm --prefix backend run db:migrate   # inspect state: npm --prefix backend run db:status
```

## Testing

```bash
npm run test:backend   # 44 tests / 16 suites: foundation + Modules 1–4
npm run lint           # root TypeScript check for the frontend
npm --prefix backend run typecheck
```

The backend suites cover configuration validation, logging, migrations, the HTTP envelope/error contract, admin auth/lockout/rotation, user role boundaries and launch gating, application CRUD/isolation/stats, interview scheduling/validation/isolation with application promotion, resume upload/download/delete isolation, feed event recording per user, and AI status/disabled/validation behavior.

## Production build & deployment

```bash
npm run build          # emits dist/ (frontend bundle) + server.js (esbuild, deps external)
npm --prefix backend run build   # emits backend/dist/ + copied SQL migrations
```

Run it:

```bash
NODE_ENV=production node server.js &            # frontend + /api/v1 + /health proxy on :3000
cd backend && DATABASE_PATH=./data/placely.db npm start   # compiled API on :4000
```

Readiness probes: `GET /health` (proxied) and `GET /api/v1/health` return `200` when SQLite is ready and `503` otherwise.

Deployment checklist:

1. Provision two processes (or containers): the backend (`node backend/dist/server.js`, port `4000`) and the web tier (`node server.js`, port `3000` or behind your load balancer).
2. Persist the backend SQLite file path (`DATABASE_PATH`) on a durable volume and back it up regularly.
3. Set `NODE_ENV=production`, `ADMIN_SESSION_SECRET`, `USER_SESSION_SECRET` (both ≥ 16 chars), optionally `ADMIN_PASSCODE`, and `GEMINI_API_KEY`/`GEMINI_MODEL` for AI assistance.
4. Restrict `CORS_ORIGIN` on the backend to your web tier origin.
5. Run `npm --prefix backend run db:migrate` once against the production database before starting the API.
6. Point health checks at `/health`; it reflects true backend and database readiness.

## Repository layout notes

- `docs/MEMORY.md`, `docs/DECISIONS.md`, `docs/TODO.md` — project memory, architecture decisions, and scope status.
- `backend/README.md` — backend stack, endpoints, migrations, configuration, and tests.
- `design/` — original static design references for each screen.
