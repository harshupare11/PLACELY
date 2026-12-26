import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { NotFoundError } from '../../common/errors.js';
import type { DatabaseClient } from '../../database/client.js';
import type {
  ApplicationDto,
  ApplicationNoteDto,
  ApplicationStatus,
  ChecklistItemDto,
  CreateApplicationInput,
  ListApplicationsQuery,
  ListApplicationsResultDto,
  PipelineStatsDto,
  TimelineMilestoneDto,
  UpdateApplicationInput,
  UpdateChecklistInput,
} from './applications.types.js';

interface RawApplicationRow {
  id: string;
  user_id: number;
  company: string;
  role: string;
  location: string;
  applied_date: string;
  follow_up_date: string;
  status: ApplicationStatus;
  job_url: string;
  salary_range: string;
  notes: string;
  attached_resume_id: string | null;
  recruiter_name: string | null;
  recruiter_role: string | null;
  recruiter_email: string | null;
  created_at: string;
  updated_at: string;
}

interface RawNoteRow {
  id: string;
  application_id: string;
  text: string;
  created_label: string;
}

interface RawTimelineRow {
  id: string;
  application_id: string;
  title: string;
  display_date: string;
  description: string;
  status: ApplicationStatus;
}

interface RawChecklistRow {
  id: string;
  application_id: string;
  text: string;
  completed: number;
}

