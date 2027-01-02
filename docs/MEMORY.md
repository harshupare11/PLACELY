# PROJECT MEMORY

## Current State

- **Backend foundation & modules status:** Complete, stabilized, and verified against live MongoDB Atlas (`placely_test`)
- **Database runtime:** MongoDB only via `mongoose` (`^9.13.6`); zero active modules depend on SQLite
- **Admin authentication:** HttpOnly session cookie (`placely_admin_session`, `SameSite=Lax`, `Secure` in production) + in-memory React bearer token + CSRF header (`X-Placely-CSAF: 1`) on cookie-authenticated mutations; zero auth tokens in `localStorage` / `sessionStorage`
- **Test status (verified 2027-01-02):**
  - Backend `tsc --noEmit` & `npm.cmd run build`: **Passed** (`0` errors)
  - Backend sequential live suite (`--test-concurrency=1` against `placely_test`): **48 passed, 0 failed, 0 skipped** across `17` suites
  - Root frontend `tsc --noEmit` & `npm.cmd run build`: **Passed** (`dist/` + `server.js` built)
- **Selected stack:** Node.js (`>=22.5.0`, tested `v26.15.0`), TypeScript `7.0.2`, Express `4.21.2`, Mongoose `^9.13.6`, React `19`, Vite `8`, Tailwind CSS `4`, `@google/genai`, `dotenv`, `tsx`, `node:test`

## Completed

- Fixed `POST /interviews` `500` regression in `feed.api.test.ts` caused by Mongoose rejecting `prepNotes: ''` on `{ type: String, required: true, default: '' }`; fixed the same empty-string trap on optional text fields across `interview.model.ts`, `notification.model.ts`, `activity.model.ts`, `user.model.ts`, and `application.model.ts`.
- Added regression test in `backend/tests/modules/interviews/interviews.api.test.ts` covering omitted/empty `prepNotes`, `interviewerInfo`, and `actionUrl` on both `POST /interviews` and `PATCH /interviews/:id` plus application promotion and feed writes.
- Fixed `CareerContext.refreshProfile` (`src/store/CareerContext.tsx`) to respect cookie-restored `adminAuthenticated` when `requireLoginOnLaunch` is `true` and in-memory `token` is `null` after refresh.
- Updated root Express proxy (`server.ts`) to support `https://` `BACKEND_URL` via `node:https` (port `443` default) and forward `x-forwarded-proto`.
- Confirmed `backend/src/middleware/cors.ts` exposes `Access-Control-Allow-Credentials: true` for explicit origins and allows `X-Placely-CSAF`.
- Confirmed `backend/tests/helpers/mongo-test-harness.ts` strictly enforces exact `placely_test` DB name before connecting or clearing collections.
- Preserved all legacy SQLite files (`backend/data/*.db`, `backend/src/database/client.ts`, `backend/src/database/migrations/*`, `backend/src/modules/*/*.repository.ts`) and migration/inspection scripts untouched.

## In Progress

- None for stabilization. Production deployment and any live production data migration remain manual operator actions.

## Important Decisions

- Keep the existing `X-Placely-CSAF` header name across `session-cookie.ts`, `cors.ts`, `apiClient.ts`, and tests to preserve contract consistency (cosmetic typo documented, no breaking rename).
- Keep `SameSite=Lax` on `placely_admin_session` for same-origin proxy deployments (`server.ts`). Cross-site deployments without a same-origin proxy require switching to `SameSite=None; Secure`.
- Keep `requireLoginOnLaunch` default `true` in `AdminConfigModel` and `AdminMongoRepository.getConfig()`.

## Known Issues / Limitations

- `src/views/AdminPortalView.tsx` (`handleExportWorkspace`) still reads legacy `localStorage.getItem('career_hub_workspace_v1')`, which returns `{}` for server-backed sessions.
- `CSRF_HEADER_NAME` uses the spelling `x-placely-csaf` consistently on both client and server.
- `backend/package.json` `"test"` script omits `--test-concurrency=1`; running tests sequentially via `--test-concurrency=1` avoids race conditions against the shared `placely_test` database.
- `vite.config.ts` emits a Vite deprecation notice for `__dirname`.
- Legacy SQLite backup files remain on disk until production cutover sign-off.
- `backend/src/modules/admin/admin.service.ts` does not revoke existing bearer tokens upon admin password rotation (only explicit logout revokes `jti`).

## Next Actions

1. Manually verify `admin_configs._id = 1` in your production MongoDB database (ensure `requireLoginOnLaunch` matches your desired launch behavior) — do not modify production blindly.
2. Add production env vars (`MONGODB_URI`, `CORS_ORIGIN`, `ADMIN_SESSION_SECRET`, `USER_SESSION_SECRET`, optional `GEMINI_API_KEY`) in Render/hosting dashboard and configure MongoDB Atlas Network Access.
3. Consider adding a dedicated server-backed workspace export endpoint (replacing `localStorage` read in `AdminPortalView.tsx`) and adding `--test-concurrency=1` to `backend/package.json` `"test"` script.

## Important Files

- `backend/src/database/models/*.ts` — Mongoose schemas (empty-string-safe optional text fields)
- `backend/src/common/session-cookie.ts` — HttpOnly cookie & CSRF header constants/helpers
- `backend/src/middleware/cors.ts` — credentialed CORS & `X-Placely-CSAF` allowlist
- `backend/tests/helpers/mongo-test-harness.ts` — isolated `placely_test` test harness
- `src/services/apiClient.ts` & `src/store/AdminAuthContext.tsx` & `src/store/CareerContext.tsx` — cookie/CSRF/launch-gate integration
- `server.ts` — HTTP/HTTPS reverse proxy forwarding `/api/v1` and `/health`
