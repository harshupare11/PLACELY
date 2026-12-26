# Placely Backend Foundation

## Overview

This directory contains the shared backend foundation, **Module 1 (Admin Authentication, Governance Config & Security Audit Log)**, **Module 2 (User Accounts, Profile, Preferences, Education, Core Skills & Support Requests)**, **Module 3 (Job Applications CRUD, Timeline, Notes, Checklists & Pipeline Analytics)**, and **Module 4 (Interviews & Preparation, Resume Storage, Activity Feed, Notifications & Gemini AI Assistance)** for Placely (Career Hub). It provides runtime configuration validation, structured logging, centralized error handling, a SQLite database client with SQL migration management, a modular Express router, health/readiness endpoints, `/api/v1/admin/*`, `/api/v1/users/*`, `/api/v1/profile/*`, `/api/v1/applications/*`, `/api/v1/interviews/*`, `/api/v1/resumes/*`, `/api/v1/feed/*`, and `/api/v1/ai/*` endpoints, and automated unit/integration tests.

All planned business modules are implemented; the backend is feature-complete for the current product scope.

## Technology Stack

- **Runtime:** Node.js (`v26.15.0`, ESM `"type": "module"`, requires `>=22.5.0` for `node:sqlite`)
- **Language:** TypeScript (`7.0.2`, `NodeNext` module resolution, strict mode)
- **Web Framework:** Express (`4.21.2`)
- **Database:** SQLite via built-in `node:sqlite` (`DatabaseSync`) + sequential `.sql` migrator (`_migrations` table)
- **Configuration:** `dotenv` (`17.2.3`) with centralized schema validation in `src/config/env.ts`
- **Dev Runner & Testing:** `tsx` (`4.21.0+`) + Node built-in test runner (`node:test` + `node:assert/strict`)

## Directory Structure

```text
backend/
  src/
    common/           # Shared errors, response helpers, logger, async wrapper, foundation types
    config/           # Centralized env loader and validator (env.ts)
    database/         # SQLite client, migration runner, CLI migrate script, migrations/
    middleware/       # Request ID, request logger, CORS, 404 handler, centralized error handler
    modules/          # Target location for future business modules
    routes/           # Central API router and health check route
    app.ts            # Importable Express app factory (no network listener)
    server.ts         # Process entry point, DB startup, server bind, graceful shutdown
    tests/
      foundation/           # Automated tests for config, logger, database, routing, health, and errors
      modules/admin/        # Automated unit, validation, security, and HTTP API tests for Admin module
      modules/users/        # Automated validation, role boundary, and HTTP API tests for Users/Profile module
      modules/applications/ # Automated validation, isolation, and HTTP API tests for Applications module
      modules/interviews/   # Automated validation, isolation, and HTTP API tests for Interviews module
      modules/resumes/      # Automated HTTP API tests for Resumes module
      modules/feed/         # Automated HTTP API tests for Activity Feed & Notifications module
      modules/ai/           # Automated HTTP API tests for Gemini AI assistance module
  .env.example        # Local development environment template
  package.json        # Package metadata, dependencies, and scripts
  tsconfig.json       # Type-checking config
  tsconfig.build.json # Production build config emitting to dist/
```

## Prerequisites

- **Node.js** `>=22.5.0` (verified on `v26.15.0`)
- **npm** (use `npm.cmd` in Windows PowerShell if execution policy blocks `npm.ps1`)

## Installation

Dependencies currently resolve from the workspace root `node_modules/` (already installed). To install `backend/` standalone when connected to an npm registry:

```bash
cd backend
npm install
```

## Configuration

Copy `.env.example` to `.env` inside `backend/` if you want custom local overrides:

```bash
cp backend/.env.example backend/.env
```

Supported environment variables:

- `NODE_ENV`: `development` | `test` | `production` (default: `development`)
- `HOST`: Bind host (default: `0.0.0.0`)
- `PORT`: HTTP port `1-65535` (default: `4000`, avoiding collision with root `server.ts`/Vite on `3000`)
- `API_PREFIX`: Base API prefix starting with `/` (default: `/api/v1`)
- `LOG_LEVEL`: `debug` | `info` | `warn` | `error` | `silent` (default: `info`, or `silent` when `NODE_ENV=test`)
- `DATABASE_PATH`: SQLite file path or `:memory:` (default: `./data/placely.db`)
- `CORS_ORIGIN`: Comma-separated allowed origins or `*` (default: `http://localhost:3000`)
- `SHUTDOWN_TIMEOUT_MS`: Graceful shutdown timeout in ms (default: `10000`)
- `ADMIN_PASSCODE`: Optional server-side admin passcode (when set, disables first-run claim & password rotation)
- `ADMIN_SESSION_SECRET`: HMAC signing key for admin bearer tokens (`>=16` chars when set; recommended in production so sessions survive restarts)
- `ADMIN_SESSION_TTL_MS`: Admin token lifetime in ms (default: `28800000`)
- `ADMIN_MAX_LOGIN_ATTEMPTS`: Failed login attempts before temporary lockout (default: `10`)
- `ADMIN_LOCK_WINDOW_MS`: Lockout window duration in ms (default: `900000`)
- `USER_SESSION_SECRET`: HMAC signing key for user bearer tokens (`>=16` chars when set; separate from `ADMIN_SESSION_SECRET`)
- `USER_SESSION_TTL_MS`: User token lifetime in ms (default: `86400000`)
- `GEMINI_API_KEY`: Gemini API key enabling `POST /api/v1/ai/interview-prep`; when empty the module reports `AI_DISABLED` (503) and `GET /api/v1/ai/status` returns `enabled: false`
- `GEMINI_MODEL`: Gemini model id used for prep generation (default: `gemini-2.5-flash`)

