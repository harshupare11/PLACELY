# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete and verified
- **Module 1 status:** Complete and verified (Admin Authentication, Workspace Governance Config, and Security Audit Log)
- **Module 2 status:** Complete and verified (User Accounts, Profile, Preferences, Education, Core Skills & Support Requests)
- **Module 3 status:** Complete and verified (Job Applications CRUD, Timeline, Notes, Checklists, Search/Filter/Sort/Pagination & Pipeline Stats)
- **Module 4 status:** Complete and verified (Interviews & Preparation, Resume Storage, Activity Feed & Notifications, and Gemini AI Interview Prep)
- **Current implementation phase:** All four modules finished; application is feature-complete, integrated, tested, and production-buildable
- **Selected backend stack:** Node.js `v26.15.0` (ESM), TypeScript `7.0.2`, Express `4.21.2`, SQLite via built-in `node:sqlite` (`DatabaseSync`), `@google/genai`, `dotenv`, `tsx`, `node:test`

## Completed

- Backend foundation (`backend/src/config/`, `common/`, `database/`, `middleware/`, `routes/`, `app.ts`, `server.ts`, `tests/foundation/`)
- **Module 1 (`admin`):** `0001_admin_module.sql`, `backend/src/modules/admin/*`, `src/services/adminApi.ts`, `src/store/AdminAuthContext.tsx`, `src/views/AdminPortalView.tsx`, `/api/v1` proxy in `vite.config.ts` & root `server.ts`
- **Module 2 (`users` & `profile`):** `0002_user_profile_module.sql`, `backend/src/modules/users/*` (`/api/v1/users/*`, `/api/v1/profile/*`), `src/services/profileApi.ts`, `src/store/CareerContext.tsx`, `src/views/ResumesProfileView.tsx`, `src/views/SettingsView.tsx`, `src/views/AdminPortalView.tsx`
- **Module 3 (`applications`):** `0003_applications_module.sql`, `backend/src/modules/applications/*` (CRUD, status transitions + timeline, notes, checklist, filtered/sorted/paginated list, stats, reset, multi-user isolation), `src/services/applicationsApi.ts`, `src/views/ApplicationsListView.tsx`, `src/views/AddApplicationView.tsx`, `src/views/ApplicationDetailsView.tsx`, `src/views/DashboardView.tsx`
- **Module 4 (`interviews`, `resumes`, `feed`, `ai`):**
  - SQLite migration `0004_workspace_module.sql` (`interviews`, `resumes`, `activities`, `notifications` with `ON DELETE CASCADE` user/application references, indexes, and starter workspace content for user `id=1`)
  - Interviews module: scheduling linked to applications (auto-promotes application status to `Interview` with a timeline milestone), rescheduling with recomputed display/countdown labels, prep-note and reminder-lead-time updates, deletion, stats, reset, validation, multi-user isolation, audit trail
  - Resumes module: metadata + optional inline `data:` content storage (`GET /resumes/:id/content` download), primary promotion, target-role updates, deletion, reset, file-name/extension/size validation, isolation, audit trail
  - Feed module: activity + notification persistence with retention caps (50 each), read/read-all marking, per-user isolation, reset, and a `WorkspaceFeedRecorder` contract consumed by the applications/interviews/resumes services for cross-module events
  - AI module: `GET /ai/status` + `POST /ai/interview-prep` building prompt context from an application or interview, calling Gemini (`@google/genai`, model `gemini-2.5-flash` by default), parsing notes + questions, and degrading to `503 AI_DISABLED` when `GEMINI_API_KEY` is unset
  - Frontend integration: `src/services/{interviewsApi,resumesApi,feedApi,aiApi}.ts`, `CareerContext.tsx` workspace slice (interviews/resumes/activities/notifications now server-backed; localStorage removed), `InterviewsView.tsx` (filters, stats, prep-note autosave, AI suggestions, reschedule + delete), `ScheduleInterviewModal.tsx` (schedule/reschedule + AI generation with dynamic defaults), `ResumesProfileView.tsx` (upload with FileReader data URLs, download via content endpoint, primary promotion, deletion), `TopBar.tsx` notification center (read/read-all), `DashboardView.tsx` (upcoming interviews + activity feed), `SettingsView.tsx` (AI status panel, workspace reset, JSON backup export)

## In Progress

- None — final module complete

## Important Decisions

- Module 3 and Module 4 modules reuse `createProfileAuthMiddleware` & `getProfileActor` from Module 2 (`users.middleware.ts`), inheriting `requireLoginOnLaunch` gating, per-user multi-tenant isolation, and admin inspection support (`?userId=...`)
- The feed module exposes a `WorkspaceFeedRecorder` interface injected into the applications, interviews, and resumes services so every state-changing workspace action records an activity (and, where relevant, a notification) without duplicating persistence logic
- Interview display/countdown labels are recomputed server-side on create/reschedule (`formatDisplayTime` / `formatCountdownLabel`), keeping label derivation in one place; the action button type is derived from the interview format (`Video` -> join, `In-person` -> directions, `Take-home` -> portal)
- Resume files are persisted as validated `data:` URLs inside SQLite (capped ~2.6 MB) — deliberately simple, dependency-free storage; metadata-only versions remain supported for pre-existing entries
- AI assistance is optional: without `GEMINI_API_KEY` the app stays fully usable, `GET /ai/status` reports `enabled: false`, and the frontend disables AI buttons and surfaces the configuration hint in Settings
- Frontend workspace state loads from `/api/v1/{applications,interviews,resumes,feed}` with optimistic seeds for first paint; all mutations go through the backend and refresh feed/stats secondarily
- Root production entry point is a bundled `server.js` (esbuild, external node modules) serving `dist/` statically and reverse-proxying `/api/v1` + `/health` to the backend on port 4000

## Important Constraints

- Keep `npm.cmd` (not `npm.ps1`) for npm invocations in Windows PowerShell on this machine
- Run the backend (`npm run dev:backend`, port 4000) alongside the frontend dev server (port 3000) so `/api/v1/*` proxying succeeds
- Do not add new runtime dependencies; the stack is Node + Express + node:sqlite + @google/genai only

## Known Issues

- AI prep generation requires a valid backend `GEMINI_API_KEY`; without it the feature is intentionally disabled rather than mocked
- Resume uploads are limited by request size and the ~2.6 MB data-URL cap; larger binaries need the future disk/object-storage enhancement listed in `docs/TODO.md`

## Next Actions

- None required for the current scope; optional future enhancements are tracked in `docs/TODO.md`

## Important Files

- `backend/src/database/migrations/0001..0004_*.sql` — full schema across all four modules
- `backend/src/modules/{admin,users,applications,interviews,resumes,feed,ai}/` — feature modules (types/validation/repository/service/controller/routes)
- `backend/src/modules/index.ts` — module wiring and cross-module dependency injection (feed recorder, admin audit, users auth)
- `backend/tests/` — foundation + per-module automated suites (44 tests / 16 suites)
- `src/store/CareerContext.tsx` — server-backed workspace state for all modules
- `src/services/*.ts` — typed API clients for every backend module
- `src/views/*.tsx`, `src/components/*.tsx` — UI surface for dashboards, applications, interviews, resumes/profile, settings, admin portal, notifications, and interview scheduling
- Root `server.ts` + `vite.config.ts` — `/api/v1` reverse proxy (dev + production)
