import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { ForbiddenError } from '../../common/errors.js';
import type { DatabaseClient } from '../../database/client.js';
import type {
  AdminAccountRecord,
  AdminConfigDto,
  AuditLogEntryDto,
  LoginAttemptRecord,
  UpdateAdminConfigInput,
} from './admin.types.js';

const MAX_RETAINED_AUDIT_LOGS = 500;

interface RawAdminAccountRow {
  id: number;
  email: string;
  password_hash: string;
  salt: string;
  claimed_at: string;
  updated_at: string;
}

interface RawAdminConfigRow {
  id: number;
  require_login_on_launch: number;
  account_tier_override: string;
  system_announcement: string;
  updated_at: string;
}

interface RawAuditLogRow {
  id: string;
  actor: string;
  action: string;
  detail: string;
  created_at: string;
}

interface RawLoginAttemptRow {
  client_key: string;
  failure_count: number;
  reset_at: number;
}

function mapAccount(row: RawAdminAccountRow): AdminAccountRecord {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    salt: row.salt,
    claimedAt: row.claimed_at,
    updatedAt: row.updated_at,
  };
}

function mapConfig(row: RawAdminConfigRow): AdminConfigDto {
  return {
    requireLoginOnLaunch: row.require_login_on_launch === 1,
    accountTierOverride: row.account_tier_override,
    systemAnnouncement: row.system_announcement,
    updatedAt: row.updated_at,
  };
}

function mapAuditLog(row: RawAuditLogRow): AuditLogEntryDto {
  return {
    id: row.id,
    actor: row.actor,
    action: row.action,
    detail: row.detail,
    createdAt: row.created_at,
  };
}

export class AdminRepository {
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

  private insertAuditLog(db: DatabaseSync, actor: string, action: string, detail: string): void {
    const id = `aud-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();

    db.prepare(
      'INSERT INTO admin_audit_logs (id, actor, action, detail, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, actor, action, detail, createdAt);

    db.prepare(
      `DELETE FROM admin_audit_logs
       WHERE id NOT IN (
         SELECT id FROM admin_audit_logs ORDER BY created_at DESC, id DESC LIMIT ?
       )`
    ).run(MAX_RETAINED_AUDIT_LOGS);
  }

  public getAccount(): AdminAccountRecord | null {
    const row = this.db
      .prepare(
        'SELECT id, email, password_hash, salt, claimed_at, updated_at FROM admin_accounts WHERE id = 1'
      )
      .get() as RawAdminAccountRow | undefined;

    return row ? mapAccount(row) : null;
  }

  public claimAccountWithAudit(params: {
    email: string;
    passwordHash: string;
    salt: string;
  }): AdminAccountRecord {
    return this.withTransaction((db) => {
      const existing = db.prepare('SELECT id FROM admin_accounts WHERE id = 1').get();
      if (existing) {
        throw new ForbiddenError('Admin account has already been claimed.');
      }

      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO admin_accounts (id, email, password_hash, salt, claimed_at, updated_at)
         VALUES (1, ?, ?, ?, ?, ?)`
      ).run(params.email, params.passwordHash, params.salt, now, now);

      this.insertAuditLog(
        db,
        params.email,
        'Admin Account Claimed',
        'Initial admin credentials configured on server.'
      );

      const created = db
        .prepare(
          'SELECT id, email, password_hash, salt, claimed_at, updated_at FROM admin_accounts WHERE id = 1'
        )
        .get() as unknown as RawAdminAccountRow;

