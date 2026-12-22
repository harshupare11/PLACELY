# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete and verified
- **Module 1 status:** Complete and verified (Admin Authentication, Workspace Governance Config, and Security Audit Log)
- **Current implementation phase:** Module 1 complete; ready for Module 2 when requested
- **Selected backend stack:** Node.js `v26.15.0` (ESM), TypeScript `7.0.2`, Express `4.21.2`, SQLite via built-in `node:sqlite` (`DatabaseSync`), `dotenv`, `tsx`, `node:test`

## Completed

- Backend foundation (`backend/src/config/`, `common/`, `database/`, `middleware/`, `routes/`, `app.ts`, `server.ts`, `tests/foundation/`)
- **Module 1 (`admin`):**
  - SQLite migration `0001_admin_module.sql` (`admin_accounts`, `admin_config`, `admin_audit_logs`, `admin_revoked_tokens`, `admin_login_attempts`)
  - Backend module (`backend/src/modules/admin/*`): `scrypt` password hashing with per-account salts, constant-time comparisons, HMAC-SHA256 bearer session tokens, persistent token revocation on logout, SQLite-backed brute-force rate limiting, optional `ADMIN_PASSCODE` env mode, governance config management, password rotation, and security audit log APIs (`/api/v1/admin/*`)
  - Frontend integration: `src/services/apiClient.ts`, `src/services/adminApi.ts`, migrated `src/store/AdminAuthContext.tsx`, updated `src/views/AdminPortalView.tsx`, and `/api/v1` proxy in `vite.config.ts` & `server.ts`

## In Progress

- None (Module 1 scope complete)

## Important Decisions

- Standalone `backend/` service on port `4000` with `/api/v1` prefix; `vite.config.ts` and root `server.ts` (port `3000`) proxy `/api/v1` requests to `BACKEND_URL` (`http://127.0.0.1:4000` by default)
- Legacy `/api/admin/*` endpoints in root `server.ts` remain untouched to avoid breaking unrelated functionality while frontend `AdminAuthContext` now uses `/api/v1/admin/*`
- Persistent token revocation (`admin_revoked_tokens`) and login lockout (`admin_login_attempts`) stored in SQLite so security state survives server restarts
- Wrong current password on `/api/v1/admin/change-password` returns `401` with `details.reason = 'INVALID_CURRENT_PASSWORD'` so the frontend preserves the active session instead of logging out

## Important Constraints

- Do not implement Modules 2+ (`applications`, `interviews`, `resumes`, `profile`, `notifications`, `ai`) until explicitly requested
- `backend/src/modules/admin/` tests cover crypto, validation, and full HTTP API integration against SQLite
- In Windows PowerShell on this machine, use `npm.cmd` (`npm.ps1` is blocked by execution policy)

## Known Issues

- None blocking Module 1; when running `npm run dev` on port `3000`, also start `npm run dev:backend` (port `4000`) so `/api/v1/admin/*` requests succeed

## Next Actions

- Proceed to Module 2 when explicitly requested (recommended: User & Profile or Job Applications module)

## Important Files

- `backend/src/database/migrations/0001_admin_module.sql` — Admin persistence tables
- `backend/src/modules/admin/` — Admin module (`types`, `crypto`, `validation`, `repository`, `service`, `middleware`, `controller`, `routes`)
- `backend/tests/modules/admin/` — Module 1 unit & API integration tests
- `src/services/apiClient.ts` & `src/services/adminApi.ts` — Typed frontend API client for `/api/v1`
- `src/store/AdminAuthContext.tsx` & `src/views/AdminPortalView.tsx` — Frontend admin auth & console state/UI
- `vite.config.ts` & `server.ts` — `/api/v1` proxy configuration to `backend/`