## Running Locally

From `backend/`:

- Start development server with watch reload:
  ```bash
  npm run dev
  ```
- Build production JavaScript to `dist/`:
  ```bash
  npm run build
  ```
- Start compiled production server:
  ```bash
  npm start
  ```
- Type-check / lint:
  ```bash
  npm run typecheck
  npm run lint
  ```

Verify the running server:

- `GET /health` -> `200 OK`
- `GET /api/v1/health` -> `200 OK` (returns `503 Service Unavailable` if SQLite readiness fails)

## Database

The foundation connects to SQLite using `node:sqlite` (`DatabaseSync`) with `foreign_keys = ON`, `busy_timeout = 5000`, and `journal_mode = WAL` for file-backed databases.

Migration files live in `src/database/migrations/` as lexicographically ordered `.sql` files:

- `0001_admin_module.sql` — admin accounts, governance config, audit log, revocations, lockout counters
- `0002_user_profile_module.sql` — users, profile/preferences, education, skills, support requests
- `0003_applications_module.sql` — applications, notes, timeline, checklist (+ starter applications)
- `0004_workspace_module.sql` — interviews, resumes, activities, notifications (+ starter workspace content)

The runner tracks applied files in `_migrations`.

Database commands (from `backend/`):

- Apply pending migrations:
  ```bash
  npm run db:migrate
  ```
- Inspect applied and pending migrations:
  ```bash
  npm run db:status
  ```

## Testing

The full suite (foundation + Modules 1–4) uses Node's built-in test runner (`node:test`) with `tsx` and ephemeral `:memory:` or temp-directory SQLite databases:

- Run all foundation and module tests (44 tests across 16 suites at last count):
  ```bash
  npm test
  ```
- Run the same suites in watch mode:
  ```bash
  npm run test:watch
  ```

Coverage includes: admin auth/rotation/lockout flows, user registration/login/role boundaries, applications CRUD + isolation, interviews scheduling/validation/isolation with application promotion, resumes upload/download/delete isolation, feed event recording per user, and AI status/disabled/validation behavior.

## API Surface

All modules are mounted under `${API_PREFIX}` (default `/api/v1`) via `src/modules/index.ts`:

- **Admin (`/admin`)** — setup, session login/logout, governance config, audit logs, user tiers (Module 1)
- **Users & Profile (`/users`, `/profile`)** — registration, login, password rotation, profile, education, skills, support requests (Module 2)
- **Applications (`/applications`)** — filtered/sorted/paginated list, stats, CRUD, status transitions + timeline, notes, checklists, reset (Module 3)
- **Interviews (`/interviews`)** — Module 4:
  - `GET /interviews` — chronological schedule for the actor's workspace
  - `GET /interviews/stats` — totals for upcoming interviews and pending assessments
  - `GET /interviews/:id` — single interview round
  - `POST /interviews` — schedule a round for an existing application (auto-promotes the application to `Interview`, records feed events, and writes a Module 1 audit entry)
  - `PATCH /interviews/:id` — update round details, reschedule (display/countdown labels recomputed), prep notes, or reminder lead time
  - `DELETE /interviews/:id` — remove a round
  - `POST /interviews/reset` — reset to the starter schedule
- **Resumes (`/resumes`)** — Module 4:
  - `GET /resumes` — stored resume versions
  - `POST /resumes` — register an upload (optional base64 `data:` content persisted server-side; metadata-only versions allowed)
  - `GET /resumes/:id/content` — download stored resume content
  - `PATCH /resumes/:id` — promote primary version or update target role
  - `DELETE /resumes/:id` — remove a version
  - `POST /resumes/reset` — reset to starter resume set
- **Feed (`/feed`)** — Module 4:
  - `GET /feed/activities` — recent workspace activity entries
  - `GET /feed/notifications` — notification inbox
  - `PATCH /feed/notifications/:id/read` — mark one notification read
  - `POST /feed/notifications/read-all` — mark all read
  - `POST /feed/activities/reset` — reset activity + notification state
  - Cross-module writes happen automatically when applications, interviews, or resumes change.
- **AI (`/ai`)** — Module 4:
  - `GET /ai/status` — reports `enabled` + configured `model`
  - `POST /ai/interview-prep` — builds prep context from an `applicationId` or `interviewId`, calls Gemini, and returns parsed notes + questions to ask

### API & Error Conventions

- **Success Envelope:** `{ "success": true, "data": <payload>, "meta": { "requestId": "..." } }`
- **Error Envelope:** `{ "success": false, "error": { "code": "<ERROR_CODE>", "message": "...", "requestId": "...", "details": ... } }`
- **Async Handlers:** Wrap async Express handlers with `asyncHandler()` from `src/common/async-handler.ts` and throw subclasses of `AppError` from `src/common/errors.ts`.

### Module Layout & Registration

Each feature lives under `src/modules/<module-name>/` (layers: `routes.ts`, `controller.ts`, `service.ts`, `repository.ts`, `types.ts`, `validation.ts`) and is registered in `src/modules/index.ts`:

```ts
{ prefix: '/interviews', router: interviewsModule.router }
```

This mounts the module cleanly under `${API_PREFIX}/interviews` (e.g. `/api/v1/interviews`).
