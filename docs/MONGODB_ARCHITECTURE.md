# MongoDB Database Architecture Report

**ODM / Driver:** `mongoose` (`^9.13.6`) via centralized client [`backend/src/database/mongodb.ts`](file:///d:/PLACELY/backend/src/database/mongodb.ts)
**Target Collections:** 14 Mongoose domain collections + 1 atomic counter collection (`sequence_counters`) = **15 collections total**

## Collection Design: Embedding vs Referencing

Rather than performing a naive 1:1 copy of 21 SQLite tables, bounded 1:1 and 1:N child entities owned by a single aggregate root are embedded, while unbounded logs, cross-entity aggregates, and independent lists remain top-level collections linked by ID:

### Aggregate Roots with Embedded Documents
1. **`users`** (`backend/src/database/models/user.model.ts`)
   - Embeds `user_profiles` (`1:1`), `preferences` (`1:1`), `education[]` (`1:N`), and `skillGroups[].skills[]` (`1:N:M`).
   - Rationale: Profile, preferences, education history, and skill taxonomy are loaded together (`GET /api/v1/profile`), updated per user, and bounded per account.
   - `_id`: Numeric `Number` (`1, 2, ...`) generated atomically via `sequence_counters._id = 'users'` to preserve `?userId=<id>` integer API parity.
   - Unique index: `{ email: 1 }`.
2. **`applications`** (`backend/src/database/models/application.model.ts`)
   - Embeds optional `recruiter` (`name`, `role`, `email`), `notesList[]`, `timeline[]`, and `checklist[]`.
   - Rationale: Notes, status milestones, and checklist tasks are bounded per application and displayed/updated directly inside application detail views.
   - References: `userId` (`users._id`), optional `attachedResumeId` (`resumes._id`).
   - Indexes: `{ userId: 1, appliedDate: -1, createdAt: -1 }`, `{ userId: 1, status: 1 }`, `{ userId: 1, followUpDate: 1 }`.

### Referenced Top-Level Collections
- **`interviews`**: Linked to `userId` and `applicationId` (`String`). Cascade delete is enforced in [`ApplicationsMongoRepository.deleteApplication`](file:///d:/PLACELY/backend/src/modules/applications/applications.mongodb.repository.ts) (`InterviewModel.deleteMany`). Indexes: `{ userId: 1, scheduledDate: 1, scheduledTime: 1 }`, `{ userId: 1, applicationId: 1 }`.
- **`resumes`**: Linked to `userId`; stores metadata and optional inline base64 `dataUrl` (null when omitted). Deleting a resume detaches `ApplicationModel.attachedResumeId` and promotes a fallback primary resume when remaining resumes exist. Index: `{ userId: 1, createdAt: -1 }`.
- **`activities`** & **`notifications`**: Bounded per user with 50-entry retention pruning (`FeedMongoRepository`) via indexed `{ userId: 1, createdAt: -1 }` queries.
- **`support_requests`**: Linked to `userId`, indexed by `{ userId: 1, createdAt: -1 }` and `{ status: 1, createdAt: -1 }`.
- **`admin_accounts`** (singleton `_id: 1`, unique `{ email: 1 }`), **`admin_configs`** (singleton `_id: 1`), **`admin_audit_logs`** (500-entry retention cap, `{ timestamp: -1 }`), **`admin_login_attempts`** / **`user_login_attempts`** (rate-limit key `_id`), **`admin_revoked_tokens`** / **`user_revoked_tokens`** (JWT/token `jti` `_id` + `expiresAt`).
- **`sequence_counters`**: `{ _id: 'users', seq: <number> }` for race-free numeric user ID allocation.

## Schema Empty-String Safety

In Mongoose, `{ type: String, required: true, default: '' }` rejects explicit empty strings (`""`) with a `ValidationError`. Optional text fields that may legitimately be stored as `''` (`interview.{prepNotes,interviewerInfo,actionUrl,displayTime}`, `notification.{detail,targetTab}`, `activity.{prefixText,highlightText,suffixText}`, `user.education.details`, `application.{followUpDate,jobUrl,salaryRange,notes,recruiter.{name,role,email}}`, `resume.fileSizeLabel`) therefore use `required: false, default: ''`.

## Standalone & Replica-Set Atomicity Strategy

To support **both** MongoDB Atlas (replica sets) and standalone self-hosted `mongod` instances without requiring `--replSet`:
- Embedded aggregate updates (`applications` notes/checklists/status milestones, `users` profile/education/skills) execute as single-document atomic MongoDB mutations (`findOneAndUpdate`, `$push`, `$pull`, `$set`).
- Login rate-limiting uses atomic aggregation-pipeline `findOneAndUpdate` to reset/increment lockout windows cleanly.
- Cross-document cascades (`deleteApplication` -> delete linked interviews, `deleteResume` -> detach applications & promote fallback primary) execute ordered operations with explicit existence checks.
