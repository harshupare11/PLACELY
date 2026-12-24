import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { ConflictError, NotFoundError } from '../../common/errors.js';
import type { DatabaseClient } from '../../database/client.js';
import type {
  CreateEducationInput,
  EducationItemDto,
  SkillGroupDto,
  SkillGroupInput,
  SupportRequestDto,
  SupportRequestStatus,
  UpdateEducationInput,
  UpdateProfileInput,
  UserAccountRecord,
  UserProfileBundleDto,
  UserPublicDto,
  UserSettingsDto,
} from './users.types.js';

interface RawUserRow {
  id: number;
  email: string;
  password_hash: string | null;
  salt: string | null;
  role: 'user';
  created_at: string;
  updated_at: string;
}

interface RawProfileRow {
  user_id: number;
  name: string;
  headline: string;
  location: string;
  in_app_reminders: number;
  email_alerts: number;
  default_lead_time: string;
  dark_mode: number;
  updated_at: string;
}

interface RawEducationRow {
  id: string;
  user_id: number;
  degree: string;
  institution: string;
  period: string;
  details: string;
  created_at: string;
  updated_at: string;
}

interface RawSkillGroupRow {
  id: string;
  category: string;
}

interface RawSkillRow {
  group_id: string;
  name: string;
}

interface RawSupportRequestRow {
  id: string;
  user_id: number;
  email: string;
  message: string;
  status: SupportRequestStatus;
  created_at: string;
  updated_at: string;
}

interface RawLoginAttemptRow {
  client_key: string;
  failure_count: number;
  reset_at: number;
}

