CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT 'Remote',
  applied_date TEXT NOT NULL,
  follow_up_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected')),
  job_url TEXT NOT NULL DEFAULT '',
  salary_range TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  attached_resume_id TEXT,
  recruiter_name TEXT,
  recruiter_role TEXT,
  recruiter_email TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_applications_user_applied
  ON applications (user_id, applied_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_applications_user_status
  ON applications (user_id, status);

CREATE INDEX IF NOT EXISTS idx_applications_user_followup
  ON applications (user_id, follow_up_date);

CREATE TABLE IF NOT EXISTS application_notes (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_label TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_application_notes_app_sort
  ON application_notes (application_id, sort_order ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS application_timeline (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  display_date TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_application_timeline_app_sort
  ON application_timeline (application_id, sort_order ASC, created_at ASC);

CREATE TABLE IF NOT EXISTS application_checklist (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_application_checklist_app_sort
  ON application_checklist (application_id, sort_order ASC, created_at ASC);

-- Seed starter applications for workspace user #1 (only if user #1 exists)
INSERT OR IGNORE INTO applications (
  id, user_id, company, role, location, applied_date, follow_up_date, status,
  job_url, salary_range, notes, attached_resume_id, recruiter_name, recruiter_role, recruiter_email,
  created_at, updated_at
)
SELECT
  v.id, 1, v.company, v.role, v.location, v.applied_date, v.follow_up_date, v.status,
  v.job_url, v.salary_range, v.notes, v.attached_resume_id, v.recruiter_name, v.recruiter_role, v.recruiter_email,
  v.created_at, v.updated_at
FROM (
  SELECT
    'app-1' AS id, 'TechCorp Global' AS company, 'Senior Frontend Engineer' AS role,
    'San Francisco, CA (Remote)' AS location, '2026-12-01' AS applied_date, '2026-12-20' AS follow_up_date,
    'Interview' AS status, 'https://careers.techcorpglobal.example/senior-frontend' AS job_url,
    '$160k - $195k + Equity' AS salary_range,
    'Spoke with Sarah (Recruiter). Emphasized React performance optimization experience and design systems familiarity.' AS notes,
    'res-1' AS attached_resume_id, 'Sarah Jenkins' AS recruiter_name, 'Recruiter' AS recruiter_role,
    'sarah.jenkins@techcorpglobal.example' AS recruiter_email,
    '2026-12-01T12:00:00.000Z' AS created_at, '2026-12-14T12:00:00.000Z' AS updated_at
  UNION ALL SELECT
    'app-2', 'Stripe', 'Product Designer', 'Remote', '2026-11-28', '2026-12-21', 'Interview',
    'https://stripe.com/jobs/product-designer', '$155k - $185k',
    'Portfolio review focused on fintech checkout flows and design token architecture.',
    'res-2', 'Marcus Reid', 'Design Recruiter', 'mreid@stripe.example',
    '2026-11-28T12:00:00.000Z', '2026-12-15T12:00:00.000Z'
  UNION ALL SELECT
    'app-3', 'Google', 'Senior Frontend Engineer', 'Mountain View, CA', '2026-12-10', '2026-12-24', 'Applied',
    'https://careers.google.com/jobs/results', '$175k - $215k',
    'Referred by former colleague on the Workspace UI team.',
    'res-1', NULL, NULL, NULL,
    '2026-12-10T12:00:00.000Z', '2026-12-10T12:00:00.000Z'
  UNION ALL SELECT
    'app-4', 'Figma', 'UX Researcher', 'San Francisco, CA', '2026-11-22', '2026-12-22', 'Shortlisted',
    'https://figma.com/careers', '$145k - $170k',
    'Case study submitted alongside research portfolio.',
    'res-2', NULL, NULL, NULL,
    '2026-11-22T12:00:00.000Z', '2026-12-02T12:00:00.000Z'
  UNION ALL SELECT
    'app-5', 'Apple', 'iOS Developer', 'Cupertino, CA', '2026-10-30', '', 'Selected',
    'https://jobs.apple.com', '$170k - $205k',
    'Final offer package received; reviewing equity vesting schedule.',
    'res-1', NULL, NULL, NULL,
    '2026-10-30T12:00:00.000Z', '2026-12-11T12:00:00.000Z'
  UNION ALL SELECT
    'app-6', 'Microsoft', 'Cloud Architect', 'Redmond, WA', '2026-10-15', '', 'Rejected',
    'https://careers.microsoft.com', '$165k - $195k',
    'Role closed after team headcount shift.',
    'res-3', NULL, NULL, NULL,
    '2026-10-15T12:00:00.000Z', '2026-11-05T12:00:00.000Z'
  UNION ALL SELECT
    'app-7', 'Stellar Technologies', 'Staff UI Engineer', 'New York, NY (Hybrid)', '2026-11-08', '', 'Selected',
    'https://stellartech.example/careers', '$180k - $210k',
    'Received official offer letter 2 hours ago!',
    'res-1', NULL, NULL, NULL,
    '2026-11-08T12:00:00.000Z', '2026-12-17T12:00:00.000Z'
  UNION ALL SELECT
    'app-8', 'Linear', 'Product Designer', 'San Francisco, CA', '2026-11-26', '2026-12-23', 'Interview',
    'https://linear.app/careers', '$150k - $180k',
    'In-person HR & culture session at Howard St.',
    'res-2', NULL, NULL, NULL,
    '2026-11-26T12:00:00.000Z', '2026-12-12T12:00:00.000Z'
  UNION ALL SELECT
    'app-9', 'Vercel', 'Full Stack Developer', 'Hybrid', '2026-12-03', '2026-12-24', 'Interview',
    'https://vercel.com/careers', '$160k - $190k',
    'Take-home real-time collaborative document editor assessment in progress.',
    'res-1', NULL, NULL, NULL,
    '2026-12-03T12:00:00.000Z', '2026-12-15T12:00:00.000Z'
  UNION ALL SELECT
    'app-10', 'Nexus Labs', 'Product UI Designer', 'San Francisco, CA', '2026-11-30', '2026-12-18', 'Interview',
    'https://nexuslabs.example/jobs', '$145k - $175k',
    'Portfolio review scheduled for tomorrow at 10:00 AM.',
    'res-2', NULL, NULL, NULL,
    '2026-11-30T12:00:00.000Z', '2026-12-16T12:00:00.000Z'
  UNION ALL SELECT
    'app-11', 'Apex Innovations', 'Full Stack Lead', 'Austin, TX (Remote)', '2026-12-14', '2026-12-28', 'Applied',
    'https://apexinnovations.example/careers', '$165k - $195k',
    'Submitted tailored cover note highlighting cloud architecture experience.',
    'res-1', NULL, NULL, NULL,
    '2026-12-14T12:00:00.000Z', '2026-12-14T12:00:00.000Z'
  UNION ALL SELECT
    'app-12', 'Notion', 'Design Systems Engineer', 'San Francisco, CA', '2026-12-05', '2026-12-22', 'Shortlisted',
    'https://notion.so/careers', '$160k - $190k',
    'Recruiter screen passed; awaiting technical scheduling link.',
    'res-2', NULL, NULL, NULL,
    '2026-12-05T12:00:00.000Z', '2026-12-11T12:00:00.000Z'
) AS v
WHERE EXISTS (SELECT 1 FROM users WHERE id = 1);

INSERT OR IGNORE INTO application_notes (id, application_id, text, created_label, sort_order, created_at)
SELECT v.id, v.application_id, v.text, v.created_label, v.sort_order, v.created_at
FROM (
  SELECT 'n-1' AS id, 'app-1' AS application_id, 'Spoke with Sarah (Recruiter) on Dec 6. Emphasized React performance optimization experience and design systems familiarity.' AS text, 'Dec 6' AS created_label, 0 AS sort_order, '2026-12-06T12:00:00.000Z' AS created_at
  UNION ALL SELECT 'n-2', 'app-1', 'Team uses Next.js, Tailwind, and GraphQL extensively. Mentioned open-source component library during the call.', 'Dec 8', 1, '2026-12-08T12:00:00.000Z'
  UNION ALL SELECT 'n-3', 'app-1', 'Next round focuses heavily on live coding architecture and state management patterns.', 'Dec 12', 2, '2026-12-12T12:00:00.000Z'
  UNION ALL SELECT 'n-2-1', 'app-2', 'Completed hiring manager screen with positive feedback on systems thinking.', 'Dec 4', 0, '2026-12-04T12:00:00.000Z'
  UNION ALL SELECT 'n-3-1', 'app-3', 'Referral confirmation email received. Waiting on recruiter outreach.', 'Dec 10', 0, '2026-12-10T12:00:00.000Z'
  UNION ALL SELECT 'n-4-1', 'app-4', 'Recruiter confirmed hiring team is reviewing qualitative study deck.', 'Dec 2', 0, '2026-12-02T12:00:00.000Z'
  UNION ALL SELECT 'n-5-1', 'app-5', 'Verbal offer extended by engineering director.', 'Dec 11', 0, '2026-12-11T12:00:00.000Z'
  UNION ALL SELECT 'n-7-1', 'app-7', 'Recruiter sent written offer packet with signing bonus.', 'Today', 0, '2026-12-17T10:00:00.000Z'
) AS v
WHERE EXISTS (SELECT 1 FROM applications WHERE id = v.application_id);

INSERT OR IGNORE INTO application_timeline (id, application_id, title, display_date, description, status, sort_order, created_at)
SELECT v.id, v.application_id, v.title, v.display_date, v.description, v.status, v.sort_order, v.created_at
FROM (
  SELECT 'tl-1' AS id, 'app-1' AS application_id, 'Application Submitted' AS title, 'Dec 1, 2026' AS display_date, 'Applied via TechCorp Careers portal using Software Engineer Resume 2026.pdf' AS description, 'Applied' AS status, 0 AS sort_order, '2026-12-01T12:00:00.000Z' AS created_at
  UNION ALL SELECT 'tl-2', 'app-1', 'Shortlisted', 'Dec 6, 2026', 'Recruiter reach out via email. Initial screening call completed successfully.', 'Shortlisted', 1, '2026-12-06T12:00:00.000Z'
  UNION ALL SELECT 'tl-3', 'app-1', 'Interview Stage', 'Dec 14, 2026', 'Technical deep dive and system design presentation scheduled with engineering leads.', 'Interview', 2, '2026-12-14T12:00:00.000Z'
  UNION ALL SELECT 'tl-2-1', 'app-2', 'Application Submitted', 'Nov 28, 2026', 'Submitted application with Frontend Architect CV v4.pdf', 'Applied', 0, '2026-11-28T12:00:00.000Z'
  UNION ALL SELECT 'tl-2-2', 'app-2', 'Shortlisted', 'Dec 3, 2026', 'Portfolio selected for hiring manager review.', 'Shortlisted', 1, '2026-12-03T12:00:00.000Z'
  UNION ALL SELECT 'tl-2-3', 'app-2', 'Interview Stage', 'Dec 15, 2026', 'Technical & frontend architecture video round scheduled.', 'Interview', 2, '2026-12-15T12:00:00.000Z'
  UNION ALL SELECT 'tl-3-1', 'app-3', 'Application Submitted', 'Dec 10, 2026', 'Submitted via employee referral link.', 'Applied', 0, '2026-12-10T12:00:00.000Z'
  UNION ALL SELECT 'tl-4-1', 'app-4', 'Application Submitted', 'Nov 22, 2026', 'Applied directly through Figma career portal.', 'Applied', 0, '2026-11-22T12:00:00.000Z'
  UNION ALL SELECT 'tl-4-2', 'app-4', 'Shortlisted', 'Dec 2, 2026', 'Moved to hiring lead review queue.', 'Shortlisted', 1, '2026-12-02T12:00:00.000Z'
  UNION ALL SELECT 'tl-5-1', 'app-5', 'Application Submitted', 'Oct 30, 2026', 'Applied to Consumer Apps division.', 'Applied', 0, '2026-10-30T12:00:00.000Z'
  UNION ALL SELECT 'tl-5-2', 'app-5', 'Interview Stage', 'Nov 18, 2026', 'Completed 4-round virtual onsite.', 'Interview', 1, '2026-11-18T12:00:00.000Z'
  UNION ALL SELECT 'tl-5-3', 'app-5', 'Offer Received', 'Dec 11, 2026', 'Selected for role; offer letter delivered.', 'Selected', 2, '2026-12-11T12:00:00.000Z'
  UNION ALL SELECT 'tl-6-1', 'app-6', 'Application Submitted', 'Oct 15, 2026', 'Applied for Azure Core team.', 'Applied', 0, '2026-10-15T12:00:00.000Z'
  UNION ALL SELECT 'tl-6-2', 'app-6', 'Application Closed', 'Nov 5, 2026', 'Position filled internally.', 'Rejected', 1, '2026-11-05T12:00:00.000Z'
  UNION ALL SELECT 'tl-7-1', 'app-7', 'Application Submitted', 'Nov 8, 2026', 'Applied with Software Engineer Resume 2026.pdf', 'Applied', 0, '2026-11-08T12:00:00.000Z'
  UNION ALL SELECT 'tl-7-2', 'app-7', 'Offer Received', 'Dec 17, 2026', 'Selected after executive architecture review.', 'Selected', 1, '2026-12-17T12:00:00.000Z'
  UNION ALL SELECT 'tl-8-1', 'app-8', 'Application Submitted', 'Nov 26, 2026', 'Applied via Linear jobs page.', 'Applied', 0, '2026-11-26T12:00:00.000Z'
  UNION ALL SELECT 'tl-8-2', 'app-8', 'Interview Stage', 'Dec 12, 2026', 'Invited for in-person culture chat.', 'Interview', 1, '2026-12-12T12:00:00.000Z'
  UNION ALL SELECT 'tl-9-1', 'app-9', 'Application Submitted', 'Dec 3, 2026', 'Applied for DX Platform team.', 'Applied', 0, '2026-12-03T12:00:00.000Z'
  UNION ALL SELECT 'tl-9-2', 'app-9', 'Take-Home Assessment', 'Dec 15, 2026', 'Received collaborative editor take-home prompt.', 'Interview', 1, '2026-12-15T12:00:00.000Z'
  UNION ALL SELECT 'tl-10-1', 'app-10', 'Application Submitted', 'Nov 30, 2026', 'Applied with Frontend Architect CV v4.pdf', 'Applied', 0, '2026-11-30T12:00:00.000Z'
  UNION ALL SELECT 'tl-10-2', 'app-10', 'Portfolio Review', 'Dec 16, 2026', 'Panel portfolio walkthrough confirmed.', 'Interview', 1, '2026-12-16T12:00:00.000Z'
  UNION ALL SELECT 'tl-11-1', 'app-11', 'Application Submitted', 'Dec 14, 2026', 'Submitted application via company portal.', 'Applied', 0, '2026-12-14T12:00:00.000Z'
  UNION ALL SELECT 'tl-12-1', 'app-12', 'Application Submitted', 'Dec 5, 2026', 'Applied directly.', 'Applied', 0, '2026-12-05T12:00:00.000Z'
  UNION ALL SELECT 'tl-12-2', 'app-12', 'Shortlisted', 'Dec 11, 2026', 'Moved to technical screen queue.', 'Shortlisted', 1, '2026-12-11T12:00:00.000Z'
) AS v
WHERE EXISTS (SELECT 1 FROM applications WHERE id = v.application_id);

INSERT OR IGNORE INTO application_checklist (id, application_id, text, completed, sort_order, created_at)
SELECT v.id, v.application_id, v.text, v.completed, v.sort_order, v.created_at
FROM (
  SELECT 'c-1' AS id, 'app-1' AS application_id, 'Review TechCorp design system docs' AS text, 1 AS completed, 0 AS sort_order, '2026-12-01T12:00:00.000Z' AS created_at
  UNION ALL SELECT 'c-2', 'app-1', 'Prepare architecture case study slides', 0, 1, '2026-12-01T12:01:00.000Z'
  UNION ALL SELECT 'c-3', 'app-1', 'Prepare 3 questions for David', 0, 2, '2026-12-01T12:02:00.000Z'
  UNION ALL SELECT 'c-2-1', 'app-2', 'Review fiber architecture and virtualization notes', 1, 0, '2026-11-28T12:00:00.000Z'
  UNION ALL SELECT 'c-2-2', 'app-2', 'Prepare micro-frontend migration questions', 1, 1, '2026-11-28T12:01:00.000Z'
  UNION ALL SELECT 'c-3-1', 'app-3', 'Brush up on DOM rendering and accessibility patterns', 0, 0, '2026-12-10T12:00:00.000Z'
  UNION ALL SELECT 'c-4-1', 'app-4', 'Summarize usability testing metrics', 1, 0, '2026-11-22T12:00:00.000Z'
  UNION ALL SELECT 'c-5-1', 'app-5', 'Compare compensation breakdown', 1, 0, '2026-10-30T12:00:00.000Z'
  UNION ALL SELECT 'c-7-1', 'app-7', 'Schedule offer review call', 1, 0, '2026-11-08T12:00:00.000Z'
  UNION ALL SELECT 'c-8-1', 'app-8', 'Bring photo ID and portfolio device', 1, 0, '2026-11-26T12:00:00.000Z'
  UNION ALL SELECT 'c-9-1', 'app-9', 'Set up boilerplate repo with Tailwind and tests', 1, 0, '2026-12-03T12:00:00.000Z'
  UNION ALL SELECT 'c-9-2', 'app-9', 'Implement WebSocket sync state layer', 0, 1, '2026-12-03T12:01:00.000Z'
  UNION ALL SELECT 'c-10-1', 'app-10', 'Update Figma prototype links', 1, 0, '2026-11-30T12:00:00.000Z'
) AS v
WHERE EXISTS (SELECT 1 FROM applications WHERE id = v.application_id);
