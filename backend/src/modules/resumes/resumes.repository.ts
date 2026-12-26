import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { NotFoundError } from '../../common/errors.js';
import type { DatabaseClient } from '../../database/client.js';
import type { CreateResumeInput, ResumeContentDto, ResumeItemDto } from './resumes.types.js';

interface RawResumeRow {
  id: string;
  file_name: string;
  target_role: string;
  file_size_label: string;
  is_primary: number;
  data_url: string | null;
  uploaded_at_label: string;
  created_at: string;
  updated_at: string;
}

function mapResume(row: RawResumeRow): ResumeItemDto {
  return {
    id: row.id,
    fileName: row.file_name,
    uploadedAt: row.uploaded_at_label,
    fileSizeLabel: row.file_size_label,
    targetRole: row.target_role,
    isPrimary: row.is_primary === 1,
    hasFile: row.data_url !== null && row.data_url.length > 0,
    createdAt: row.created_at,
  };
}

export class ResumesRepository {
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

  public listResumes(userId: number): ResumeItemDto[] {
    const rows = this.db
      .prepare(
        `SELECT id, file_name, target_role, file_size_label, is_primary, data_url, uploaded_at_label, created_at, updated_at
         FROM resumes
         WHERE user_id = ?
         ORDER BY is_primary DESC, created_at DESC, id DESC`
      )
      .all(userId) as unknown as RawResumeRow[];
    return rows.map(mapResume);
  }

  public countResumes(userId: number): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS count FROM resumes WHERE user_id = ?')
      .get(userId) as unknown as { count: number };
    return Number(row.count);
  }

  private getResumeRow(userId: number, resumeId: string): RawResumeRow {
    const row = this.db
      .prepare(
        `SELECT id, file_name, target_role, file_size_label, is_primary, data_url, uploaded_at_label, created_at, updated_at
         FROM resumes WHERE id = ? AND user_id = ?`
      )
      .get(resumeId, userId) as unknown as RawResumeRow | undefined;
    if (!row) {
      throw new NotFoundError('Resume not found.');
    }
    return row;
  }

  public getResumeContent(userId: number, resumeId: string): ResumeContentDto {
    const row = this.getResumeRow(userId, resumeId);
    return {
      id: row.id,
      fileName: row.file_name,
      dataUrl: row.data_url,
    };
  }

  public createResume(userId: number, input: CreateResumeInput): ResumeItemDto {
    const id = `res-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const isFirstResume = this.countResumes(userId) === 0;

    this.db
      .prepare(
        `INSERT INTO resumes (
           id, user_id, file_name, target_role, file_size_label, is_primary, data_url,
           uploaded_at_label, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Uploaded just now', ?, ?)`
      )
      .run(
        id,
        userId,
        input.fileName,
        input.targetRole ?? 'Targeted resume version',
        input.fileSizeLabel ?? '',
        isFirstResume ? 1 : 0,
        input.dataUrl ?? null,
        now,
        now
      );

    return mapResume(this.getResumeRow(userId, id));
  }

  public setPrimaryResume(userId: number, resumeId: string): void {
    this.withTransaction((db) => {
      const existing = db
        .prepare('SELECT id FROM resumes WHERE id = ? AND user_id = ?')
        .get(resumeId, userId) as { id: string } | undefined;
      if (!existing) {
        throw new NotFoundError('Resume not found.');
      }
      db.prepare('UPDATE resumes SET is_primary = 0 WHERE user_id = ?').run(userId);
      db.prepare('UPDATE resumes SET is_primary = 1, updated_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        resumeId
      );
    });
  }

  public updateResumeTargetRole(userId: number, resumeId: string, targetRole: string): void {
    const res = this.db
      .prepare(
        'UPDATE resumes SET target_role = ?, updated_at = ? WHERE id = ? AND user_id = ?'
      )
      .run(targetRole, new Date().toISOString(), resumeId, userId);
    if (res.changes === 0) {
      throw new NotFoundError('Resume not found.');
    }
  }

  public deleteResume(userId: number, resumeId: string): void {
    this.withTransaction((db) => {
      const existing = db
        .prepare('SELECT id FROM resumes WHERE id = ? AND user_id = ?')
        .get(resumeId, userId) as { id: string } | undefined;
      if (!existing) {
        throw new NotFoundError('Resume not found.');
      }

      db.prepare('DELETE FROM resumes WHERE id = ? AND user_id = ?').run(resumeId, userId);

      // Preserve Module 3 integrity: detach the removed resume from applications.
      db.prepare(
        'UPDATE applications SET attached_resume_id = NULL WHERE user_id = ? AND attached_resume_id = ?'
      ).run(userId, resumeId);

      // Always keep exactly one primary resume when any remain.
      db.prepare(
        `UPDATE resumes
         SET is_primary = 1, updated_at = ?
         WHERE user_id = ? AND id = (
           SELECT id FROM resumes WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1
         )`
      ).run(new Date().toISOString(), userId, userId);
    });
  }

  public resetResumes(userId: number): void {
    this.withTransaction((db) => {
      db.prepare('DELETE FROM resumes WHERE user_id = ?').run(userId);

      if (userId === 1) {
        db.prepare(
          `INSERT INTO resumes (
             id, user_id, file_name, target_role, file_size_label, is_primary, data_url,
             uploaded_at_label, created_at, updated_at
           ) VALUES
             ('res-1', 1, 'Software Engineer Resume 2026.pdf', 'Targeted for Full-Stack Roles', '2.4 MB', 1, NULL, 'Uploaded 2 days ago', '2026-12-15T12:00:00.000Z', '2026-12-15T12:00:00.000Z'),
             ('res-2', 1, 'Frontend Architect CV v4.pdf', 'Targeted for UI/UX & Frontend', '1.8 MB', 0, NULL, 'Uploaded 3 weeks ago', '2026-11-26T12:00:00.000Z', '2026-11-26T12:00:00.000Z'),
             ('res-3', 1, 'General Tech Resume 2025.pdf', 'Standard fallback version', '2.1 MB', 0, NULL, 'Uploaded 2 months ago', '2026-10-17T12:00:00.000Z', '2026-10-17T12:00:00.000Z')`
        ).run();
      }
    });
  }
}

