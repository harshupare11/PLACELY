# MongoDB Deployment, Backup, and Rollback Guide

## Environment Configuration

Configure `backend/.env` based on [`backend/.env.example`](file:///d:/PLACELY/backend/.env.example). Never commit credentials or `.env` files to source control.

```env
NODE_ENV=production
HOST=0.0.0.0
PORT=4000
API_PREFIX=/api/v1
LOG_LEVEL=info
CORS_ORIGIN=https://your-placely-domain.example

# MongoDB Atlas example:
# MONGODB_URI=mongodb+srv://<user>:<password>@<cluster-host>/placely?retryWrites=true&w=majority
# Self-hosted MongoDB example:
MONGODB_URI=mongodb://127.0.0.1:27017/placely

# Isolated test database (never point this at production):
MONGODB_TEST_URI=mongodb://127.0.0.1:27017/placely_test

ADMIN_SESSION_SECRET=<at-least-16-random-chars>
USER_SESSION_SECRET=<at-least-16-different-random-chars>
```

## Production Build & Startup

1. Build the backend and frontend (on Render with `NODE_ENV=production`, use `npm ci --include=dev && npm run build` so TypeScript devDependencies are installed):
   ```bash
   cd backend && npm ci --include=dev && npm run build
   cd .. && npm run build
   ```
2. Start backend (`PORT=4000`, or Render's injected `PORT` on `0.0.0.0`) and root frontend/proxy server (`PORT=3000`):
   ```bash
   cd backend && npm start
   # in a second process / service manager:
   npm start
   ```
3. Verify readiness via `GET /health` and `GET /api/v1/health` (returns `200` with `database.engine: "mongodb"`, `database.status: "up"`).
4. **Cookie & Proxy Note:** Admin browser sessions use an `HttpOnly`, `SameSite=Lax`, `Secure` (when `NODE_ENV=production`) cookie (`placely_admin_session`) plus CSRF header `X-Placely-CSAF: 1` on mutating requests. Root `server.ts` supports both `http://` and `https://` `BACKEND_URL` targets and forwards `x-forwarded-for` / `x-forwarded-proto`, keeping cookies same-origin through the proxy. If the frontend and backend are deployed on completely different sites without a same-origin proxy, `SameSite=None; Secure` and explicit `CORS_ORIGIN` are required.

## Backup Procedures

- **MongoDB Atlas:** Enable automated Cloud Backups / Continuous Cloud Backup snapshots in Atlas, plus periodic logical exports:
  ```bash
  mongodump --uri="$MONGODB_URI" --archive="placely-mongo-$(date +%Y%m%d-%H%M%S).archive.gz" --gzip
  ```
- **Self-Hosted MongoDB:** Schedule `mongodump` daily to off-host encrypted storage, test restores regularly with `mongorestore --archive=... --gzip --nsInclude="placely.*"`.
- **Historical SQLite Snapshot Retention:** Retain [`backend/data/placely.db`](file:///d:/PLACELY/backend/data/placely.db) and [`backend/data/placely-backup-20261229-195844.db`](file:///d:/PLACELY/backend/data/placely-backup-20261229-195844.db) untouched in read-only archival storage until post-cutover sign-off is complete.

## Rollback Plan

1. Stop writes on the backend service (`systemctl stop placely-backend` / process manager).
2. If reverting a MongoDB migration before production traffic: switch back to the pre-migration commit using SQLite with intact `backend/data/placely.db` (zero SQLite rows were modified during migration).
3. If restoring an earlier MongoDB state: restore the pre-change `mongodump` snapshot with `--drop`.
