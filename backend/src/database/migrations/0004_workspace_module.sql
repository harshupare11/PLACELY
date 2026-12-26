-- Module 4: Interviews & Preparation, Resumes & file storage, Activity feed, Notifications

CREATE TABLE IF NOT EXISTS interviews (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  location_or_mode TEXT NOT NULL DEFAULT 'Remote',
  round_type TEXT NOT NULL CHECK (round_type IN ('Technical', 'HR / Culture', 'Assessment', 'Portfolio Review')),
  format TEXT NOT NULL CHECK (format IN ('Video', 'In-person', 'Take-home')),
  scheduled_date TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  display_time TEXT NOT NULL DEFAULT '',
  countdown_label TEXT NOT NULL DEFAULT 'Upcoming',
  action_type TEXT NOT NULL CHECK (action_type IN ('join', 'directions', 'portal')),
  action_url TEXT NOT NULL DEFAULT '',
  reminder_lead_time TEXT NOT NULL DEFAULT '2 hours before'
    CHECK (reminder_lead_time IN ('1 hour before', '2 hours before', '1 day before', '2 days before')),
  interviewer_info TEXT NOT NULL DEFAULT '',
  prep_notes TEXT NOT NULL DEFAULT '',
  reminder_enabled INTEGER NOT NULL DEFAULT 1 CHECK (reminder_enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_interviews_user_schedule
  ON interviews (user_id, scheduled_date ASC, scheduled_time ASC);

CREATE INDEX IF NOT EXISTS idx_interviews_user_application
  ON interviews (user_id, application_id);

CREATE TABLE IF NOT EXISTS resumes (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  target_role TEXT NOT NULL DEFAULT 'Targeted resume version',
  file_size_label TEXT NOT NULL DEFAULT '',
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  data_url TEXT,
  uploaded_at_label TEXT NOT NULL DEFAULT 'Uploaded just now',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resumes_user_created
  ON resumes (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('offer', 'interview', 'applied', 'resume', 'status')),
  prefix_text TEXT NOT NULL DEFAULT '',
  highlight_text TEXT NOT NULL DEFAULT '',
  suffix_text TEXT NOT NULL DEFAULT '',
  timestamp_label TEXT NOT NULL DEFAULT 'Just now',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activities_user_created
  ON activities (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  time_label TEXT NOT NULL DEFAULT 'Just now',
  read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0, 1)),
  target_tab TEXT NOT NULL DEFAULT '',
  target_app_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON notifications (user_id, created_at DESC);

-- Starter workspace content for user #1 (only when the seeded applications exist)

INSERT OR IGNORE INTO resumes (
  id, user_id, file_name, target_role, file_size_label, is_primary, data_url, uploaded_at_label, created_at, updated_at
)
SELECT v.id, 1, v.file_name, v.target_role, v.file_size_label, v.is_primary, NULL, v.uploaded_at_label, v.created_at, v.updated_at
FROM (
  SELECT 'res-1' AS id, 'Software Engineer Resume 2026.pdf' AS file_name, 'Targeted for Full-Stack Roles' AS target_role,
    '2.4 MB' AS file_size_label, 1 AS is_primary, 'Uploaded 2 days ago' AS uploaded_at_label,
    '2026-12-15T12:00:00.000Z' AS created_at, '2026-12-15T12:00:00.000Z' AS updated_at
  UNION ALL SELECT
    'res-2', 'Frontend Architect CV v4.pdf', 'Targeted for UI/UX & Frontend', '1.8 MB', 0, 'Uploaded 3 weeks ago',
    '2026-11-26T12:00:00.000Z', '2026-11-26T12:00:00.000Z'
  UNION ALL SELECT
    'res-3', 'General Tech Resume 2025.pdf', 'Standard fallback version', '2.1 MB', 0, 'Uploaded 2 months ago',
    '2026-10-17T12:00:00.000Z', '2026-10-17T12:00:00.000Z'
) AS v
WHERE EXISTS (SELECT 1 FROM users WHERE id = 1);

INSERT OR IGNORE INTO interviews (
  id, user_id, application_id, company, role, location_or_mode, round_type, format,
  scheduled_date, scheduled_time, display_time, countdown_label, action_type, action_url,
  reminder_lead_time, interviewer_info, prep_notes, reminder_enabled, created_at, updated_at
)
SELECT v.id, 1, v.application_id, v.company, v.role, v.location_or_mode, v.round_type, v.format,
  v.scheduled_date, v.scheduled_time, v.display_time, v.countdown_label, v.action_type, v.action_url,
  v.reminder_lead_time, v.interviewer_info, v.prep_notes, v.reminder_enabled, v.created_at, v.updated_at
FROM (
  SELECT
    'int-1' AS id, 'app-1' AS application_id, 'TechCorp Global' AS company, 'Senior Frontend Engineer' AS role,
    'Remote' AS location_or_mode, 'Technical' AS round_type, 'Video' AS format,
    '2026-12-17' AS scheduled_date, '14:30' AS scheduled_time, 'Today, 2:30 PM' AS display_time,
    'Starts in 2h 15m' AS countdown_label, 'join' AS action_type, 'https://meet.google.com/abc-defg-hij' AS action_url,
    '2 hours before' AS reminder_lead_time,
    'Interviewer: David Chen (Staff Eng). Focus on system design and React performance.' AS interviewer_info,
    'Review fiber architecture, virtualization for large lists, and custom hooks best practices. Prepare question regarding micro-frontend migration timeline.' AS prep_notes,
    1 AS reminder_enabled, '2026-12-10T12:00:00.000Z' AS created_at, '2026-12-10T12:00:00.000Z' AS updated_at
  UNION ALL SELECT
    'int-2', 'app-10', 'Nexus Labs', 'Product UI Designer', 'San Francisco, CA', 'Portfolio Review', 'Video',
    '2026-12-18', '10:00', 'Tomorrow, 10:00 AM', 'In 1 day', 'join', 'https://meet.google.com/nexus-portfolio',
    '2 hours before',
    'Interviewer: Elena Vance (Principal Designer). Walkthrough of 2 end-to-end product case studies.',
    'Highlight accessibility improvements, token system rollout, and measurable conversion uplift from checkout redesign.',
    1, '2026-12-11T12:00:00.000Z', '2026-12-11T12:00:00.000Z'
  UNION ALL SELECT
    'int-3', 'app-2', 'Stripe', 'Senior Frontend Engineer', 'Remote', 'Technical', 'Video',
    '2026-12-18', '14:00', 'Tomorrow, 2:00 PM', 'In 24 hours', 'join', 'https://meet.google.com/stripe-tech-room',
    '2 hours before',
    'Interviewer: Sarah Jenkins (Engineering Manager). Focus on system design and React performance.',
    'Review fiber architecture, virtualization for large lists, and custom hooks best practices. Prepare question regarding micro-frontend migration timeline.',
    1, '2026-12-12T12:00:00.000Z', '2026-12-12T12:00:00.000Z'
  UNION ALL SELECT
    'int-4', 'app-8', 'Linear', 'Product Designer', 'San Francisco, CA', 'HR / Culture', 'In-person',
    '2026-12-20', '10:30', 'Dec 20, 10:30 AM', 'In 3 days', 'directions', 'https://maps.google.com/?q=500+Howard+St+San+Francisco',
    '1 day before',
    'Location: 500 Howard St, Suite 400. Bring photo ID and portfolio device.',
    'Highlight user research methods, design system scalability, and cross-functional collaboration stories.',
    1, '2026-12-13T12:00:00.000Z', '2026-12-13T12:00:00.000Z'
  UNION ALL SELECT
    'int-5', 'app-9', 'Vercel', 'Full Stack Developer', 'Hybrid', 'Assessment', 'Take-home',
    '2026-12-24', '17:00', 'Dec 24, 5:00 PM', 'Due in 7 days', 'portal', 'https://vercel.com/careers',
    '2 days before',
    'Scope: Build a real-time collaborative document editor using Next.js & WebSockets.',
    'Set up boilerplate repo with Tailwind and Jest. Plan out state management logic for offline sync prior to starting the timer.',
    1, '2026-12-14T12:00:00.000Z', '2026-12-14T12:00:00.000Z'
) AS v
WHERE EXISTS (SELECT 1 FROM applications WHERE id = v.application_id AND user_id = 1);

INSERT OR IGNORE INTO activities (
  id, user_id, type, prefix_text, highlight_text, suffix_text, timestamp_label, created_at
)
SELECT v.id, 1, v.type, v.prefix_text, v.highlight_text, v.suffix_text, v.timestamp_label, v.created_at
FROM (
  SELECT 'act-1' AS id, 'offer' AS type, 'Received job offer from ' AS prefix_text, 'Stellar Technologies' AS highlight_text,
    '.' AS suffix_text, '2 hours ago' AS timestamp_label, '2026-12-17T10:00:00.000Z' AS created_at
  UNION ALL SELECT
    'act-2', 'interview', 'Scheduled interview for ', 'TechCorp Global', '.', 'Yesterday', '2026-12-16T10:00:00.000Z'
  UNION ALL SELECT
    'act-3', 'applied', 'Applied to ', 'Apex Innovations', ' as Full Stack Lead.', '3 days ago', '2026-12-14T10:00:00.000Z'
  UNION ALL SELECT
    'act-4', 'resume', 'Updated master resume v4.2 with cloud certs.', '', '', '4 days ago', '2026-12-13T10:00:00.000Z'
) AS v
WHERE EXISTS (SELECT 1 FROM users WHERE id = 1);

INSERT OR IGNORE INTO notifications (
  id, user_id, title, detail, time_label, read, target_tab, target_app_id, created_at
)
SELECT v.id, 1, v.title, v.detail, v.time_label, v.read, v.target_tab, v.target_app_id, v.created_at
FROM (
  SELECT 'notif-1' AS id, 'Interview today at 2:30 PM' AS title, 'TechCorp Global — Technical Round with David Chen' AS detail,
    '2h 15m away' AS time_label, 0 AS read, 'interviews' AS target_tab, NULL AS target_app_id, '2026-12-17T10:00:00.000Z' AS created_at
  UNION ALL SELECT
    'notif-2', 'Offer received from Stellar Technologies', 'Staff UI Engineer offer packet is ready for review.', '2 hours ago', 0, 'application-details', 'app-7', '2026-12-17T10:00:00.000Z'
  UNION ALL SELECT
    'notif-3', 'Portfolio Review tomorrow at 10:00 AM', 'Nexus Labs — Product UI Designer', 'In 1 day', 1, 'interviews', NULL, '2026-12-16T10:00:00.000Z'
) AS v
WHERE EXISTS (SELECT 1 FROM users WHERE id = 1);

