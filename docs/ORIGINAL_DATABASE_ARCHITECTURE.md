# Original SQLite Database Architecture Report

**Source Database:** `backend/data/placely.db` (SQLite via Node built-in `node:sqlite`, `DatabaseSync`)
**Schema Migrations Applied:** `0001_admin_module.sql`, `0002_user_profile_module.sql`, `0003_applications_module.sql`, `0004_workspace_module.sql`
**Integrity Status Verified:** `PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = []` (0 violations), `0` triggers, `0` views, `0` stored procedures.

## Inventory & Live Row Snapshot

| Module | Table | Primary Key | Foreign Keys | Live Rows |
| :--- | :--- | :--- | :--- | ---: |
| Infrastructure | `_migrations` | `name` (TEXT) | — | 4 |
| Admin (M1) | `admin_accounts` | `id` (INTEGER, singleton `1`) | — | 1 |
| Admin (M1) | `admin_config` | `id` (INTEGER, singleton `1`) | — | 1 |
| Admin (M1) | `admin_audit_logs` | `id` (TEXT) | — | 11 |
| Admin (M1) | `admin_login_attempts` | `key` (TEXT) | — | 0 |
| Admin (M1) | `admin_revoked_tokens` | `jti` (TEXT) | — | 1 |
| Users (M2) | `users` | `id` (INTEGER AUTOINCREMENT) | — | 2 |
| Users (M2) | `user_profiles` | `user_id` (INTEGER) | `user_id -> users(id) ON DELETE CASCADE` | 2 |
| Users (M2) | `user_education` | `id` (TEXT) | `user_id -> users(id) ON DELETE CASCADE` | 2 |
| Users (M2) | `user_skill_groups` | `id` (TEXT) | `user_id -> users(id) ON DELETE CASCADE` | 3 |
| Users (M2) | `user_skills` | `id` (TEXT) | `group_id -> user_skill_groups(id) ON DELETE CASCADE`, `user_id -> users(id) ON DELETE CASCADE` | 11 |
| Users (M2) | `support_requests` | `id` (TEXT) | `user_id -> users(id) ON DELETE CASCADE` | 0 |
| Users (M2) | `user_login_attempts` | `key` (TEXT) | — | 1 |
| Users (M2) | `user_revoked_tokens` | `jti` (TEXT) | — | 0 |
| Applications (M3) | `applications` | `id` (TEXT) | `user_id -> users(id) ON DELETE CASCADE` | 12 |
| Applications (M3) | `application_notes` | `id` (TEXT) | `application_id -> applications(id) ON DELETE CASCADE` | 8 |
| Applications (M3) | `application_timeline` | `id` (TEXT) | `application_id -> applications(id) ON DELETE CASCADE` | 26 |
| Applications (M3) | `application_checklist` | `id` (TEXT) | `application_id -> applications(id) ON DELETE CASCADE` | 13 |
| Interviews (M4) | `interviews` | `id` (TEXT) | `user_id -> users(id) ON DELETE CASCADE`, `application_id -> applications(id) ON DELETE CASCADE` | 5 |
| Resumes (M4) | `resumes` | `id` (TEXT) | `user_id -> users(id) ON DELETE CASCADE` | 3 |
| Feed (M4) | `activities` | `id` (TEXT) | `user_id -> users(id) ON DELETE CASCADE` | 6 |
| Feed (M4) | `notifications` | `id` (TEXT) | `user_id -> users(id) ON DELETE CASCADE` | 4 |

**Total SQLite Domain Rows (excluding `_migrations`):** `112`

## Relational Constraints & Transactions Used Originally

- **Unique Constraints:** `users(email)`, `admin_accounts(email)`, `admin_config(id = 1)`, `admin_accounts(id = 1)`, composite `(user_id, name)` / order indexes via repository logic.
- **SQLite Pragmas:** `journal_mode = WAL`, `foreign_keys = ON`, `busy_timeout = 5000`.
- **SQLite Transactions:** Manual `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` blocks for multi-table writes (`user_profiles` + `user_education` + `user_skill_groups`, `applications` + child tables, `resumes` primary promotion and detach on delete, `interviews` reset).