function formatMilestoneDate(isoDate?: string): string {
  const target = isoDate ? new Date(`${isoDate}T00:00:00Z`) : new Date();
  if (Number.isNaN(target.getTime())) {
    return 'Today';
  }
  return target.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatShortMonthDay(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export class ApplicationsRepository {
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

  private hydrateApplications(rows: RawApplicationRow[]): ApplicationDto[] {
    if (rows.length === 0) {
      return [];
    }

    const ids = rows.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(', ');

    const noteRows = this.db
      .prepare(
        `SELECT id, application_id, text, created_label
         FROM application_notes
         WHERE application_id IN (${placeholders})
         ORDER BY sort_order ASC, created_at ASC, id ASC`
      )
      .all(...ids) as unknown as RawNoteRow[];

    const timelineRows = this.db
      .prepare(
        `SELECT id, application_id, title, display_date, description, status
         FROM application_timeline
         WHERE application_id IN (${placeholders})
         ORDER BY sort_order ASC, created_at ASC, id ASC`
      )
      .all(...ids) as unknown as RawTimelineRow[];

    const checklistRows = this.db
      .prepare(
        `SELECT id, application_id, text, completed
         FROM application_checklist
         WHERE application_id IN (${placeholders})
         ORDER BY sort_order ASC, created_at ASC, id ASC`
      )
      .all(...ids) as unknown as RawChecklistRow[];

    const notesByApp = new Map<string, ApplicationNoteDto[]>();
    for (const row of noteRows) {
      const entry: ApplicationNoteDto = {
        id: row.id,
        text: row.text,
        createdAt: row.created_label,
      };
      const arr = notesByApp.get(row.application_id);
      if (arr) arr.push(entry);
      else notesByApp.set(row.application_id, [entry]);
    }

    const timelineByApp = new Map<string, TimelineMilestoneDto[]>();
    for (const row of timelineRows) {
      const entry: TimelineMilestoneDto = {
        id: row.id,
        title: row.title,
        date: row.display_date,
        description: row.description,
        status: row.status,
      };
      const arr = timelineByApp.get(row.application_id);
      if (arr) arr.push(entry);
      else timelineByApp.set(row.application_id, [entry]);
    }

    const checklistByApp = new Map<string, ChecklistItemDto[]>();
    for (const row of checklistRows) {
      const entry: ChecklistItemDto = {
        id: row.id,
        text: row.text,
        completed: row.completed === 1,
      };
      const arr = checklistByApp.get(row.application_id);
      if (arr) arr.push(entry);
      else checklistByApp.set(row.application_id, [entry]);
    }

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      company: row.company,
      role: row.role,
      location: row.location,
      appliedDate: row.applied_date,
      followUpDate: row.follow_up_date,
      status: row.status,
      jobUrl: row.job_url,
      salaryRange: row.salary_range,
      notes: row.notes,
      notesList: notesByApp.get(row.id) ?? [],
      timeline: timelineByApp.get(row.id) ?? [],
      ...(row.attached_resume_id ? { attachedResumeId: row.attached_resume_id } : {}),
      ...(row.recruiter_name || row.recruiter_role || row.recruiter_email
        ? {
            recruiter: {
              name: row.recruiter_name ?? '',
              role: row.recruiter_role ?? '',
              email: row.recruiter_email ?? '',
            },
          }
        : {}),
      checklist: checklistByApp.get(row.id) ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  public getStats(userId: number): PipelineStatsDto {
    const rows = this.db
      .prepare('SELECT status, COUNT(*) AS count FROM applications WHERE user_id = ? GROUP BY status')
      .all(userId) as unknown as Array<{ status: ApplicationStatus; count: number }>;

    const statusCounts: Record<ApplicationStatus, number> = {
      Applied: 0,
      Shortlisted: 0,
      Interview: 0,
      Selected: 0,
      Rejected: 0,
    };

    let total = 0;
    for (const row of rows) {
      const count = Number(row.count);
      if (row.status in statusCounts) {
        statusCounts[row.status] = count;
      }
      total += count;
    }

    const respondedCount = total - statusCounts.Applied;
    const responseRate = total > 0 ? Math.round((respondedCount / total) * 100) : 0;

    return {
      total,
      statusCounts,
      respondedCount,
      responseRate,
    };
  }

  public listApplications(userId: number, query: ListApplicationsQuery): ListApplicationsResultDto {
    const whereClauses: string[] = ['user_id = ?'];
    const params: Array<string | number> = [userId];

    if (query.status !== 'All') {
      whereClauses.push('status = ?');
      params.push(query.status);
    }

    if (query.q.length > 0) {
      const likePattern = `%${query.q.toLowerCase()}%`;
      whereClauses.push(
        '(LOWER(company) LIKE ? OR LOWER(role) LIKE ? OR LOWER(location) LIKE ?)'
      );
      params.push(likePattern, likePattern, likePattern);
    }

    const whereSql = whereClauses.join(' AND ');

    let orderBySql: string;
    switch (query.sort) {
      case 'company':
        orderBySql = 'company COLLATE NOCASE ASC, applied_date DESC, created_at DESC';
        break;
      case 'followup':
        orderBySql =
          "CASE WHEN follow_up_date = '' THEN '9999-12-31' ELSE follow_up_date END ASC, applied_date DESC";
        break;
      case 'status':
        orderBySql = 'status ASC, applied_date DESC, created_at DESC';
        break;
      case 'recent':
      default:
        orderBySql = 'applied_date DESC, created_at DESC, id DESC';
        break;
    }

    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS count FROM applications WHERE ${whereSql}`)
      .get(...params) as unknown as { count: number };
    const total = Number(countRow.count);

    let rows: RawApplicationRow[];
    let page = 1;
    let limit = Math.max(1, total);
    let totalPages = 1;

    if (query.limit !== undefined || query.page !== undefined) {
      limit = query.limit ?? 20;
      totalPages = Math.max(1, Math.ceil(total / limit));
      page = Math.min(query.page ?? 1, totalPages);
      const offset = (page - 1) * limit;

      rows = this.db
        .prepare(
          `SELECT id, user_id, company, role, location, applied_date, follow_up_date, status,
                  job_url, salary_range, notes, attached_resume_id, recruiter_name, recruiter_role,
                  recruiter_email, created_at, updated_at
           FROM applications
           WHERE ${whereSql}
           ORDER BY ${orderBySql}
           LIMIT ? OFFSET ?`
        )
        .all(...params, limit, offset) as unknown as RawApplicationRow[];
    } else {
      rows = this.db
        .prepare(
          `SELECT id, user_id, company, role, location, applied_date, follow_up_date, status,
                  job_url, salary_range, notes, attached_resume_id, recruiter_name, recruiter_role,
                  recruiter_email, created_at, updated_at
           FROM applications
           WHERE ${whereSql}
           ORDER BY ${orderBySql}`
        )
        .all(...params) as unknown as RawApplicationRow[];
    }

    return {
      applications: this.hydrateApplications(rows),
      pagination: {
        total,
        page,
        limit,
        totalPages,
      },
      stats: this.getStats(userId),
    };
  }

  public getApplicationById(userId: number, applicationId: string): ApplicationDto {
    const row = this.db
      .prepare(
        `SELECT id, user_id, company, role, location, applied_date, follow_up_date, status,
                job_url, salary_range, notes, attached_resume_id, recruiter_name, recruiter_role,
                recruiter_email, created_at, updated_at
         FROM applications
         WHERE id = ? AND user_id = ?`
      )
      .get(applicationId, userId) as unknown as RawApplicationRow | undefined;

    if (!row) {
      throw new NotFoundError('Application not found.');
    }

    return this.hydrateApplications([row])[0]!;
  }

  public createApplication(userId: number, input: CreateApplicationInput): ApplicationDto {
    const id = `app-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    this.withTransaction((db) => {
      db.prepare(
        `INSERT INTO applications (
           id, user_id, company, role, location, applied_date, follow_up_date, status,
           job_url, salary_range, notes, attached_resume_id, recruiter_name, recruiter_role,
           recruiter_email, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        userId,
        input.company,
        input.role,
        input.location,
        input.appliedDate,
        input.followUpDate,
        input.status,
        input.jobUrl,
        input.salaryRange,
        input.notes,
        input.attachedResumeId ?? null,
        input.recruiter?.name ?? null,
        input.recruiter?.role ?? null,
        input.recruiter?.email ?? null,
        now,
        now
      );

      db.prepare(
        `INSERT INTO application_timeline (
           id, application_id, title, display_date, description, status, sort_order, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(
        `tl-${crypto.randomUUID()}`,
        id,
        'Application Submitted',
        formatMilestoneDate(input.appliedDate),
        `Applied for ${input.role} at ${input.company}.`,
        input.status,
        now
      );

      if (input.notes.trim().length > 0) {
        db.prepare(
          `INSERT INTO application_notes (
             id, application_id, text, created_label, sort_order, created_at
           ) VALUES (?, ?, ?, 'Just now', 0, ?)`
        ).run(`note-${crypto.randomUUID()}`, id, input.notes.trim(), now);
      }

      db.prepare(
        `INSERT INTO application_checklist (
           id, application_id, text, completed, sort_order, created_at
         ) VALUES (?, ?, ?, 0, 0, ?)`
      ).run(
        `chk-${crypto.randomUUID()}`,
        id,
        `Research ${input.company} product & engineering blog`,
        now
      );
    });

    return this.getApplicationById(userId, id);
  }

  public updateApplication(
    userId: number,
    applicationId: string,
    input: UpdateApplicationInput
  ): ApplicationDto {
    this.withTransaction((db) => {
      const existing = db
        .prepare(
          `SELECT id, user_id, company, role, location, applied_date, follow_up_date, status,
                  job_url, salary_range, notes, attached_resume_id, recruiter_name, recruiter_role,
                  recruiter_email, created_at, updated_at
           FROM applications WHERE id = ? AND user_id = ?`
        )
        .get(applicationId, userId) as unknown as RawApplicationRow | undefined;

      if (!existing) {
        throw new NotFoundError('Application not found.');
      }

      const now = new Date().toISOString();
      const nextStatus = input.status ?? existing.status;

      const recruiterName =
        input.recruiter === undefined
          ? existing.recruiter_name
          : input.recruiter === null
          ? null
          : input.recruiter.name || null;
      const recruiterRole =
        input.recruiter === undefined
          ? existing.recruiter_role
          : input.recruiter === null
          ? null
          : input.recruiter.role || null;
      const recruiterEmail =
        input.recruiter === undefined
          ? existing.recruiter_email
          : input.recruiter === null
          ? null
          : input.recruiter.email || null;

      const attachedResumeId =
        input.attachedResumeId === undefined
          ? existing.attached_resume_id
          : input.attachedResumeId;

      db.prepare(
        `UPDATE applications
         SET company = ?,
             role = ?,
             location = ?,
             applied_date = ?,
             follow_up_date = ?,
             status = ?,
             job_url = ?,
             salary_range = ?,
             notes = ?,
             attached_resume_id = ?,
             recruiter_name = ?,
             recruiter_role = ?,
             recruiter_email = ?,
             updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        input.company ?? existing.company,
        input.role ?? existing.role,
        input.location ?? existing.location,
        input.appliedDate ?? existing.applied_date,
        input.followUpDate ?? existing.follow_up_date,
        nextStatus,
        input.jobUrl ?? existing.job_url,
        input.salaryRange ?? existing.salary_range,
        input.notes ?? existing.notes,
        attachedResumeId,
        recruiterName,
        recruiterRole,
        recruiterEmail,
        now,
        applicationId,
        userId
      );

      if (input.status !== undefined && input.status !== existing.status) {
        const orderRow = db
          .prepare(
            'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM application_timeline WHERE application_id = ?'
          )
          .get(applicationId) as unknown as { max_order: number };
        db.prepare(
          `INSERT INTO application_timeline (
             id, application_id, title, display_date, description, status, sort_order, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `tl-${crypto.randomUUID()}`,
          applicationId,
          nextStatus === 'Selected' ? 'Offer Received' : `${nextStatus} Stage`,
          formatMilestoneDate(),
          `Application updated to ${nextStatus}.`,
          nextStatus,
          Number(orderRow.max_order) + 1,
          now
        );
      }
    });

    return this.getApplicationById(userId, applicationId);
  }

  public updateApplicationStatus(
    userId: number,
    applicationId: string,
    status: ApplicationStatus,
    note?: string
  ): ApplicationDto {
    this.withTransaction((db) => {
      const existing = db
        .prepare('SELECT id, status FROM applications WHERE id = ? AND user_id = ?')
        .get(applicationId, userId) as unknown as { id: string; status: ApplicationStatus } | undefined;

      if (!existing) {
        throw new NotFoundError('Application not found.');
      }

      const now = new Date().toISOString();
      db.prepare('UPDATE applications SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        status,
        now,
        applicationId,
        userId
      );

      const orderRow = db
        .prepare(
          'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM application_timeline WHERE application_id = ?'
        )
        .get(applicationId) as unknown as { max_order: number };

      db.prepare(
        `INSERT INTO application_timeline (
           id, application_id, title, display_date, description, status, sort_order, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        `tl-${crypto.randomUUID()}`,
        applicationId,
        status === 'Selected' ? 'Offer Received' : `${status} Stage`,
        formatMilestoneDate(),
        note?.trim() || `Status updated from ${existing.status} to ${status}.`,
        status,
        Number(orderRow.max_order) + 1,
        now
      );
    });

    return this.getApplicationById(userId, applicationId);
  }

  public deleteApplication(userId: number, applicationId: string): { id: string; company: string } {
    const existing = this.db
      .prepare('SELECT id, company FROM applications WHERE id = ? AND user_id = ?')
      .get(applicationId, userId) as unknown as { id: string; company: string } | undefined;

    if (!existing) {
      throw new NotFoundError('Application not found.');
    }

    this.db
      .prepare('DELETE FROM applications WHERE id = ? AND user_id = ?')
      .run(applicationId, userId);

    return existing;
  }

  public addNote(
    userId: number,
    applicationId: string,
    text: string
  ): { note: ApplicationNoteDto; application: ApplicationDto } {
    const noteId = `note-${crypto.randomUUID()}`;
    const createdLabel = formatShortMonthDay();

    this.withTransaction((db) => {
      const appExists = db
        .prepare('SELECT id FROM applications WHERE id = ? AND user_id = ?')
        .get(applicationId, userId);
      if (!appExists) {
        throw new NotFoundError('Application not found.');
      }

      const orderRow = db
        .prepare(
          'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM application_notes WHERE application_id = ?'
        )
        .get(applicationId) as unknown as { max_order: number };

      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO application_notes (
           id, application_id, text, created_label, sort_order, created_at
         ) VALUES (?, ?, ?, ?, ?, ?)`
      ).run(noteId, applicationId, text, createdLabel, Number(orderRow.max_order) + 1, now);

      db.prepare('UPDATE applications SET updated_at = ? WHERE id = ?').run(now, applicationId);
    });

    const application = this.getApplicationById(userId, applicationId);
    const note = application.notesList.find((n) => n.id === noteId)!;
    return { note, application };
  }

  public deleteNote(userId: number, applicationId: string, noteId: string): ApplicationDto {
    this.withTransaction((db) => {
      const appExists = db
        .prepare('SELECT id FROM applications WHERE id = ? AND user_id = ?')
        .get(applicationId, userId);
      if (!appExists) {
        throw new NotFoundError('Application not found.');
      }

      const res = db
        .prepare('DELETE FROM application_notes WHERE id = ? AND application_id = ?')
        .run(noteId, applicationId);
      if (res.changes === 0) {
        throw new NotFoundError('Application note not found.');
      }

      db.prepare('UPDATE applications SET updated_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        applicationId
      );
    });

    return this.getApplicationById(userId, applicationId);
  }

  public addChecklistItem(
    userId: number,
    applicationId: string,
    text: string
  ): { item: ChecklistItemDto; application: ApplicationDto } {
    const itemId = `chk-${crypto.randomUUID()}`;

    this.withTransaction((db) => {
      const appExists = db
        .prepare('SELECT id FROM applications WHERE id = ? AND user_id = ?')
        .get(applicationId, userId);
      if (!appExists) {
        throw new NotFoundError('Application not found.');
      }

      const orderRow = db
        .prepare(
          'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM application_checklist WHERE application_id = ?'
        )
        .get(applicationId) as unknown as { max_order: number };

      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO application_checklist (
           id, application_id, text, completed, sort_order, created_at
         ) VALUES (?, ?, ?, 0, ?, ?)`
      ).run(itemId, applicationId, text, Number(orderRow.max_order) + 1, now);

      db.prepare('UPDATE applications SET updated_at = ? WHERE id = ?').run(now, applicationId);
    });

    const application = this.getApplicationById(userId, applicationId);
    const item = application.checklist.find((c) => c.id === itemId)!;
    return { item, application };
  }

  public updateChecklistItem(
    userId: number,
    applicationId: string,
    itemId: string,
    input: UpdateChecklistInput
  ): { item: ChecklistItemDto; application: ApplicationDto } {
    this.withTransaction((db) => {
      const appExists = db
        .prepare('SELECT id FROM applications WHERE id = ? AND user_id = ?')
        .get(applicationId, userId);
      if (!appExists) {
        throw new NotFoundError('Application not found.');
      }

      const existing = db
        .prepare(
          'SELECT id, text, completed FROM application_checklist WHERE id = ? AND application_id = ?'
        )
        .get(itemId, applicationId) as unknown as
        | { id: string; text: string; completed: number }
        | undefined;
      if (!existing) {
        throw new NotFoundError('Checklist item not found.');
      }

      const nextCompleted =
        input.completed !== undefined ? (input.completed ? 1 : 0) : existing.completed;
      const nextText = input.text ?? existing.text;

      db.prepare(
        'UPDATE application_checklist SET completed = ?, text = ? WHERE id = ? AND application_id = ?'
      ).run(nextCompleted, nextText, itemId, applicationId);

      db.prepare('UPDATE applications SET updated_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        applicationId
      );
    });

    const application = this.getApplicationById(userId, applicationId);
    const item = application.checklist.find((c) => c.id === itemId)!;
    return { item, application };
  }

  public deleteChecklistItem(
    userId: number,
    applicationId: string,
    itemId: string
  ): ApplicationDto {
    this.withTransaction((db) => {
      const appExists = db
        .prepare('SELECT id FROM applications WHERE id = ? AND user_id = ?')
        .get(applicationId, userId);
      if (!appExists) {
        throw new NotFoundError('Application not found.');
      }

      const res = db
        .prepare('DELETE FROM application_checklist WHERE id = ? AND application_id = ?')
        .run(itemId, applicationId);
      if (res.changes === 0) {
        throw new NotFoundError('Checklist item not found.');
      }

      db.prepare('UPDATE applications SET updated_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        applicationId
      );
    });

    return this.getApplicationById(userId, applicationId);
  }

  public resetApplications(userId: number): ApplicationDto[] {
    this.withTransaction((db) => {
      db.prepare('DELETE FROM applications WHERE user_id = ?').run(userId);
    });

    if (userId === 1) {
      // Re-seed starter applications for workspace user #1
      this.withTransaction((db) => {
        db.exec(`
          INSERT OR IGNORE INTO applications (
            id, user_id, company, role, location, applied_date, follow_up_date, status,
            job_url, salary_range, notes, attached_resume_id, recruiter_name, recruiter_role, recruiter_email,
            created_at, updated_at
          ) VALUES
            ('app-1', 1, 'TechCorp Global', 'Senior Frontend Engineer', 'San Francisco, CA (Remote)', '2026-12-01', '2026-12-20', 'Interview', 'https://careers.techcorpglobal.example/senior-frontend', '$160k - $195k + Equity', 'Spoke with Sarah (Recruiter). Emphasized React performance optimization experience and design systems familiarity.', 'res-1', 'Sarah Jenkins', 'Recruiter', 'sarah.jenkins@techcorpglobal.example', '2026-12-01T12:00:00.000Z', '2026-12-14T12:00:00.000Z'),
            ('app-2', 1, 'Stripe', 'Product Designer', 'Remote', '2026-11-28', '2026-12-21', 'Interview', 'https://stripe.com/jobs/product-designer', '$155k - $185k', 'Portfolio review focused on fintech checkout flows and design token architecture.', 'res-2', 'Marcus Reid', 'Design Recruiter', 'mreid@stripe.example', '2026-11-28T12:00:00.000Z', '2026-12-15T12:00:00.000Z'),
            ('app-3', 1, 'Google', 'Senior Frontend Engineer', 'Mountain View, CA', '2026-12-10', '2026-12-24', 'Applied', 'https://careers.google.com/jobs/results', '$175k - $215k', 'Referred by former colleague on the Workspace UI team.', 'res-1', NULL, NULL, NULL, '2026-12-10T12:00:00.000Z', '2026-12-10T12:00:00.000Z'),
            ('app-4', 1, 'Figma', 'UX Researcher', 'San Francisco, CA', '2026-11-22', '2026-12-22', 'Shortlisted', 'https://figma.com/careers', '$145k - $170k', 'Case study submitted alongside research portfolio.', 'res-2', NULL, NULL, NULL, '2026-11-22T12:00:00.000Z', '2026-12-02T12:00:00.000Z'),
            ('app-5', 1, 'Apple', 'iOS Developer', 'Cupertino, CA', '2026-10-30', '', 'Selected', 'https://jobs.apple.com', '$170k - $205k', 'Final offer package received; reviewing equity vesting schedule.', 'res-1', NULL, NULL, NULL, '2026-10-30T12:00:00.000Z', '2026-12-11T12:00:00.000Z'),
            ('app-6', 1, 'Microsoft', 'Cloud Architect', 'Redmond, WA', '2026-10-15', '', 'Rejected', 'https://careers.microsoft.com', '$165k - $195k', 'Role closed after team headcount shift.', 'res-3', NULL, NULL, NULL, '2026-10-15T12:00:00.000Z', '2026-11-05T12:00:00.000Z'),
            ('app-7', 1, 'Stellar Technologies', 'Staff UI Engineer', 'New York, NY (Hybrid)', '2026-11-08', '', 'Selected', 'https://stellartech.example/careers', '$180k - $210k', 'Received official offer letter 2 hours ago!', 'res-1', NULL, NULL, NULL, '2026-11-08T12:00:00.000Z', '2026-12-17T12:00:00.000Z'),
            ('app-8', 1, 'Linear', 'Product Designer', 'San Francisco, CA', '2026-11-26', '2026-12-23', 'Interview', 'https://linear.app/careers', '$150k - $180k', 'In-person HR & culture session at Howard St.', 'res-2', NULL, NULL, NULL, '2026-11-26T12:00:00.000Z', '2026-12-12T12:00:00.000Z'),
            ('app-9', 1, 'Vercel', 'Full Stack Developer', 'Hybrid', '2026-12-03', '2026-12-24', 'Interview', 'https://vercel.com/careers', '$160k - $190k', 'Take-home real-time collaborative document editor assessment in progress.', 'res-1', NULL, NULL, NULL, '2026-12-03T12:00:00.000Z', '2026-12-15T12:00:00.000Z'),
            ('app-10', 1, 'Nexus Labs', 'Product UI Designer', 'San Francisco, CA', '2026-11-30', '2026-12-18', 'Interview', 'https://nexuslabs.example/jobs', '$145k - $175k', 'Portfolio review scheduled for tomorrow at 10:00 AM.', 'res-2', NULL, NULL, NULL, '2026-11-30T12:00:00.000Z', '2026-12-16T12:00:00.000Z'),
            ('app-11', 1, 'Apex Innovations', 'Full Stack Lead', 'Austin, TX (Remote)', '2026-12-14', '2026-12-28', 'Applied', 'https://apexinnovations.example/careers', '$165k - $195k', 'Submitted tailored cover note highlighting cloud architecture experience.', 'res-1', NULL, NULL, NULL, '2026-12-14T12:00:00.000Z', '2026-12-14T12:00:00.000Z'),
            ('app-12', 1, 'Notion', 'Design Systems Engineer', 'San Francisco, CA', '2026-12-05', '2026-12-22', 'Shortlisted', 'https://notion.so/careers', '$160k - $190k', 'Recruiter screen passed; awaiting technical scheduling link.', 'res-2', NULL, NULL, NULL, '2026-12-05T12:00:00.000Z', '2026-12-11T12:00:00.000Z');

          INSERT OR IGNORE INTO application_notes (id, application_id, text, created_label, sort_order, created_at) VALUES
            ('n-1', 'app-1', 'Spoke with Sarah (Recruiter) on Dec 6. Emphasized React performance optimization experience and design systems familiarity.', 'Dec 6', 0, '2026-12-06T12:00:00.000Z'),
            ('n-2', 'app-1', 'Team uses Next.js, Tailwind, and GraphQL extensively. Mentioned open-source component library during the call.', 'Dec 8', 1, '2026-12-08T12:00:00.000Z'),
            ('n-3', 'app-1', 'Next round focuses heavily on live coding architecture and state management patterns.', 'Dec 12', 2, '2026-12-12T12:00:00.000Z'),
            ('n-2-1', 'app-2', 'Completed hiring manager screen with positive feedback on systems thinking.', 'Dec 4', 0, '2026-12-04T12:00:00.000Z'),
            ('n-3-1', 'app-3', 'Referral confirmation email received. Waiting on recruiter outreach.', 'Dec 10', 0, '2026-12-10T12:00:00.000Z'),
            ('n-4-1', 'app-4', 'Recruiter confirmed hiring team is reviewing qualitative study deck.', 'Dec 2', 0, '2026-12-02T12:00:00.000Z'),
            ('n-5-1', 'app-5', 'Verbal offer extended by engineering director.', 'Dec 11', 0, '2026-12-11T12:00:00.000Z'),
            ('n-7-1', 'app-7', 'Recruiter sent written offer packet with signing bonus.', 'Today', 0, '2026-12-17T10:00:00.000Z');

          INSERT OR IGNORE INTO application_timeline (id, application_id, title, display_date, description, status, sort_order, created_at) VALUES
            ('tl-1', 'app-1', 'Application Submitted', 'Dec 1, 2026', 'Applied via TechCorp Careers portal using Software Engineer Resume 2026.pdf', 'Applied', 0, '2026-12-01T12:00:00.000Z'),
            ('tl-2', 'app-1', 'Shortlisted', 'Dec 6, 2026', 'Recruiter reach out via email. Initial screening call completed successfully.', 'Shortlisted', 1, '2026-12-06T12:00:00.000Z'),
            ('tl-3', 'app-1', 'Interview Stage', 'Dec 14, 2026', 'Technical deep dive and system design presentation scheduled with engineering leads.', 'Interview', 2, '2026-12-14T12:00:00.000Z'),
            ('tl-2-1', 'app-2', 'Application Submitted', 'Nov 28, 2026', 'Submitted application with Frontend Architect CV v4.pdf', 'Applied', 0, '2026-11-28T12:00:00.000Z'),
            ('tl-2-2', 'app-2', 'Shortlisted', 'Dec 3, 2026', 'Portfolio selected for hiring manager review.', 'Shortlisted', 1, '2026-12-03T12:00:00.000Z'),
            ('tl-2-3', 'app-2', 'Interview Stage', 'Dec 15, 2026', 'Technical & frontend architecture video round scheduled.', 'Interview', 2, '2026-12-15T12:00:00.000Z'),
            ('tl-3-1', 'app-3', 'Application Submitted', 'Dec 10, 2026', 'Submitted via employee referral link.', 'Applied', 0, '2026-12-10T12:00:00.000Z'),
            ('tl-4-1', 'app-4', 'Application Submitted', 'Nov 22, 2026', 'Applied directly through Figma career portal.', 'Applied', 0, '2026-11-22T12:00:00.000Z'),
            ('tl-4-2', 'app-4', 'Shortlisted', 'Dec 2, 2026', 'Moved to hiring lead review queue.', 'Shortlisted', 1, '2026-12-02T12:00:00.000Z'),
            ('tl-5-1', 'app-5', 'Application Submitted', 'Oct 30, 2026', 'Applied to Consumer Apps division.', 'Applied', 0, '2026-10-30T12:00:00.000Z'),
            ('tl-5-2', 'app-5', 'Interview Stage', 'Nov 18, 2026', 'Completed 4-round virtual onsite.', 'Interview', 1, '2026-11-18T12:00:00.000Z'),
            ('tl-5-3', 'app-5', 'Offer Received', 'Dec 11, 2026', 'Selected for role; offer letter delivered.', 'Selected', 2, '2026-12-11T12:00:00.000Z'),
            ('tl-6-1', 'app-6', 'Application Submitted', 'Oct 15, 2026', 'Applied for Azure Core team.', 'Applied', 0, '2026-10-15T12:00:00.000Z'),
            ('tl-6-2', 'app-6', 'Application Closed', 'Nov 5, 2026', 'Position filled internally.', 'Rejected', 1, '2026-11-05T12:00:00.000Z'),
            ('tl-7-1', 'app-7', 'Application Submitted', 'Nov 8, 2026', 'Applied with Software Engineer Resume 2026.pdf', 'Applied', 0, '2026-11-08T12:00:00.000Z'),
            ('tl-7-2', 'app-7', 'Offer Received', 'Dec 17, 2026', 'Selected after executive architecture review.', 'Selected', 1, '2026-12-17T12:00:00.000Z'),
            ('tl-8-1', 'app-8', 'Application Submitted', 'Nov 26, 2026', 'Applied via Linear jobs page.', 'Applied', 0, '2026-11-26T12:00:00.000Z'),
            ('tl-8-2', 'app-8', 'Interview Stage', 'Dec 12, 2026', 'Invited for in-person culture chat.', 'Interview', 1, '2026-12-12T12:00:00.000Z'),
            ('tl-9-1', 'app-9', 'Application Submitted', 'Dec 3, 2026', 'Applied for DX Platform team.', 'Applied', 0, '2026-12-03T12:00:00.000Z'),
            ('tl-9-2', 'app-9', 'Take-Home Assessment', 'Dec 15, 2026', 'Received collaborative editor take-home prompt.', 'Interview', 1, '2026-12-15T12:00:00.000Z'),
            ('tl-10-1', 'app-10', 'Application Submitted', 'Nov 30, 2026', 'Applied with Frontend Architect CV v4.pdf', 'Applied', 0, '2026-11-30T12:00:00.000Z'),
            ('tl-10-2', 'app-10', 'Portfolio Review', 'Dec 16, 2026', 'Panel portfolio walkthrough confirmed.', 'Interview', 1, '2026-12-16T12:00:00.000Z'),
            ('tl-11-1', 'app-11', 'Application Submitted', 'Dec 14, 2026', 'Submitted application via company portal.', 'Applied', 0, '2026-12-14T12:00:00.000Z'),
            ('tl-12-1', 'app-12', 'Application Submitted', 'Dec 5, 2026', 'Applied directly.', 'Applied', 0, '2026-12-05T12:00:00.000Z'),
            ('tl-12-2', 'app-12', 'Shortlisted', 'Dec 11, 2026', 'Moved to technical screen queue.', 'Shortlisted', 1, '2026-12-11T12:00:00.000Z');

          INSERT OR IGNORE INTO application_checklist (id, application_id, text, completed, sort_order, created_at) VALUES
            ('c-1', 'app-1', 'Review TechCorp design system docs', 1, 0, '2026-12-01T12:00:00.000Z'),
            ('c-2', 'app-1', 'Prepare architecture case study slides', 0, 1, '2026-12-01T12:01:00.000Z'),
            ('c-3', 'app-1', 'Prepare 3 questions for David', 0, 2, '2026-12-01T12:02:00.000Z'),
            ('c-2-1', 'app-2', 'Review fiber architecture and virtualization notes', 1, 0, '2026-11-28T12:00:00.000Z'),
            ('c-2-2', 'app-2', 'Prepare micro-frontend migration questions', 1, 1, '2026-11-28T12:01:00.000Z'),
            ('c-3-1', 'app-3', 'Brush up on DOM rendering and accessibility patterns', 0, 0, '2026-12-10T12:00:00.000Z'),
            ('c-4-1', 'app-4', 'Summarize usability testing metrics', 1, 0, '2026-11-22T12:00:00.000Z'),
            ('c-5-1', 'app-5', 'Compare compensation breakdown', 1, 0, '2026-10-30T12:00:00.000Z'),
            ('c-7-1', 'app-7', 'Schedule offer review call', 1, 0, '2026-11-08T12:00:00.000Z'),
            ('c-8-1', 'app-8', 'Bring photo ID and portfolio device', 1, 0, '2026-11-26T12:00:00.000Z'),
            ('c-9-1', 'app-9', 'Set up boilerplate repo with Tailwind and tests', 1, 0, '2026-12-03T12:00:00.000Z'),
            ('c-9-2', 'app-9', 'Implement WebSocket sync state layer', 0, 1, '2026-12-03T12:01:00.000Z'),
            ('c-10-1', 'app-10', 'Update Figma prototype links', 1, 0, '2026-11-30T12:00:00.000Z');
        `);
      });
    }

    return this.listApplications(userId, { status: 'All', q: '', sort: 'recent' }).applications;
  }
}