      return mapAccount(created);
    });
  }

  public updatePasswordWithAudit(params: {
    actorEmail: string;
    passwordHash: string;
    salt: string;
  }): void {
    this.withTransaction((db) => {
      const now = new Date().toISOString();
      db.prepare(
        'UPDATE admin_accounts SET password_hash = ?, salt = ?, updated_at = ? WHERE id = 1'
      ).run(params.passwordHash, params.salt, now);

      this.insertAuditLog(
        db,
        params.actorEmail,
        'Password Rotated',
        'Admin password updated with fresh salt.'
      );
    });
  }

  public getConfig(): AdminConfigDto {
    const db = this.db;
    let row = db
      .prepare(
        `SELECT id, require_login_on_launch, account_tier_override, system_announcement, updated_at
         FROM admin_config WHERE id = 1`
      )
      .get() as RawAdminConfigRow | undefined;

    if (!row) {
      const now = new Date().toISOString();
      db.prepare(
        `INSERT OR IGNORE INTO admin_config
         (id, require_login_on_launch, account_tier_override, system_announcement, updated_at)
         VALUES (1, 0, 'Pro Account', '', ?)`
      ).run(now);
      row = db
        .prepare(
          `SELECT id, require_login_on_launch, account_tier_override, system_announcement, updated_at
           FROM admin_config WHERE id = 1`
        )
        .get() as unknown as RawAdminConfigRow;
    }

    return mapConfig(row);
  }

  public updateConfigWithAudit(
    partial: UpdateAdminConfigInput,
    actorEmail: string
  ): AdminConfigDto {
    return this.withTransaction((db) => {
      const current = this.getConfig();
      const next: AdminConfigDto = {
        requireLoginOnLaunch: partial.requireLoginOnLaunch ?? current.requireLoginOnLaunch,
        accountTierOverride: partial.accountTierOverride ?? current.accountTierOverride,
        systemAnnouncement: partial.systemAnnouncement ?? current.systemAnnouncement,
        updatedAt: new Date().toISOString(),
      };

      db.prepare(
        `UPDATE admin_config
         SET require_login_on_launch = ?,
             account_tier_override = ?,
             system_announcement = ?,
             updated_at = ?
         WHERE id = 1`
      ).run(
        next.requireLoginOnLaunch ? 1 : 0,
        next.accountTierOverride,
        next.systemAnnouncement,
        next.updatedAt
      );

      this.insertAuditLog(
        db,
        actorEmail,
        'Updated Admin Settings',
        `Startup gate: ${next.requireLoginOnLaunch ? 'On' : 'Off'} · Tier: ${next.accountTierOverride}`
      );

      return next;
    });
  }

  public listAuditLogs(limit = 50): AuditLogEntryDto[] {
    const rows = this.db
      .prepare(
        `SELECT id, actor, action, detail, created_at
         FROM admin_audit_logs
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .all(limit) as unknown as RawAuditLogRow[];

    return rows.map(mapAuditLog);
  }

  public appendAuditLog(actor: string, action: string, detail: string): void {
    this.withTransaction((db) => {
      this.insertAuditLog(db, actor, action, detail);
    });
  }

  public clearAuditLogsWithEntry(actorEmail: string): void {
    this.withTransaction((db) => {
      db.prepare('DELETE FROM admin_audit_logs').run();
      this.insertAuditLog(db, actorEmail, 'Audit Log Cleared', 'Previous entries cleared.');
    });
  }

  public isTokenRevoked(jti: string, nowMs = Date.now()): boolean {
    const db = this.db;
    db.prepare('DELETE FROM admin_revoked_tokens WHERE expires_at <= ?').run(nowMs);
    const row = db
      .prepare('SELECT jti FROM admin_revoked_tokens WHERE jti = ?')
      .get(jti) as { jti: string } | undefined;
    return Boolean(row);
  }

  public revokeToken(jti: string, expiresAt: number, nowMs = Date.now()): void {
    const db = this.db;
    db.prepare('DELETE FROM admin_revoked_tokens WHERE expires_at <= ?').run(nowMs);
    db.prepare(
      'INSERT OR REPLACE INTO admin_revoked_tokens (jti, expires_at) VALUES (?, ?)'
    ).run(jti, expiresAt);
  }

  public getLoginAttempt(clientKey: string, nowMs = Date.now()): LoginAttemptRecord | null {
    const db = this.db;
    db.prepare('DELETE FROM admin_login_attempts WHERE reset_at <= ?').run(nowMs);
    const row = db
      .prepare(
        'SELECT client_key, failure_count, reset_at FROM admin_login_attempts WHERE client_key = ?'
      )
      .get(clientKey) as RawLoginAttemptRow | undefined;

    if (!row) {
      return null;
    }
    return {
      clientKey: row.client_key,
      failureCount: row.failure_count,
      resetAt: row.reset_at,
    };
  }

  public recordLoginFailure(
    clientKey: string,
    lockWindowMs: number,
    nowMs = Date.now()
  ): LoginAttemptRecord {
    return this.withTransaction((db) => {
      db.prepare('DELETE FROM admin_login_attempts WHERE reset_at <= ?').run(nowMs);
      const existing = db
        .prepare(
          'SELECT client_key, failure_count, reset_at FROM admin_login_attempts WHERE client_key = ?'
        )
        .get(clientKey) as RawLoginAttemptRow | undefined;

      if (!existing) {
        const resetAt = nowMs + lockWindowMs;
        db.prepare(
          'INSERT INTO admin_login_attempts (client_key, failure_count, reset_at) VALUES (?, 1, ?)'
        ).run(clientKey, resetAt);
        return { clientKey, failureCount: 1, resetAt };
      }

      const nextCount = existing.failure_count + 1;
      db.prepare('UPDATE admin_login_attempts SET failure_count = ? WHERE client_key = ?').run(
        nextCount,
        clientKey
      );
      return { clientKey, failureCount: nextCount, resetAt: existing.reset_at };
    });
  }

  public clearLoginFailures(clientKey: string): void {
    this.db.prepare('DELETE FROM admin_login_attempts WHERE client_key = ?').run(clientKey);
  }
}
