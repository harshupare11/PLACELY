# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete and verified
- **Module 1 status:** Complete and verified (Admin Authentication, Workspace Governance Config, and Security Audit Log)
- **Module 2 status:** Complete and verified (User Accounts, Profile, Preferences, Education, Core Skills & Support Requests)
- **Current implementation phase:** Module 2 complete; ready for Module 3 when requested
- **Selected backend stack:** Node.js `v26.15.0` (ESM), TypeScript `7.0.2`, Express `4.21.2`, SQLite via built-in `node:sqlite` (`DatabaseSync`), `dotenv`, `tsx`, `node:test`

## Completed

- Backend foundation (`backend/src/config/`, `common/`, `database/`, `middleware/`, `routes/`, `app.ts`, `server.ts`, `tests/foundation/`)
- **Module 1 (`admin`):**
  - SQLite migration `0001_admin_module.sql` (`admin_accounts`, `admin_config`, `admin_audit_logs`, `admin_revoked_tokens`, `admin_login_attempts`)
  - Backend module (`backend/src/modules/admin/*`) and frontend integration (`src/services/adminApi.ts`, `src/store/AdminAuthContext.tsx`, `src/views/AdminPortalView.tsx`, `/api/v1` proxy in `vite.config.ts` & `server.ts`)
- **Module 2 (`users` & `profile`):**
  - SQLite migration `0002_user_profile_module.sql` (`users`, `user_profiles`, `user_education`, `user_skill_groups`, `user_skills`, `user_revoked_tokens`, `user_login_attempts`, `support_requests`, plus seeded starter workspace user `id=1`)
  - Backend module (`backend/src/modules/users/*`) mounted at `/api/v1/users` and `/api/v1/profile`: user registration, login with SQLite brute-force protection, HMAC-SHA256 bearer sessions with separate `USER_SESSION_SECRET`, persistent logout revocation, password claim/rotation, profile & preferences CRUD, education CRUD, skill groups replacement, support requests + admin triage, workspace profile reset
  - Cross-module integration with Module 1 (`adminService` token verification for admin access, `requireLoginOnLaunch` backend gating, `accountTierOverride` sync, security audit log events)
  - Frontend integration: `src/services/profileApi.ts`, updated `src/store/CareerContext.tsx`, `src/store/AdminAuthContext.tsx`, `src/views/ResumesProfileView.tsx` (profile modal, education add/edit/delete, skill categories), `src/views/SettingsView.tsx` (profile/prefs form, user sign-in/register modal, real password rotation, support requests), and `src/views/AdminPortalView.tsx` (workspace users & support ticket triage)

## In Progress

- None (Module 2 scope complete)

## Important Decisions

- Separate signing secrets (`ADMIN_SESSION_SECRET` vs `USER_SESSION_SECRET`) and strict `role` checks prevent cross-role token impersonation
- Module 2 reads `admin_config.require_login_on_launch` on the backend to enforce `401 LAUNCH_GATE_ENABLED` when unauthenticated requests hit `/api/v1/profile/*`
- `AdminAuthProvider` wraps `CareerProvider` in `src/App.tsx` so `CareerContext` can react to admin login/tier updates and supply `authToken` when `requireLoginOnLaunch` is active
- `CareerContext` persists Module 2 state (`settings`, `education`, `skillGroups`) via backend SQLite APIs while keeping deferred Modules 3–6 (`applications`, `interviews`, `resumes`, `activities`, `notifications`) in `localStorage` until their modules are built

## Important Constraints

- Do not implement Modules 3+ (`applications`, `interviews`, `resumes`, `notifications`, `ai`) until explicitly requested
- In Windows PowerShell on this machine, use `npm.cmd` (`npm.ps1` is blocked by execution policy)

## Known Issues

- None blocking Module 2; when running `npm run dev` on port `3000`, also run `npm run dev:backend` (port `4000`) so `/api/v1/*` requests succeed

## Next Actions

- Proceed to Module 3 when explicitly requested (recommended: Job Applications module)

## Important Files

- `backend/src/database/migrations/0002_user_profile_module.sql` — Module 2 SQLite schema & starter seed
- `backend/src/modules/users/` — Users & Profile module (`types`, `crypto`, `validation`, `repository`, `service`, `middleware`, `controller`, `routes`)
- `backend/tests/modules/users/` — Module 2 validation, role boundary, and HTTP API integration tests
- `src/services/profileApi.ts` — Typed frontend API client for `/api/v1/users` & `/api/v1/profile`
- `src/store/CareerContext.tsx` — Integrated Module 2 backend state + user auth state
- `src/views/ResumesProfileView.tsx`, `src/views/SettingsView.tsx`, `src/views/AdminPortalView.tsx` — Updated Module 2 & Module 1 UI views
