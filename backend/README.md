# Placely Backend Foundation

## Overview

This directory contains the shared backend foundation, **Module 1 (Admin Authentication, Governance Config & Security Audit Log)**, **Module 2 (User Accounts, Profile, Preferences, Education, Core Skills & Support Requests)**, and **Module 3 (Job Applications CRUD, Timeline, Notes, Checklists & Pipeline Analytics)** for Placely (Career Hub). It provides runtime configuration validation, structured logging, centralized error handling, a SQLite database client with SQL migration management, a modular Express router, health/readiness endpoints, `/api/v1/admin/*`, `/api/v1/users/*`, `/api/v1/profile/*`, and `/api/v1/applications/*` endpoints, and automated unit/integration tests.

Remaining business modules (interviews, resumes, notifications, AI) are deferred and will be added module-by-module inside `src/modules/`.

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

Migration files live in `src/database/migrations/` as lexicographically ordered `.sql` files (e.g., `0001_create_users.sql`). The runner tracks applied files in `_migrations`. No business schemas are included in the foundation phase.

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

Foundation tests use Node's built-in test runner (`node:test`) with `tsx` and ephemeral `:memory:` or temp-directory SQLite databases:

- Run all foundation tests:
  ```bash
  npm test
  ```
- Run foundation tests in watch mode:
  ```bash
  npm run test:watch
  ```

## Future Modules

### API & Error Conventions

- **API Prefix:** `/api/v1` (configured via `API_PREFIX`)
- **Success Envelope:** `{ "success": true, "data": <payload>, "meta": { "requestId": "..." } }`
- **Error Envelope:** `{ "success": false, "error": { "code": "<ERROR_CODE>", "message": "...", "requestId": "...", "details": ... } }`
- **Async Handlers:** Wrap async Express handlers with `asyncHandler()` from `src/common/async-handler.ts` and throw subclasses of `AppError` from `src/common/errors.ts`.

### Module Layout & Registration

Add each new feature under `src/modules/<module-name>/` using only the layers it needs (for example `routes.ts`, `controller.ts`, `service.ts`, `repository.ts`, `schema.ts`, and tests), and register its mount in `src/modules/index.ts` (alongside `admin`):

```ts
{ prefix: '/applications', router: applicationsRouter }
```

This mounts the module cleanly under `${API_PREFIX}/applications` (e.g. `/api/v1/applications`).