function mapUserAccount(row: RawUserRow): UserAccountRecord {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    salt: row.salt,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEducation(row: RawEducationRow): EducationItemDto {
  return {
    id: row.id,
    degree: row.degree,
    institution: row.institution,
    period: row.period,
    details: row.details,
  };
}

function mapSupportRequest(row: RawSupportRequestRow): SupportRequestDto {
  return {
    id: row.id,
    userId: row.user_id,
    email: row.email,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class UsersRepository {
  constructor(private readonly dbClient: DatabaseClient) {}

  private get db(): DatabaseSync {
    return this.dbClient.getConnection();
  }

  private withTransaction<T>(fn: (db: DatabaseSync) => T): T {
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn(db);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  public getUserById(userId: number): UserAccountRecord | null {
    const row = this.db
      .prepare(
        'SELECT id, email, password_hash, salt, role, created_at, updated_at FROM users WHERE id = ?'
      )
      .get(userId) as unknown as RawUserRow | undefined;
    return row ? mapUserAccount(row) : null;
  }

  public getUserByEmail(email: string): UserAccountRecord | null {
    const row = this.db
      .prepare(
        'SELECT id, email, password_hash, salt, role, created_at, updated_at FROM users WHERE email = ?'
      )
      .get(email) as unknown as RawUserRow | undefined;
    return row ? mapUserAccount(row) : null;
  }

  public createUserWithProfile(params: {
    email: string;
    name: string;
    passwordHash: string;
    salt: string;
    headline: string;
    location: string;
  }): UserAccountRecord {
    return this.withTransaction((db) => {
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(params.email);
      if (existing) {
        throw new ConflictError('An account with this email address already exists.');
      }

      const now = new Date().toISOString();
      const insertResult = db
        .prepare(
          `INSERT INTO users (email, password_hash, salt, role, created_at, updated_at)
           VALUES (?, ?, ?, 'user', ?, ?)`
        )
        .run(params.email, params.passwordHash, params.salt, now, now);

      const userId = Number(insertResult.lastInsertRowid);

      db.prepare(
        `INSERT INTO user_profiles
         (user_id, name, headline, location, in_app_reminders, email_alerts, default_lead_time, dark_mode, updated_at)
         VALUES (?, ?, ?, ?, 1, 1, '24 hours before interview', 0, ?)`
      ).run(userId, params.name, params.headline, params.location, now);

      const created = db
        .prepare(
          'SELECT id, email, password_hash, salt, role, created_at, updated_at FROM users WHERE id = ?'
        )
        .get(userId) as unknown as RawUserRow;

      return mapUserAccount(created);
    });
  }

  public updateUserPassword(userId: number, passwordHash: string, salt: string): void {
    const now = new Date().toISOString();
    const res = this.db
      .prepare('UPDATE users SET password_hash = ?, salt = ?, updated_at = ? WHERE id = ?')
      .run(passwordHash, salt, now, userId);

    if (res.changes === 0) {
      throw new NotFoundError('User account not found.');
    }
  }

  public listUsers(accountTierOverride: string): Array<UserPublicDto & { headline: string; location: string }> {
    const rows = this.db
      .prepare(
        `SELECT u.id, u.email, u.password_hash, u.role, u.created_at,
                p.name, p.headline, p.location
         FROM users u
         INNER JOIN user_profiles p ON p.user_id = u.id
         ORDER BY u.id ASC`
      )
      .all() as unknown as Array<{
      id: number;
      email: string;
      password_hash: string | null;
      role: 'user';
      created_at: string;
      name: string;
      headline: string;
      location: string;
    }>;

    void accountTierOverride;
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      hasPassword: Boolean(row.password_hash),
      createdAt: row.created_at,
      headline: row.headline,
      location: row.location,
    }));
  }

  public getProfileBundle(userId: number, accountTier: string): UserProfileBundleDto {
    const userRow = this.db
      .prepare(
        'SELECT id, email, password_hash, salt, role, created_at, updated_at FROM users WHERE id = ?'
      )
      .get(userId) as unknown as RawUserRow | undefined;

    if (!userRow) {
      throw new NotFoundError('User profile not found.');
    }

    const profileRow = this.db
      .prepare(
        `SELECT user_id, name, headline, location, in_app_reminders, email_alerts,
                default_lead_time, dark_mode, updated_at
         FROM user_profiles WHERE user_id = ?`
      )
      .get(userId) as unknown as RawProfileRow | undefined;

    if (!profileRow) {
      throw new NotFoundError('User profile not found.');
    }

    const hasPassword = Boolean(userRow.password_hash);
    const user: UserPublicDto = {
      id: userRow.id,
      email: userRow.email,
      name: profileRow.name,
      role: userRow.role,
      hasPassword,
      createdAt: userRow.created_at,
    };

    const settings: UserSettingsDto = {
      name: profileRow.name,
      email: userRow.email,
      accountTier,
      headline: profileRow.headline,
      location: profileRow.location,
      inAppReminders: profileRow.in_app_reminders === 1,
      emailAlerts: profileRow.email_alerts === 1,
      defaultLeadTime: profileRow.default_lead_time,
      darkMode: profileRow.dark_mode === 1,
    };

    return {
      user,
      settings,
      education: this.listEducation(userId),
      skillGroups: this.listSkillGroups(userId),
      hasPassword,
    };
  }

  public updateProfile(
    userId: number,
    input: UpdateProfileInput,
    accountTier: string
  ): { user: UserPublicDto; settings: UserSettingsDto; hasPassword: boolean } {
    this.withTransaction((db) => {
      const userRow = db
        .prepare('SELECT id, email FROM users WHERE id = ?')
        .get(userId) as unknown as { id: number; email: string } | undefined;

      if (!userRow) {
        throw new NotFoundError('User account not found.');
      }

      const profileRow = db
        .prepare(
          `SELECT user_id, name, headline, location, in_app_reminders, email_alerts,
                  default_lead_time, dark_mode, updated_at
           FROM user_profiles WHERE user_id = ?`
        )
        .get(userId) as unknown as RawProfileRow | undefined;

      if (!profileRow) {
        throw new NotFoundError('User profile not found.');
      }

      const now = new Date().toISOString();

      if (input.email !== undefined && input.email !== userRow.email) {
        const collision = db
          .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
          .get(input.email, userId);
        if (collision) {
          throw new ConflictError('This email address is already registered to another account.');
        }
        db.prepare('UPDATE users SET email = ?, updated_at = ? WHERE id = ?').run(
          input.email,
          now,
          userId
        );
      }

      db.prepare(
        `UPDATE user_profiles
         SET name = ?,
             headline = ?,
             location = ?,
             in_app_reminders = ?,
             email_alerts = ?,
             default_lead_time = ?,
             dark_mode = ?,
             updated_at = ?
         WHERE user_id = ?`
      ).run(
        input.name ?? profileRow.name,
        input.headline ?? profileRow.headline,
        input.location ?? profileRow.location,
        input.inAppReminders !== undefined
          ? input.inAppReminders
            ? 1
            : 0
          : profileRow.in_app_reminders,
        input.emailAlerts !== undefined
          ? input.emailAlerts
            ? 1
            : 0
          : profileRow.email_alerts,
        input.defaultLeadTime ?? profileRow.default_lead_time,
        input.darkMode !== undefined ? (input.darkMode ? 1 : 0) : profileRow.dark_mode,
        now,
        userId
      );
    });

    const updated = this.getProfileBundle(userId, accountTier);
    return {
      user: updated.user,
      settings: updated.settings,
      hasPassword: updated.hasPassword,
    };
  }

  public listEducation(userId: number): EducationItemDto[] {
    const rows = this.db
      .prepare(
        `SELECT id, user_id, degree, institution, period, details, created_at, updated_at
         FROM user_education
         WHERE user_id = ?
         ORDER BY created_at DESC, id DESC`
      )
      .all(userId) as unknown as RawEducationRow[];

    return rows.map(mapEducation);
  }

  public createEducation(userId: number, input: CreateEducationInput): EducationItemDto {
    const id = `edu-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO user_education (id, user_id, degree, institution, period, details, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, userId, input.degree, input.institution, input.period, input.details, now, now);

    const created = this.db
      .prepare(
        `SELECT id, user_id, degree, institution, period, details, created_at, updated_at
         FROM user_education WHERE id = ? AND user_id = ?`
      )
      .get(id, userId) as unknown as RawEducationRow;

    return mapEducation(created);
  }

  public updateEducation(
    userId: number,
    educationId: string,
    input: UpdateEducationInput
  ): EducationItemDto {
    const existing = this.db
      .prepare(
        `SELECT id, user_id, degree, institution, period, details, created_at, updated_at
         FROM user_education WHERE id = ? AND user_id = ?`
      )
      .get(educationId, userId) as unknown as RawEducationRow | undefined;

    if (!existing) {
      throw new NotFoundError('Education entry not found.');
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE user_education
         SET degree = ?, institution = ?, period = ?, details = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      )
      .run(
        input.degree ?? existing.degree,
        input.institution ?? existing.institution,
        input.period ?? existing.period,
        input.details ?? existing.details,
        now,
        educationId,
        userId
      );

    const updated = this.db
      .prepare(
        `SELECT id, user_id, degree, institution, period, details, created_at, updated_at
         FROM user_education WHERE id = ? AND user_id = ?`
      )
      .get(educationId, userId) as unknown as RawEducationRow;

    return mapEducation(updated);
  }

  public deleteEducation(userId: number, educationId: string): void {
    const res = this.db
      .prepare('DELETE FROM user_education WHERE id = ? AND user_id = ?')
      .run(educationId, userId);

    if (res.changes === 0) {
      throw new NotFoundError('Education entry not found.');
    }
  }

  public listSkillGroups(userId: number): SkillGroupDto[] {
    const groups = this.db
      .prepare(
        'SELECT id, category FROM user_skill_groups WHERE user_id = ? ORDER BY sort_order ASC, id ASC'
      )
      .all(userId) as unknown as RawSkillGroupRow[];

    if (groups.length === 0) {
      return [];
    }

    const skills = this.db
      .prepare(
        `SELECT s.group_id, s.name
         FROM user_skills s
         INNER JOIN user_skill_groups g ON g.id = s.group_id
         WHERE g.user_id = ?
         ORDER BY s.sort_order ASC, s.id ASC`
      )
      .all(userId) as unknown as RawSkillRow[];

    const byGroup = new Map<string, string[]>();
    for (const row of skills) {
      const list = byGroup.get(row.group_id);
      if (list) {
        list.push(row.name);
      } else {
        byGroup.set(row.group_id, [row.name]);
      }
    }

    return groups.map((g) => ({
      id: g.id,
      category: g.category,
      skills: byGroup.get(g.id) ?? [],
    }));
  }

  public replaceSkillGroups(userId: number, groups: SkillGroupInput[]): SkillGroupDto[] {
    this.withTransaction((db) => {
      const now = new Date().toISOString();
      db.prepare('DELETE FROM user_skill_groups WHERE user_id = ?').run(userId);

      const usedIds = new Set<string>();
      for (let gIdx = 0; gIdx < groups.length; gIdx += 1) {
        const group = groups[gIdx]!;
        let groupId = group.id ?? `sg-${crypto.randomUUID()}`;

        const conflict = db
          .prepare('SELECT id FROM user_skill_groups WHERE id = ?')
          .get(groupId);
        if (conflict || usedIds.has(groupId)) {
          groupId = `sg-${crypto.randomUUID()}`;
        }
        usedIds.add(groupId);

        db.prepare(
          `INSERT INTO user_skill_groups (id, user_id, category, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(groupId, userId, group.category, gIdx, now, now);

        for (let sIdx = 0; sIdx < group.skills.length; sIdx += 1) {
          db.prepare(
            'INSERT INTO user_skills (group_id, name, sort_order) VALUES (?, ?, ?)'
          ).run(groupId, group.skills[sIdx]!, sIdx);
        }
      }
    });

    return this.listSkillGroups(userId);
  }

  public createSupportRequest(params: {
    userId: number;
    email: string;
    message: string;
  }): SupportRequestDto {
    const id = `sup-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO support_requests (id, user_id, email, message, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'open', ?, ?)`
      )
      .run(id, params.userId, params.email, params.message, now, now);

    const row = this.db
      .prepare(
        'SELECT id, user_id, email, message, status, created_at, updated_at FROM support_requests WHERE id = ?'
      )
      .get(id) as unknown as RawSupportRequestRow;

    return mapSupportRequest(row);
  }

  public listSupportRequests(options: { userId?: number; limit?: number }): SupportRequestDto[] {
    const limit = options.limit ?? 50;
    const rows =
      options.userId !== undefined
        ? (this.db
            .prepare(
              `SELECT id, user_id, email, message, status, created_at, updated_at
               FROM support_requests
               WHERE user_id = ?
               ORDER BY created_at DESC, id DESC
               LIMIT ?`
            )
            .all(options.userId, limit) as unknown as RawSupportRequestRow[])
        : (this.db
            .prepare(
              `SELECT id, user_id, email, message, status, created_at, updated_at
               FROM support_requests
               ORDER BY created_at DESC, id DESC
               LIMIT ?`
            )
            .all(limit) as unknown as RawSupportRequestRow[]);

    return rows.map(mapSupportRequest);
  }

  public updateSupportRequestStatus(
    requestId: string,
    status: SupportRequestStatus
  ): SupportRequestDto {
    const now = new Date().toISOString();
    const res = this.db
      .prepare('UPDATE support_requests SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, now, requestId);

    if (res.changes === 0) {
      throw new NotFoundError('Support request not found.');
    }

    const row = this.db
      .prepare(
        'SELECT id, user_id, email, message, status, created_at, updated_at FROM support_requests WHERE id = ?'
      )
      .get(requestId) as unknown as RawSupportRequestRow;

    return mapSupportRequest(row);
  }

  public resetWorkspaceProfile(userId: number, accountTier: string): UserProfileBundleDto {
    this.withTransaction((db) => {
      const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
      if (!user) {
        throw new NotFoundError('User account not found.');
      }

      const now = new Date().toISOString();
      db.prepare('DELETE FROM user_education WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM user_skill_groups WHERE user_id = ?').run(userId);

      if (userId === 1) {
        db.prepare('UPDATE users SET email = ?, updated_at = ? WHERE id = 1').run(
          'alex.m@example.com',
          now
        );
        db.prepare(
          `UPDATE user_profiles
           SET name = 'Alex Morgan',
               headline = 'Senior Frontend & Product Engineer',
               location = 'San Francisco, CA',
               in_app_reminders = 1,
               email_alerts = 1,
               default_lead_time = '24 hours before interview',
               dark_mode = 0,
               updated_at = ?
           WHERE user_id = 1`
        ).run(now);

        db.prepare(
          `INSERT INTO user_education (id, user_id, degree, institution, period, details, created_at, updated_at)
           VALUES
             ('edu-1', 1, 'B.S. in Computer Science', 'Stanford University', '2018 - 2022', 'GPA: 3.84 / 4.0 • Focus on Distributed Systems & Human-Computer Interaction', '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z'),
             ('edu-2', 1, 'Full-Stack Web Development Bootcamp', 'App Academy', '2022', 'Immersive 1000-hour software engineering program.', '2026-12-01T09:00:00.000Z', '2026-12-01T09:00:00.000Z')`
        ).run();

        db.prepare(
          `INSERT INTO user_skill_groups (id, user_id, category, sort_order, created_at, updated_at)
           VALUES
             ('sg-1', 1, 'Frontend Engineering', 0, '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z'),
             ('sg-2', 1, 'Backend & Cloud', 1, '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z'),
             ('sg-3', 1, 'Tools & Methodologies', 2, '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z')`
        ).run();

        db.prepare(
          `INSERT INTO user_skills (group_id, name, sort_order) VALUES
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
             ('sg-3', 'Agile / Scrum', 2)`
        ).run();
      } else {
        db.prepare(
          `UPDATE user_profiles
           SET headline = '',
               location = '',
               in_app_reminders = 1,
               email_alerts = 1,
               default_lead_time = '24 hours before interview',
               dark_mode = 0,
               updated_at = ?
           WHERE user_id = ?`
        ).run(now, userId);
      }
    });

    return this.getProfileBundle(userId, accountTier);
  }

  public isTokenRevoked(jti: string, nowMs = Date.now()): boolean {
    const db = this.db;
    db.prepare('DELETE FROM user_revoked_tokens WHERE expires_at <= ?').run(nowMs);
    const row = db
      .prepare('SELECT jti FROM user_revoked_tokens WHERE jti = ?')
      .get(jti) as { jti: string } | undefined;
    return Boolean(row);
  }

  public revokeToken(jti: string, expiresAt: number, nowMs = Date.now()): void {
    const db = this.db;
    db.prepare('DELETE FROM user_revoked_tokens WHERE expires_at <= ?').run(nowMs);
    db.prepare(
      'INSERT OR REPLACE INTO user_revoked_tokens (jti, expires_at) VALUES (?, ?)'
    ).run(jti, expiresAt);
  }

  public getLoginAttempt(
    clientKey: string,
    nowMs = Date.now()
  ): { clientKey: string; failureCount: number; resetAt: number } | null {
    const db = this.db;
    db.prepare('DELETE FROM user_login_attempts WHERE reset_at <= ?').run(nowMs);
    const row = db
      .prepare(
        'SELECT client_key, failure_count, reset_at FROM user_login_attempts WHERE client_key = ?'
      )
      .get(clientKey) as unknown as RawLoginAttemptRow | undefined;

    if (!row) {
      return null;
    }
    return {
      clientKey: row.client_key,
      failureCount: row.failure_count,
      resetAt: row.reset_at,
    };
  }

  public recordLoginFailure(clientKey: string, lockWindowMs: number, nowMs = Date.now()): void {
    this.withTransaction((db) => {
      db.prepare('DELETE FROM user_login_attempts WHERE reset_at <= ?').run(nowMs);
      const existing = db
        .prepare(
          'SELECT client_key, failure_count, reset_at FROM user_login_attempts WHERE client_key = ?'
        )
        .get(clientKey) as unknown as RawLoginAttemptRow | undefined;

      if (!existing) {
        db.prepare(
          'INSERT INTO user_login_attempts (client_key, failure_count, reset_at) VALUES (?, 1, ?)'
        ).run(clientKey, nowMs + lockWindowMs);
        return;
      }

      db.prepare('UPDATE user_login_attempts SET failure_count = ? WHERE client_key = ?').run(
        existing.failure_count + 1,
        clientKey
      );
    });
  }

  public clearLoginFailures(clientKey: string): void {
    this.db.prepare('DELETE FROM user_login_attempts WHERE client_key = ?').run(clientKey);
  }
}
