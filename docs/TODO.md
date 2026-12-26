# Project TODO

## Completed
- [x] Backend foundation structure (`backend/`)
- [x] Centralized environment configuration (`backend/src/config/env.ts`, `backend/.env.example`)
- [x] Structured logger and request correlation middleware
- [x] Common error classes and centralized Express error/404 handling
- [x] SQLite database client (`node:sqlite`) and SQL migration runner (`_migrations`)
- [x] App factory (`app.ts`), server bootstrap with graceful shutdown (`server.ts`), and health endpoint
- [x] Foundation test suite (`backend/tests/foundation/*.test.ts`)
- [x] Foundation documentation (`backend/README.md`, `docs/MEMORY.md`, `docs/DECISIONS.md`)
- [x] **Module 1:** Admin authentication, workspace governance config, and security audit log (`backend/src/modules/admin/`, `0001_admin_module.sql`, `src/services/adminApi.ts`, `src/store/AdminAuthContext.tsx`)
- [x] **Module 2:** User accounts, profile, preferences, education, core skills, and support requests (`backend/src/modules/users/`, `0002_user_profile_module.sql`, `src/services/profileApi.ts`, `src/store/CareerContext.tsx`, `src/views/ResumesProfileView.tsx`, `src/views/SettingsView.tsx`, `src/views/AdminPortalView.tsx`)

## Pending Business Modules (Deferred)
- [ ] Job applications module
- [ ] Interviews & preparation module
- [ ] Resumes & file storage module
- [ ] Notifications & activity feed module
- [ ] AI / Gemini integration endpoints
- [ ] Remaining frontend workspace persistence migration (`CareerContext.tsx` applications/interviews/resumes)
