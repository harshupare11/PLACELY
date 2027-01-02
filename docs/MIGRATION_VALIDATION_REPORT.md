# MongoDB Migration & Validation Report

## Migration Tooling & Repeatability

| Script | Purpose | Safety Guarantee |
| :--- | :--- | :--- |
| [`backend/migration-preflight.mjs`](file:///d:/PLACELY/backend/migration-preflight.mjs) | Checks SQLite `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, counts all 21 live tables, and inspects target MongoDB collections (`--source-only` skips network check) | Strict read-only on SQLite & MongoDB |
| [`backend/migrate-sqlite-to-mongodb.mjs`](file:///d:/PLACELY/backend/migrate-sqlite-to-mongodb.mjs) | Extracts all 21 tables, embeds nested user/application structures, builds `sequence_counters`, validates invariants (`--dry-run` / `--dry-run --local`), imports via batched `$setOnInsert` upserts (`--apply`), creates indexes, and verifies imported IDs (`--verify`) | Read-only SQLite; `$setOnInsert` prevents duplicate records or overwriting existing documents on restart |
| [`backend/validate-mongodb-migration.mjs`](file:///d:/PLACELY/backend/validate-mongodb-migration.mjs) | Phase 6 post-migration comparator: verifies table/collection parity, embedded counts, parent/child foreign references, unique email constraints, `sequence_counters`, primary resume uniqueness, and user #1 pipeline statistics parity | Strict read-only parity verifier |
| [`backend/inspect-mongodb.mjs`](file:///d:/PLACELY/backend/inspect-mongodb.mjs) | Lists live MongoDB collection inventory and document counts | Strict read-only |

## Observed Verification Results

### 1. Offline SQLite Source & Transformation Parity (Verified)
Executed `node migration-preflight.mjs --source-only` and `node migrate-sqlite-to-mongodb.mjs --dry-run --local` against `backend/data/placely.db`:
- **SQLite integrity:** `ok`, foreign-key violations: `0`.
- **Total source domain rows:** `112` across 21 tables (`users: 2`, `user_profiles: 2`, `user_education: 2`, `user_skill_groups: 3`, `user_skills: 11`, `support_requests: 0`, `user_login_attempts: 1`, `user_revoked_tokens: 0`, `admin_accounts: 1`, `admin_config: 1`, `admin_audit_logs: 11`, `admin_login_attempts: 0`, `admin_revoked_tokens: 1`, `applications: 12`, `application_notes: 8`, `application_timeline: 26`, `application_checklist: 13`, `interviews: 5`, `resumes: 3`, `activities: 6`, `notifications: 4`).
- **Prepared MongoDB top-level documents:** `48` across 15 collections (`users: 2`, `support_requests: 0`, `user_login_attempts: 1`, `user_revoked_tokens: 0`, `admin_accounts: 1`, `admin_configs: 1`, `admin_audit_logs: 11`, `admin_login_attempts: 0`, `admin_revoked_tokens: 1`, `applications: 12`, `interviews: 5`, `resumes: 3`, `activities: 6`, `notifications: 4`, `sequence_counters: 1`).
- **Prepared embedded subdocuments:** `63` (`user_education: 2`, `user_skill_groups: 3`, `user_skills: 11`, `application_notes: 8`, `application_timeline: 26`, `application_checklist: 13`).
- **Accounting check:** `48` top-level docs (`-1` `sequence_counters`, `-2` `user_profiles` merged into `users`, `+2` = `47` SQLite root rows) + `63` embedded rows + `2` merged `user_profiles` = `112` SQLite rows (100% lossless parity).

### 2. Live MongoDB Test Harness Verification (Verified on `placely_test` — 2027-01-02)
- `MONGODB_TEST_URI` connected successfully to the isolated **`placely_test`** database (guarded by `assertSafeTestDatabaseUri` and `assertSafeConnectedDatabase` in [`backend/tests/helpers/mongo-test-harness.ts`](file:///d:/PLACELY/backend/tests/helpers/mongo-test-harness.ts)).
- Full sequential backend suite (`--test-concurrency=1`): **48 passed, 0 failed, 0 skipped** across `17` suites (after fixing Mongoose empty-string `required: true` rejection on `interview.prepNotes`).
- Production MongoDB data migration (`--apply`) and live `validate-mongodb-migration.mjs` against production were intentionally **not executed** during stabilization; keep them as an explicit operator-approved cutover step.

## Cutover Verification Commands (Run Once MongoDB Is Reachable)

```bash
cd backend
node migration-preflight.mjs
node migrate-sqlite-to-mongodb.mjs --dry-run
node migrate-sqlite-to-mongodb.mjs --apply
node migrate-sqlite-to-mongodb.mjs --verify
node validate-mongodb-migration.mjs
```
