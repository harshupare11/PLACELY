import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { NotFoundError } from '../../common/errors.js';
import type { DatabaseClient } from '../../database/client.js';
import type {
  InterviewActionType,
  InterviewDto,
  InterviewFormat,
  InterviewReminderLeadTime,
  InterviewRoundType,
} from './interviews.types.js';

interface RawInterviewRow {
  id: string;
  application_id: string;
  company: string;
  role: string;
  location_or_mode: string;
  round_type: InterviewRoundType;
  format: InterviewFormat;
  scheduled_date: string;
  scheduled_time: string;
  display_time: string;
  countdown_label: string;
  action_type: InterviewActionType;
  action_url: string;
  reminder_lead_time: InterviewReminderLeadTime;
  interviewer_info: string;
  prep_notes: string;
  reminder_enabled: number;
  created_at: string;
  updated_at: string;
}

const INTERVIEW_COLUMNS = `id, application_id, company, role, location_or_mode, round_type, format,
       scheduled_date, scheduled_time, display_time, countdown_label, action_type, action_url,
       reminder_lead_time, interviewer_info, prep_notes, reminder_enabled, created_at, updated_at`;

export interface InterviewUpsertRecord {
  applicationId: string;
  company: string;
  role: string;
  locationOrMode: string;
  roundType: InterviewRoundType;
  format: InterviewFormat;
  scheduledDate: string;
  scheduledTime: string;
  displayTime: string;
  countdownLabel: string;
  actionType: InterviewActionType;
  actionUrl: string;
  reminderLeadTime: InterviewReminderLeadTime;
  interviewerInfo: string;
  prepNotes: string;
  reminderEnabled: boolean;
}

