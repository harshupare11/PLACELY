# Architecture & Foundation Decisions

## 1. Missing Prior `/docs/` Context Files
- **Context:** The workspace contained the frontend (`src/`), root `server.ts`, and `design/` files, with no pre-existing `/docs/` directory.
- **Decision:** Created `docs/MEMORY.md`, `docs/DECISIONS.md`, and `docs/TODO.md` to record foundation state and decisions without inventing speculative PRD/domain schemas.

## 2. Standalone `backend/` Package Preserving Root `server.ts`
- **Context:** Root `server.ts` currently serves `/api/admin/*` (with `.data/admin-store.json`) and mounts Vite dev middleware on port `3000`.
- **Decision:** Implemented the new modular backend foundation under `backend/` with default `PORT=4000` and `CORS_ORIGIN=http://localhost:3000`. Existing root `server.ts` and `src/` frontend behavior remain untouched until features are migrated module-by-module.

## 3. Runtime, Language, and Web Framework
- **Context:** Project already uses Node.js (`v26.15.0`), ESM (`"type": "module"`), TypeScript (`7.0.2`), `tsx`, `express` (`4.21.2`), and `dotenv` (`17.2.3`).
- **Decision:** Use TypeScript (`NodeNext` ESM), Express 4, and Node's built-in `node:test` runner with `tsx` so the backend aligns with existing project dependencies and compiles cleanly to `backend/dist/`.

## 4. Database Technology & Migration Approach
- **Context:** No database server (`psql`, `sqlite3`, `mongod`, `docker`) was present in the environment, and the app currently uses local `.data/admin-store.json` + browser `localStorage`.
- **Decision:** Use SQLite via Node 26 built-in `node:sqlite` (`DatabaseSync`) with a lightweight transactional `.sql` migration runner (`_migrations` metadata table). This avoids native C++ build issues on Windows and requires zero external DB setup, while keeping future SQL migration files clean and explicit.

## 5. API Prefix & Response Envelope Conventions
- **Decision:**
  - Versioned API prefix defaults to `/api/v1` (`API_PREFIX`).
  - Health endpoint is exposed at both `GET /health` and `GET /api/v1/health`, returning `200` when SQLite is ready or `503` (`SERVICE_UNAVAILABLE`) when disconnected/unhealthy.
  - Success responses use `{ "success": true, "data": ..., "meta": { "requestId": "..." } }`.
  - Error responses use `{ "success": false, "error": { "code": "...", "message": "...", "requestId": "...", "details": ... } }`.

## 6. Module 1: Admin Persistence, Revocation & Proxy Integration
- **Context:** Legacy admin state lived in `.data/admin-store.json` with in-memory revocation/lockout maps on `server.ts`.
- **Decision:**
  - Migrated admin accounts, singleton governance config, audit logs (capped at 500 retained entries), revoked token `jti`s, and login brute-force attempt counters into SQLite via `0001_admin_module.sql`.
  - Returned `error.details.reason = 'INVALID_CURRENT_PASSWORD'` on wrong password during rotation so the frontend cleanly distinguishes wrong current password from an expired bearer session.
  - Added `/api/v1` reverse-proxying in `vite.config.ts` and root `server.ts` targeting `BACKEND_URL` (`http://127.0.0.1:4000`) so the frontend works seamlessly via port `3000` or direct `VITE_API_BASE_URL`.

