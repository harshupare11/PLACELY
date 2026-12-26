import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { DatabaseClient } from '../../database/client.js';
import type {
  ActivityItemDto,
  ActivityType,
  NotificationItemDto,
  RecordActivityInput,
  RecordNotificationInput,
} from './feed.types.js';

interface RawActivityRow {
  id: string;
  type: ActivityType;
  prefix_text: string;
  highlight_text: string;
  suffix_text: string;
  timestamp_label: string;
  created_at: string;
}

interface RawNotificationRow {
  id: string;
  title: string;
  detail: string;
  time_label: string;
  read: number;
  target_tab: string;
  target_app_id: string | null;
  created_at: string;
}

const ACTIVITY_RETENTION_LIMIT = 50;
const NOTIFICATION_RETENTION_LIMIT = 50;

function mapActivity(row: RawActivityRow): ActivityItemDto {
  return {
    id: row.id,
    type: row.type,
    prefixText: row.prefix_text,
    highlightText: row.highlight_text,
    suffixText: row.suffix_text,
    timestampLabel: row.timestamp_label,
    createdAt: row.created_at,
  };
}

function mapNotification(row: RawNotificationRow): NotificationItemDto {
  return {
    id: row.id,
    title: row.title,
    detail: row.detail,
    timeLabel: row.time_label,
    read: row.read === 1,
    targetTab: row.target_tab,
    ...(row.target_app_id ? { targetAppId: row.target_app_id } : {}),
    createdAt: row.created_at,
  };
}

export class FeedRepository {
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

  public listActivities(userId: number, limit = 20): ActivityItemDto[] {
    const rows = this.db
      .prepare(
        `SELECT id, type, prefix_text, highlight_text, suffix_text, timestamp_label, created_at
         FROM activities
         WHERE user_id = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT ?`
      )
      .all(userId, limit) as unknown as RawActivityRow[];
    return rows.map(mapActivity);
  }

  public listNotifications(userId: number, limit = 30): NotificationItemDto[] {
    const rows = this.db
      .prepare(
        `SELECT id, title, detail, time_label, read, target_tab, target_app_id, created_at
         FROM notifications
         WHERE user_id = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT ?`
      )
      .all(userId, limit) as unknown as RawNotificationRow[];
    return rows.map(mapNotification);
  }

  public insertActivity(userId: number, input: RecordActivityInput): ActivityItemDto {
    const id = `act-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    this.withTransaction((db) => {
      db.prepare(
        `INSERT INTO activities (id, user_id, type, prefix_text, highlight_text, suffix_text, timestamp_label, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Just now', ?)`
      ).run(id, userId, input.type, input.prefixText, input.highlightText ?? '', input.suffixText ?? '', now);

      db.prepare(
        `DELETE FROM activities WHERE user_id = ? AND id NOT IN (
           SELECT id FROM activities WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?
         )`
      ).run(userId, userId, ACTIVITY_RETENTION_LIMIT);
    });

    const row = this.db
      .prepare(
        `SELECT id, type, prefix_text, highlight_text, suffix_text, timestamp_label, created_at
         FROM activities WHERE id = ? AND user_id = ?`
      )
      .get(id, userId) as unknown as RawActivityRow;
    return mapActivity(row);
  }

  public insertNotification(
    userId: number,
    input: RecordNotificationInput
  ): NotificationItemDto {
    const id = `notif-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    this.withTransaction((db) => {
      db.prepare(
        `INSERT INTO notifications (id, user_id, title, detail, time_label, read, target_tab, target_app_id, created_at)
         VALUES (?, ?, ?, ?, 'Just now', 0, '', NULL, ?)`
      ).run(id, userId, input.title, input.detail ?? '', now);

      if (input.targetTab) {
        db.prepare('UPDATE notifications SET target_tab = ? WHERE id = ?').run(
          input.targetTab,
          id
        );
      }
      if (input.targetAppId) {
        db.prepare('UPDATE notifications SET target_app_id = ? WHERE id = ?').run(
          input.targetAppId,
          id
        );
      }

      db.prepare(
        `DELETE FROM notifications WHERE user_id = ? AND id NOT IN (
           SELECT id FROM notifications WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?
         )`
      ).run(userId, userId, NOTIFICATION_RETENTION_LIMIT);
    });

    const row = this.db
      .prepare(
        `SELECT id, title, detail, time_label, read, target_tab, target_app_id, created_at
         FROM notifications WHERE id = ? AND user_id = ?`
      )
      .get(id, userId) as unknown as RawNotificationRow;
    return mapNotification(row);
  }

  public markNotificationRead(userId: number, notificationId: string): boolean {
    const existing = this.db
      .prepare('SELECT id FROM notifications WHERE id = ? AND user_id = ?')
      .get(notificationId, userId) as { id: string } | undefined;
    if (!existing) {
      return false;
    }
    this.db
      .prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?')
      .run(notificationId, userId);
    return true;
  }

  public markAllNotificationsRead(userId: number): void {
    this.db
      .prepare('UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0')
      .run(userId);
  }

  public resetWorkspaceFeed(userId: number): void {
    this.withTransaction((db) => {
      db.prepare('DELETE FROM activities WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM notifications WHERE user_id = ?').run(userId);

      if (userId === 1) {
        const nowBase = Date.now();
        const iso = (hoursAgo: number) =>
          new Date(nowBase - hoursAgo * 3600 * 1000).toISOString();

        db.prepare(
          `INSERT INTO activities (id, user_id, type, prefix_text, highlight_text, suffix_text, timestamp_label, created_at)
           VALUES
             ('act-1', 1, 'offer', 'Received job offer from ', 'Stellar Technologies', '.', '2 hours ago', ?),
             ('act-2', 1, 'interview', 'Scheduled interview for ', 'TechCorp Global', '.', 'Yesterday', ?),
             ('act-3', 1, 'applied', 'Applied to ', 'Apex Innovations', ' as Full Stack Lead.', '3 days ago', ?),
             ('act-4', 1, 'resume', 'Updated master resume v4.2 with cloud certs.', '', '', '4 days ago', ?)`
        ).run(iso(2), iso(24), iso(72), iso(96));

        db.prepare(
          `INSERT INTO notifications (id, user_id, title, detail, time_label, read, target_tab, target_app_id, created_at)
           VALUES
             ('notif-1', 1, 'Interview today at 2:30 PM', 'TechCorp Global — Technical Round with David Chen', '2h 15m away', 0, 'interviews', NULL, ?),
             ('notif-2', 1, 'Offer received from Stellar Technologies', 'Staff UI Engineer offer packet is ready for review.', '2 hours ago', 0, 'application-details', 'app-7', ?),
             ('notif-3', 1, 'Portfolio Review tomorrow at 10:00 AM', 'Nexus Labs — Product UI Designer', 'In 1 day', 1, 'interviews', NULL, ?)`
        ).run(iso(2), iso(2), iso(24));
      }
    });
  }
}

