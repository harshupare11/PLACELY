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

## 7. Module 2: Users, Profile, Role Boundaries & Cross-Module Governance
- **Context:** Career Hub launches directly to the workspace by default unless Module 1's `requireLoginOnLaunch` is enabled, while also needing real user authentication, role isolation, and profile/education/skills/support persistence.
- **Decision:**
  - Seeded starter workspace user (`id = 1`) in `0002_user_profile_module.sql` with `password_hash = NULL` until claimed, allowing frictionless workspace loading when `requireLoginOnLaunch` is `false` while enforcing `401 LAUNCH_GATE_ENABLED` when `requireLoginOnLaunch` is `true`.
  - Separated `USER_SESSION_SECRET` (`role: 'user'`) from `ADMIN_SESSION_SECRET` (`role: 'admin'`) and enforced role-based access in `users.middleware.ts` and `users.service.ts` (user tokens cannot read other users' data or admin-only routes like `GET /api/v1/users`, `GET /api/v1/profile/support-requests?scope=all`, or `PATCH /api/v1/profile/support-requests/:id`).
  - Wrapped `CareerProvider` inside `AdminAuthProvider` in `src/App.tsx` so Module 2 frontend state syncs `accountTier` and passes `adminAuth.authToken` when needed.

## 8. Module 3: Job Applications Persistence, Server-Side Querying & Auth Reuse
- **Decision:**
  - Stored normalized `applications`, `application_notes`, `application_timeline`, and `application_checklist` tables in SQLite (`0003_applications_module.sql`) with `ON DELETE CASCADE` and user/status/follow-up indexes.
  - Reused `createProfileAuthMiddleware` and `getProfileActor` from Module 2 so `/api/v1/applications/*` automatically inherits multi-user isolation, admin inspection (`?userId=...`), and Module 1's `requireLoginOnLaunch` gate.
  - Implemented server-side filtering (`status`, `q`), sorting (`recent`, `company`, `followup`, `status`), pagination (`page`, `limit`), and pipeline statistics (`GET /api/v1/applications/stats`) consumed by `ApplicationsListView` and `DashboardView`.

## 9. Module 4: Interviews, Resumes, Feed & AI Without New Infrastructure
- **Context:** The remaining workspace features (interview scheduling/prep, resume versions, activity feed, notifications, AI assistance) previously lived only in browser localStorage or hard-coded frontend seeds.
- **Decision:**
  - Added a single `0004_workspace_module.sql` migration creating `interviews`, `resumes`, `activities`, and `notifications`, all keyed by `user_id` with `ON DELETE CASCADE`, plus seed rows mirroring the previous frontend starter content so existing workspaces look unchanged after migration.
  - Kept the four features as separate modules (`interviews`, `resumes`, `feed`, `ai`) mounted at `/api/v1/{interviews,resumes,feed,ai}`, each reusing the Module 2 profile auth middleware/actor and Module 1 admin audit service — no new auth path was introduced.
  - Introduced the `WorkspaceFeedRecorder` interface in `feed.types.ts` and injected the `FeedService` implementation into the applications/interviews/resumes services so state changes append activity/notification rows transactionally without cross-imports between feature modules.
  - Interviews reference `applications(id)` with cascade deletes, and scheduling a round promotes the linked application to `Interview` (unless already `Interview`/`Selected`) using the existing Module 3 status-transition helper so timeline milestones stay consistent.
  - Stored resumes as metadata rows with an optional inline `data:` URL column (validated extension + ~2.6 MB cap) and exposed `GET /resumes/:id/content` for downloads, avoiding a new file/object storage dependency in the final module.
  - Made Gemini assistance an optional capability: `GET /ai/status` reports `enabled`/`model` from `GEMINI_API_KEY`/`GEMINI_MODEL`, `POST /ai/interview-prep` builds prompt context from an application or interview (never accepts free-form prompt text beyond a bounded `focus` field), and the endpoint degrades to `503 SERVICE_UNAVAILABLE {reason: AI_DISABLED}` instead of mocking responses.
  - Completed the frontend persistence migration: `CareerContext` now hydrates interviews, resumes, activities, and notifications from the backend (with per-user token handling), removes all localStorage usage, exposes interview deletion and AI status, and Settings shows the AI enablement state plus server-side reset/export.
- **Production packaging decision:** root `npm run build` now emits the Vite bundle (`dist/`) and an esbuild-bundled ESM `server.js` (node modules external); `npm start` runs `node server.js`, which serves `dist/` and reverse-proxies `/api/v1` and `/health` to the backend on port 4000.

## 10. Database Migration from SQLite to MongoDB
- **Context:** Migrated the entire Placely backend from local SQLite (`backend/data/placely.db`) to MongoDB via `mongoose` (`^9.13.6`).
- **Decision:**
  - Embedded bounded 1:1/1:N aggregates inside `users` (`profile`, `preferences`, `education`, `skillGroups[].skills`) and `applications` (`recruiter`, `notesList`, `timeline`, `checklist`), preserving numeric user IDs via atomic `sequence_counters` (`_id: 'users'`) and keeping unbounded logs/collections (`admin_audit_logs`, `activities`, `notifications`, `interviews`, `resumes`, `support_requests`, auth lockout/revocation stores) as separate indexed collections.
  - Replaced runtime SQLite bootstrap and `dbClient` wiring with `MongoDatabaseClient` (`src/database/mongodb.ts`), async readiness checks (`GET /health`, `GET /api/v1/health`), and per-module `*.mongodb.repository.ts` implementations.
  - Designed runtime mutations and `migrate-sqlite-to-mongodb.mjs` (`$setOnInsert` batched upserts) without hard dependency on multi-document replica-set transactions so the backend and migration run identically against both MongoDB Atlas clusters and standalone self-hosted `mongod` instances.
  - Updated automated integration tests to use an isolated `MONGODB_TEST_URI` harness (`tests/helpers/mongo-test-harness.ts`) that enforces the exact `placely_test` database name and skips live DB assertions cleanly when no test MongoDB instance is reachable, rather than mutating production `MONGODB_URI`.

## 11. Stabilization, HttpOnly Cookie Auth & Mongoose Empty-String Safety
- **Context:** Full stabilization pass against live MongoDB Atlas (`placely_test`) following SQLite-to-MongoDB migration and HttpOnly admin session cookie adoption.
- **Decision:**
  - Removed `required: true` from Mongoose `String` fields that default to `''` and legitimately accept empty strings (`interview.model.ts`: `prepNotes`, `interviewerInfo`, `actionUrl`, `displayTime`; `notification.model.ts`: `detail`, `targetTab`; `activity.model.ts`: `prefixText`; `user.model.ts`: `education.details`; `application.model.ts`: `recruiter.{name,role,email}`).
  - Retained `placely_admin_session` (`HttpOnly`, `SameSite=Lax`, `Secure` in production) and `X-Placely-CSAF: 1` header consistently across backend middleware, CORS allowlist (`Access-Control-Allow-Credentials: true` for explicit origins), and frontend `apiRequest` (`credentials: 'include'`).
  - Updated `CareerContext.refreshProfile` to allow cookie-authenticated admin refreshes when `requireLoginOnLaunch` is `true` and in-memory token is `null`.
  - Updated root `server.ts` proxy to support `https://` `BACKEND_URL` upstream connections and forward `x-forwarded-proto`.



