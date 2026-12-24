CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  salt TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  headline TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  in_app_reminders INTEGER NOT NULL DEFAULT 1 CHECK (in_app_reminders IN (0, 1)),
  email_alerts INTEGER NOT NULL DEFAULT 1 CHECK (email_alerts IN (0, 1)),
  default_lead_time TEXT NOT NULL DEFAULT '24 hours before interview',
  dark_mode INTEGER NOT NULL DEFAULT 0 CHECK (dark_mode IN (0, 1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_education (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  degree TEXT NOT NULL,
  institution TEXT NOT NULL,
  period TEXT NOT NULL DEFAULT 'Present',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_education_user_created
  ON user_education (user_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS user_skill_groups (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_skill_groups_user_sort
  ON user_skill_groups (user_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS user_skills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id TEXT NOT NULL REFERENCES user_skill_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (group_id, name)
);

CREATE INDEX IF NOT EXISTS idx_user_skills_group_sort
  ON user_skills (group_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS user_revoked_tokens (
  jti TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_revoked_tokens_expires_at
  ON user_revoked_tokens (expires_at);

CREATE TABLE IF NOT EXISTS user_login_attempts (
  client_key TEXT PRIMARY KEY,
  failure_count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_login_attempts_reset_at
  ON user_login_attempts (reset_at);

CREATE TABLE IF NOT EXISTS support_requests (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_support_requests_user_created
  ON support_requests (user_id, created_at DESC);

-- Default starter workspace profile (matches Career Hub initial profile)
INSERT OR IGNORE INTO users (
  id, email, password_hash, salt, role, created_at, updated_at
) VALUES (
  1,
  'alex.m@example.com',
  NULL,
  NULL,
  'user',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

INSERT OR IGNORE INTO user_profiles (
  user_id, name, headline, location, in_app_reminders, email_alerts, default_lead_time, dark_mode, updated_at
) VALUES (
  1,
  'Alex Morgan',
  'Senior Frontend & Product Engineer',
  'San Francisco, CA',
  1,
  1,
  '24 hours before interview',
  0,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
);

INSERT OR IGNORE INTO user_education (
  id, user_id, degree, institution, period, details, created_at, updated_at
) VALUES
  (
    'edu-1',
    1,
    'B.S. in Computer Science',
    'Stanford University',
    '2018 - 2022',
    'GPA: 3.84 / 4.0 • Focus on Distributed Systems & Human-Computer Interaction',
    '2026-12-01T10:00:00.000Z',
    '2026-12-01T10:00:00.000Z'
  ),
  (
    'edu-2',
    1,
    'Full-Stack Web Development Bootcamp',
    'App Academy',
    '2022',
    'Immersive 1000-hour software engineering program.',
    '2026-12-01T09:00:00.000Z',
    '2026-12-01T09:00:00.000Z'
  );

INSERT OR IGNORE INTO user_skill_groups (
  id, user_id, category, sort_order, created_at, updated_at
) VALUES
  ('sg-1', 1, 'Frontend Engineering', 0, '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z'),
  ('sg-2', 1, 'Backend & Cloud', 1, '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z'),
  ('sg-3', 1, 'Tools & Methodologies', 2, '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z');

INSERT OR IGNORE INTO user_skills (group_id, name, sort_order) VALUES
  ('sg-1', 'React / Next.js', 0),
  ('sg-1', 'TypeScript', 1),
  ('sg-1', 'Tailwind CSS', 2),
  ('sg-1', 'HTML5 / CSS3', 3),
  ('sg-2', 'Node.js', 0),
  ('sg-2', 'Python / FastAPI', 1),
  ('sg-2', 'PostgreSQL', 2),
  ('sg-2', 'AWS Lambda', 3),
  ('sg-3', 'Git / GitHub Actions', 0),
  ('sg-3', 'Docker', 1),
  ('sg-3', 'Agile / Scrum', 2);
