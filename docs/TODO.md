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

## Pending Business Modules (Deferred)
- [ ] User & profile management module
- [ ] Job applications module
- [ ] Interviews & preparation module
- [ ] Resumes & file storage module
- [ ] Notifications & activity feed module
- [ ] AI / Gemini integration endpoints
- [ ] Remaining frontend workspace persistence migration (`CareerContext.tsx`)
