# Project TODO

## Completed
- [x] Backend foundation structure (`backend/`)
- [x] Centralized environment configuration (`backend/src/config/env.ts`, `backend/.env.example`)
- [x] Structured logger and request correlation middleware
- [x] Common error classes and centralized Express error/404 handling
- [x] SQLite database client (`node:sqlite`) and SQL migration runner (`_migrations`)
- [x] App factory (`app.ts`), server bootstrap with graceful shutdown (`server.ts`), and health endpoint
- [x] Foundation test suite (`backend/tests/foundation/*.test.ts`)
- [x] **Module 1:** Admin authentication, workspace governance config, and security audit log (`backend/src/modules/admin/`, `0001_admin_module.sql`, `src/services/adminApi.ts`, `src/store/AdminAuthContext.tsx`)
- [x] **Module 2:** User accounts, profile, preferences, education, core skills, and support requests (`backend/src/modules/users/`, `0002_user_profile_module.sql`, `src/services/profileApi.ts`, `src/store/CareerContext.tsx`, `src/views/ResumesProfileView.tsx`, `src/views/SettingsView.tsx`, `src/views/AdminPortalView.tsx`)
- [x] **Module 3:** Job applications CRUD, filtering/sorting/pagination, pipeline stats, status timeline, notes, and checklists (`backend/src/modules/applications/`, `0003_applications_module.sql`, `src/services/applicationsApi.ts`, `src/views/ApplicationsListView.tsx`, `src/views/AddApplicationView.tsx`, `src/views/ApplicationDetailsView.tsx`, `src/views/DashboardView.tsx`)
- [x] **Module 4 (final):** Interviews & preparation (`backend/src/modules/interviews/`, `src/services/interviewsApi.ts`, `src/views/InterviewsView.tsx`, `src/components/ScheduleInterviewModal.tsx`)
- [x] **Module 4 (final):** Resumes & server-side file storage (`backend/src/modules/resumes/`, `src/services/resumesApi.ts`, `src/views/ResumesProfileView.tsx`)
- [x] **Module 4 (final):** Activity feed & notifications with cross-module event recording (`backend/src/modules/feed/`, `src/services/feedApi.ts`, `src/components/TopBar.tsx`, `src/views/DashboardView.tsx`)
- [x] **Module 4 (final):** Gemini AI interview-prep endpoints with graceful disabled status (`backend/src/modules/ai/`, `src/services/aiApi.ts`, AI controls in InterviewsView / ScheduleInterviewModal / SettingsView)
- [x] **Module 4 (final):** Workspace persistence migration — `CareerContext.tsx` now loads interviews, resumes, activities, and notifications from the backend (localStorage removed)
- [x] Module 4 SQLite migration `0004_workspace_module.sql` (interviews, resumes, activities, notifications + starter content)
- [x] Module 4 backend tests (`backend/tests/modules/{interviews,resumes,feed,ai}/`)
- [x] Production build pipeline: root `npm run build` emits `dist/` + bundled `server.js`; backend `npm run build` emits `backend/dist/`
- [x] Documentation refresh (root `README.md`, `backend/README.md`, `docs/MEMORY.md`, `docs/DECISIONS.md`)

## Pending Business Modules
- None — all four planned modules are implemented and verified.

## Optional Future Enhancements (out of current scope)
- Real outbound email delivery for notifications (currently in-app + persisted notification center)
- Resume binary storage on disk or object storage instead of inline `data:` URLs
- Calendar (ICS) export for scheduled interviews
