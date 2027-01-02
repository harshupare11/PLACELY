# SQL-to-MongoDB Mapping Document

| SQLite Source Table | MongoDB Target Collection / Path | Primary Key Mapping | Notes & Type Conversions |
| :--- | :--- | :--- | :--- |
| `users` | `users` | `users.id` -> `_id` (`Number`) | Email lowercased; `role` preserved (`'user'`) |
| `user_profiles` | `users` (root + `preferences`) | 1:1 merged by `user_id` -> `users._id` | `weekly_goal` -> `preferences.weeklyGoal`, etc. |
| `user_education` | `users.education[]` | `id` -> `education[i].id` (`String`) | `gpa`, `year`, `degree`, `institution`, `location`, `sort_order` |
| `user_skill_groups` | `users.skillGroups[]` | `id` -> `skillGroups[i].id` (`String`) | Parent subdocument array inside `users` |
| `user_skills` | `users.skillGroups[].skills[]` | `id` -> `skills[j].id` (`String`) | Nested under matching `group_id` |
| `support_requests` | `support_requests` | `id` -> `_id` (`String`) | `user_id` -> `userId` (`Number`) |
| `user_login_attempts` | `user_login_attempts` | `key` -> `_id` (`String`) | Timestamps in ms (`Number`) |
| `user_revoked_tokens` | `user_revoked_tokens` | `jti` -> `_id` (`String`) | `expires_at` -> `expiresAt` (`Number`) |
| `admin_accounts` | `admin_accounts` | `id` (`1`) -> `_id` (`1`) | `password_hash` -> `passwordHash`, `salt`, `role` |
| `admin_config` | `admin_configs` | `id` (`1`) -> `_id` (`1`) | `require_login_on_launch` (`0/1` -> `Boolean`) |
| `admin_audit_logs` | `admin_audit_logs` | `id` -> `_id` (`String`) | `actor`, `action`, `details`, `timestamp` |
| `admin_login_attempts` | `admin_login_attempts` | `key` -> `_id` (`String`) | `count`, `first_attempt_at`, `locked_until` |
| `admin_revoked_tokens` | `admin_revoked_tokens` | `jti` -> `_id` (`String`) | `expires_at` -> `expiresAt` |
| `applications` | `applications` | `id` -> `_id` (`String`) | `recruiter_*` -> optional `recruiter` object; `attached_resume_id` -> `attachedResumeId` |
| `application_notes` | `applications.notesList[]` | `id` -> `notesList[i].id` (`String`) | `created_label` -> `createdLabel` |
| `application_timeline` | `applications.timeline[]` | `id` -> `timeline[i].id` (`String`) | Ordered by `sort_order`, `created_at` |
| `application_checklist` | `applications.checklist[]` | `id` -> `checklist[i].id` (`String`) | `completed` (`0/1` -> `Boolean`) |
| `interviews` | `interviews` | `id` -> `_id` (`String`) | `reminder_enabled` (`0/1` -> `Boolean`) |
| `resumes` | `resumes` | `id` -> `_id` (`String`) | `is_primary` (`0/1` -> `Boolean`), `data_url` -> `dataUrl` (`String \| null`) |
| `activities` | `activities` | `id` -> `_id` (`String`) | `user_id` -> `userId` (`Number`) |
| `notifications` | `notifications` | `id` -> `_id` (`String`) | `read` (`0/1` -> `Boolean`), `target_tab`, `target_app_id` |
| *(new sequence doc)* | `sequence_counters` | `_id: 'users'` | `seq = max(users.id)` for numeric user ID allocation |
