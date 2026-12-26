# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete and verified
- **Module 1 status:** Complete and verified (Admin Authentication, Workspace Governance Config, and Security Audit Log)
- **Module 2 status:** Complete and verified (User Accounts, Profile, Preferences, Education, Core Skills & Support Requests)
- **Module 3 status:** Complete and verified (Job Applications CRUD, Timeline, Notes, Checklists, Search/Filter/Sort/Pagination & Pipeline Stats)
- **Current implementation phase:** Module 3 complete; ready for Module 4 when requested
- **Selected backend stack:** Node.js `v26.15.0` (ESM), TypeScript `7.0.2`, Express `4.21.2`, SQLite via built-in `node:sqlite` (`DatabaseSync`), `dotenv`, `tsx`, `node:test`

## Completed

- Backend foundation (`backend/src/config/`, `common/`, `database/`, `middleware/`, `routes/`, `app.ts`, `server.ts`, `tests/foundation/`)
- **Module 1 (`admin`):** `0001_admin_module.sql`, `backend/src/modules/admin/*`, `src/services/adminApi.ts`, `src/store/AdminAuthContext.tsx`, `src/views/AdminPortalView.tsx`, `/api/v1` proxy in `vite.config.ts` & `server.ts`
- **Module 2 (`users` & `profile`):** `0002_user_profile_module.sql`, `backend/src/modules/users/*` (`/api/v1/users/*`, `/api/v1/profile/*`), `src/services/profileApi.ts`, `src/store/CareerContext.tsx`, `src/views/ResumesProfileView.tsx`, `src/views/SettingsView.tsx`, `src/views/AdminPortalView.tsx`
- **Module 3 (`applications`):**
  - SQLite migration `0003_applications_module.sql` (`applications`, `application_notes`, `application_timeline`, `application_checklist`, plus seeded 12 starter applications for user `id=1`)
  - Backend module (`backend/src/modules/applications/*`) mounted at `/api/v1/applications`: filtered/sorted/paginated list + stats, CRUD, status transitions with automatic timeline milestones, notes add/delete, checklist add/toggle/delete, reset, multi-user isolation, Module 1 launch gate & audit trail
  - Frontend integration: `src/services/applicationsApi.ts`, `src/store/CareerContext.tsx`, `src/views/ApplicationsListView.tsx`, `src/views/AddApplicationView.tsx`, `src/views/ApplicationDetailsView.tsx`, `src/views/DashboardView.tsx`

## In Progress

- None (Module 3 scope complete)

## Important Decisions

- Applications module reuses `createProfileAuthMiddleware` & `getProfileActor` from Module 2 (`users.middleware.ts`), inheriting `requireLoginOnLaunch` gating, `user` multi-tenant isolation, and `admin` inspection support (`?userId=...`)
- `ApplicationsListView` queries `/api/v1/applications` with server-side `status`, `q`, `sort`, `page`, and `limit=5` while `DashboardView` consumes server-computed `pipelineStats`
- `CareerContext` keeps deferred Modules 4–6 (`interviews`, `resumes`, `activities`, `notifications`) in `localStorage` until their respective backend modules are built

## Important Constraints

- Do not implement Modules 4+ (`interviews`, `resumes`, `notifications`, `ai`) until explicitly requested
- In Windows PowerShell on this machine, use `npm.cmd` (`npm.ps1` is blocked by execution policy)

## Known Issues

- None blocking Module 3; when running `npm run dev` on port `3000`, also run `npm run dev:backend` (port `4000`) so `/api/v1/*` requests succeed

## Next Actions

- Proceed to Module 4 when explicitly requested (recommended: Interviews & Preparation module)

## Important Files

- `backend/src/database/migrations/0003_applications_module.sql` — Module 3 SQLite schema & starter seed
- `backend/src/modules/applications/` — Job Applications module (`types`, `validation`, `repository`, `service`, `controller`, `routes`)
- `backend/tests/modules/applications/` — Module 3 validation, isolation, and HTTP API integration tests
- `src/services/applicationsApi.ts` — Typed frontend API client for `/api/v1/applications`
- `src/store/CareerContext.tsx` — Integrated Module 2 & Module 3 backend state
- `src/views/ApplicationsListView.tsx`, `AddApplicationView.tsx`, `ApplicationDetailsView.tsx`, `DashboardView.tsx` — Module 3 UI views