function mapInterview(row: RawInterviewRow): InterviewDto {
  return {
    id: row.id,
    applicationId: row.application_id,
    company: row.company,
    role: row.role,
    locationOrMode: row.location_or_mode,
    roundType: row.round_type,
    format: row.format,
    scheduledDate: row.scheduled_date,
    scheduledTime: row.scheduled_time,
    displayTime: row.display_time,
    countdownLabel: row.countdown_label,
    actionType: row.action_type,
    actionUrl: row.action_url,
    reminderLeadTime: row.reminder_lead_time,
    interviewerInfo: row.interviewer_info,
    prepNotes: row.prep_notes,
    reminderEnabled: row.reminder_enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class InterviewsRepository {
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

  private selectById(userId: number, interviewId: string): RawInterviewRow | undefined {
    return this.db
      .prepare(
        `SELECT ${INTERVIEW_COLUMNS}
         FROM interviews WHERE id = ? AND user_id = ?`
      )
      .get(interviewId, userId) as unknown as RawInterviewRow | undefined;
  }

  public listInterviews(userId: number): InterviewDto[] {
    const rows = this.db
      .prepare(
        `SELECT ${INTERVIEW_COLUMNS}
         FROM interviews
         WHERE user_id = ?
         ORDER BY scheduled_date ASC, scheduled_time ASC, created_at ASC`
      )
      .all(userId) as unknown as RawInterviewRow[];
    return rows.map(mapInterview);
  }

  public getInterviewById(userId: number, interviewId: string): InterviewDto {
    const row = this.selectById(userId, interviewId);
    if (!row) {
      throw new NotFoundError('Interview not found.');
    }
    return mapInterview(row);
  }

  public createInterview(
    userId: number,
    record: InterviewUpsertRecord
  ): InterviewDto {
    const id = `int-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    this.withTransaction((db) => {
      db.prepare(
        `INSERT INTO interviews (
           id, user_id, application_id, company, role, location_or_mode, round_type, format,
           scheduled_date, scheduled_time, display_time, countdown_label, action_type, action_url,
           reminder_lead_time, interviewer_info, prep_notes, reminder_enabled, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        userId,
        record.applicationId,
        record.company,
        record.role,
        record.locationOrMode,
        record.roundType,
        record.format,
        record.scheduledDate,
        record.scheduledTime,
        record.displayTime,
        record.countdownLabel,
        record.actionType,
        record.actionUrl,
        record.reminderLeadTime,
        record.interviewerInfo,
        record.prepNotes,
        record.reminderEnabled ? 1 : 0,
        now,
        now
      );
    });

    return this.getInterviewById(userId, id);
  }

  public updateInterview(
    userId: number,
    interviewId: string,
    record: InterviewUpsertRecord
  ): InterviewDto {
    this.withTransaction((db) => {
      const existing = db
        .prepare('SELECT id FROM interviews WHERE id = ? AND user_id = ?')
        .get(interviewId, userId) as { id: string } | undefined;
      if (!existing) {
        throw new NotFoundError('Interview not found.');
      }

      db.prepare(
        `UPDATE interviews
         SET application_id = ?,
             company = ?,
             role = ?,
             location_or_mode = ?,
             round_type = ?,
             format = ?,
             scheduled_date = ?,
             scheduled_time = ?,
             display_time = ?,
             countdown_label = ?,
             action_type = ?,
             action_url = ?,
             reminder_lead_time = ?,
             interviewer_info = ?,
             prep_notes = ?,
             reminder_enabled = ?,
             updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        record.applicationId,
        record.company,
        record.role,
        record.locationOrMode,
        record.roundType,
        record.format,
        record.scheduledDate,
        record.scheduledTime,
        record.displayTime,
        record.countdownLabel,
        record.actionType,
        record.actionUrl,
        record.reminderLeadTime,
        record.interviewerInfo,
        record.prepNotes,
        record.reminderEnabled ? 1 : 0,
        new Date().toISOString(),
        interviewId,
        userId
      );
    });

    return this.getInterviewById(userId, interviewId);
  }

  public deleteInterview(userId: number, interviewId: string): { id: string } {
    const existing = this.db
      .prepare('SELECT id FROM interviews WHERE id = ? AND user_id = ?')
      .get(interviewId, userId) as { id: string } | undefined;
    if (!existing) {
      throw new NotFoundError('Interview not found.');
    }
    this.db
      .prepare('DELETE FROM interviews WHERE id = ? AND user_id = ?')
      .run(interviewId, userId);
    return { id: existing.id };
  }

  public resetInterviews(userId: number): void {
    this.withTransaction((db) => {
      db.prepare('DELETE FROM interviews WHERE user_id = ?').run(userId);

      if (userId === 1) {
        const seeds: Array<{
          id: string;
          applicationId: string;
          company: string;
          role: string;
          locationOrMode: string;
          roundType: InterviewRoundType;
          format: InterviewFormat;
          date: string;
          time: string;
          displayTime: string;
          countdownLabel: string;
          actionType: InterviewActionType;
          actionUrl: string;
          leadTime: InterviewReminderLeadTime;
          interviewerInfo: string;
          prepNotes: string;
        }> = [
          {
            id: 'int-1',
            applicationId: 'app-1',
            company: 'TechCorp Global',
            role: 'Senior Frontend Engineer',
            locationOrMode: 'Remote',
            roundType: 'Technical',
            format: 'Video',
            date: '2026-12-17',
            time: '14:30',
            displayTime: 'Today, 2:30 PM',
            countdownLabel: 'Starts in 2h 15m',
            actionType: 'join',
            actionUrl: 'https://meet.google.com/abc-defg-hij',
            leadTime: '2 hours before',
            interviewerInfo:
              'Interviewer: David Chen (Staff Eng). Focus on system design and React performance.',
            prepNotes:
              'Review fiber architecture, virtualization for large lists, and custom hooks best practices. Prepare question regarding micro-frontend migration timeline.',
          },
          {
            id: 'int-2',
            applicationId: 'app-10',
            company: 'Nexus Labs',
            role: 'Product UI Designer',
            locationOrMode: 'San Francisco, CA',
            roundType: 'Portfolio Review',
            format: 'Video',
            date: '2026-12-18',
            time: '10:00',
            displayTime: 'Tomorrow, 10:00 AM',
            countdownLabel: 'In 1 day',
            actionType: 'join',
            actionUrl: 'https://meet.google.com/nexus-portfolio',
            leadTime: '2 hours before',
            interviewerInfo:
              'Interviewer: Elena Vance (Principal Designer). Walkthrough of 2 end-to-end product case studies.',
            prepNotes:
              'Highlight accessibility improvements, token system rollout, and measurable conversion uplift from checkout redesign.',
          },
          {
            id: 'int-3',
            applicationId: 'app-2',
            company: 'Stripe',
            role: 'Senior Frontend Engineer',
            locationOrMode: 'Remote',
            roundType: 'Technical',
            format: 'Video',
            date: '2026-12-18',
            time: '14:00',
            displayTime: 'Tomorrow, 2:00 PM',
            countdownLabel: 'In 24 hours',
            actionType: 'join',
            actionUrl: 'https://meet.google.com/stripe-tech-room',
            leadTime: '2 hours before',
            interviewerInfo:
              'Interviewer: Sarah Jenkins (Engineering Manager). Focus on system design and React performance.',
            prepNotes:
              'Review fiber architecture, virtualization for large lists, and custom hooks best practices. Prepare question regarding micro-frontend migration timeline.',
          },
          {
            id: 'int-4',
            applicationId: 'app-8',
            company: 'Linear',
            role: 'Product Designer',
            locationOrMode: 'San Francisco, CA',
            roundType: 'HR / Culture',
            format: 'In-person',
            date: '2026-12-20',
            time: '10:30',
            displayTime: 'Dec 20, 10:30 AM',
            countdownLabel: 'In 3 days',
            actionType: 'directions',
            actionUrl: 'https://maps.google.com/?q=500+Howard+St+San+Francisco',
            leadTime: '1 day before',
            interviewerInfo:
              'Location: 500 Howard St, Suite 400. Bring photo ID and portfolio device.',
            prepNotes:
              'Highlight user research methods, design system scalability, and cross-functional collaboration stories.',
          },
          {
            id: 'int-5',
            applicationId: 'app-9',
            company: 'Vercel',
            role: 'Full Stack Developer',
            locationOrMode: 'Hybrid',
            roundType: 'Assessment',
            format: 'Take-home',
            date: '2026-12-24',
            time: '17:00',
            displayTime: 'Dec 24, 5:00 PM',
            countdownLabel: 'Due in 7 days',
            actionType: 'portal',
            actionUrl: 'https://vercel.com/careers',
            leadTime: '2 days before',
            interviewerInfo:
              'Scope: Build a real-time collaborative document editor using Next.js & WebSockets.',
            prepNotes:
              'Set up boilerplate repo with Tailwind and Jest. Plan out state management logic for offline sync prior to starting the timer.',
          },
        ];

        const insert = db.prepare(
          `INSERT INTO interviews (
             id, user_id, application_id, company, role, location_or_mode, round_type, format,
             scheduled_date, scheduled_time, display_time, countdown_label, action_type, action_url,
             reminder_lead_time, interviewer_info, prep_notes, reminder_enabled, created_at, updated_at
           ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
        );
        for (const seed of seeds) {
          insert.run(
            seed.id,
            seed.applicationId,
            seed.company,
            seed.role,
            seed.locationOrMode,
            seed.roundType,
            seed.format,
            seed.date,
            seed.time,
            seed.displayTime,
            seed.countdownLabel,
            seed.actionType,
            seed.actionUrl,
            seed.leadTime,
            seed.interviewerInfo,
            seed.prepNotes,
            '2026-12-10T12:00:00.000Z',
            '2026-12-10T12:00:00.000Z'
          );
        }
      }
    });
  }
}

