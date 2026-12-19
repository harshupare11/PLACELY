# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete and verified
- **Current implementation phase:** Foundation complete; awaiting first business module request
- **Selected backend stack:** Node.js `v26.15.0` (ESM), TypeScript `7.0.2`, Express `4.21.2`, SQLite via built-in `node:sqlite` (`DatabaseSync`), `dotenv`, `tsx`, `node:test`

## Completed

- Standalone `backend/` package configuration (`package.json`, `tsconfig.json`, `tsconfig.build.json`, `.env.example`, `.gitignore`)
- Centralized runtime config loader and validator (`src/config/env.ts`)
- Structured logger with configurable log levels and child contexts (`src/common/logger.ts`)
- Common operational error classes, response envelopes, and async route wrapper (`src/common/errors.ts`, `src/common/http-response.ts`, `src/common/async-handler.ts`)
- SQLite client and transactional `.sql` migration runner (`src/database/client.ts`, `src/database/migrator.ts`, `src/database/migrate.ts`)
- Request ID, request logger, CORS, 404, and centralized error middleware (`src/middleware/*`)
- Importable Express app factory (`src/app.ts`) and process bootstrap with graceful shutdown (`src/server.ts`)
- Central API router (`src/routes/index.ts`) and database-aware health endpoint (`GET /health`, `GET /api/v1/health`)
- Foundation test suite (`tests/foundation/*.test.ts`) passing 15/15 tests, plus verified `typecheck`, `build`, `db:migrate`, `db:status`, and live HTTP health/404 responses

## In Progress

- None (foundation scope complete)

## Important Decisions

- Created standalone `backend/` directory (default `PORT=4000`) while preserving existing root `server.ts` (port `3000`, `/api/admin/*`, Vite middleware) and frontend (`src/`) untouched
- Chose SQLite via Node 26 built-in `node:sqlite` with transactional `.sql` migrations (`_migrations` metadata table) because no `/docs/` specs existed and no external DB server (`psql`, `docker`) is installed locally
- Established `/api/v1` prefix and standardized `{ success, data, meta }` / `{ success, error }` JSON envelopes

## Important Constraints

- Do not implement business modules, domain tables, or feature endpoints outside explicit module requests
- Existing root `server.ts` and `src/store/AdminAuthContext.tsx` / `CareerContext.tsx` remain active until migrated module-by-module
- In Windows PowerShell on this machine, invoke npm via `npm.cmd` (script execution policy blocks `npm.ps1`)
- In `backend/`, offline `npm install --offline` fails because `@types/express` is not in the local npm cache; packages resolve from root `D:\PLACELY\node_modules`

## Known Issues

- None blocking foundation; standalone `backend/npm install` requires network registry access if run outside the workspace root `node_modules`

## Next Actions

- Begin individual module implementation when explicitly requested by the user
- Recommended first module: Core domain persistence & auth/admin migration or Career Applications module (aligned with `src/types/career.ts` and `server.ts`)

## Important Files

- `backend/package.json` — Scripts (`dev`, `build`, `start`, `test`, `typecheck`, `lint`, `db:migrate`, `db:status`) and dependencies
- `backend/src/config/env.ts` — Runtime config parsing and startup validation
- `backend/src/database/client.ts` — SQLite connection lifecycle and health check
- `backend/src/database/migrator.ts` — Transactional SQL migration runner (`_migrations`)
- `backend/src/app.ts` — Importable Express app construction
- `backend/src/server.ts` — Server startup and `SIGINT`/`SIGTERM` graceful shutdown
- `backend/src/routes/index.ts` — Central API router and module mount registry
- `backend/src/middleware/error-handler.ts` — Centralized JSON error handling
- `backend/README.md` — Backend setup, commands, and module conventions
- `docs/DECISIONS.md` — Architecture & tooling decisions recorded for the foundation
