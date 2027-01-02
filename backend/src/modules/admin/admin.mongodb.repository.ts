import crypto from 'node:crypto';
import { ForbiddenError } from '../../common/errors.js';
import { AdminAccountModel } from '../../database/models/admin-account.model.js';
import { AdminAuditLogModel } from '../../database/models/admin-audit-log.model.js';
import { AdminConfigModel } from '../../database/models/admin-config.model.js';
import { AdminLoginAttemptModel } from '../../database/models/admin-login-attempt.model.js';
import { AdminRevokedTokenModel } from '../../database/models/admin-revoked-token.model.js';
import type {
  AdminAccountRecord,
  AdminConfigDto,
  AuditLogEntryDto,
  LoginAttemptRecord,
  UpdateAdminConfigInput,
} from './admin.types.js';

const MAX_RETAINED_AUDIT_LOGS = 500;

function mapAccount(doc: {
  _id: number;
  email: string;
  passwordHash: string;
  salt: string;
  claimedAt: string;
  updatedAt: string;
}): AdminAccountRecord {
  return {
    id: doc._id,
    email: doc.email,
    passwordHash: doc.passwordHash,
    salt: doc.salt,
    claimedAt: doc.claimedAt,
    updatedAt: doc.updatedAt,
  };
}

function mapConfig(doc: {
  _id: number;
  requireLoginOnLaunch: boolean;
  accountTierOverride: string;
  systemAnnouncement: string;
  updatedAt: string;
}): AdminConfigDto {
  return {
    requireLoginOnLaunch: doc.requireLoginOnLaunch,
    accountTierOverride: doc.accountTierOverride,
    systemAnnouncement: doc.systemAnnouncement,
    updatedAt: doc.updatedAt,
  };
}

function mapAuditLog(doc: {
  _id: string;
  actor: string;
  action: string;
  detail: string;
  createdAt: string;
}): AuditLogEntryDto {
  return {
    id: doc._id,
    actor: doc.actor,
    action: doc.action,
    detail: doc.detail,
    createdAt: doc.createdAt,
  };
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  );
}

export class AdminMongoRepository {
  private async insertAuditLog(
    actor: string,
    action: string,
    detail: string
  ): Promise<void> {
    const id = `aud-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();

    await AdminAuditLogModel.create({
      _id: id,
      actor,
      action,
      detail,
      createdAt,
    });

    const total = await AdminAuditLogModel.countDocuments();
    if (total > MAX_RETAINED_AUDIT_LOGS) {
      const oldestLogs = await AdminAuditLogModel.find()
        .sort({ createdAt: 1, _id: 1 })
        .limit(total - MAX_RETAINED_AUDIT_LOGS)
        .select({ _id: 1 })
        .lean<Array<{ _id: string }>>();

      if (oldestLogs.length > 0) {
        await AdminAuditLogModel.deleteMany({
          _id: { $in: oldestLogs.map((entry) => entry._id) },
        });
      }
    }
  }

  public async getAccount(): Promise<AdminAccountRecord | null> {
    const doc = await AdminAccountModel.findById(1).lean();
    return doc ? mapAccount(doc) : null;
  }

  public async claimAccountWithAudit(params: {
    email: string;
    passwordHash: string;
    salt: string;
  }): Promise<AdminAccountRecord> {
    const existing = await AdminAccountModel.findById(1).lean();
    if (existing) {
      throw new ForbiddenError('Admin account has already been claimed.');
    }

    const now = new Date().toISOString();
    try {
      const created = await AdminAccountModel.create({
        _id: 1,
        email: params.email,
        passwordHash: params.passwordHash,
        salt: params.salt,
        claimedAt: now,
        updatedAt: now,
      });

      await this.insertAuditLog(
        params.email,
        'Admin Account Claimed',
        'Initial admin credentials configured on server.'
      );

      return mapAccount(created.toObject());
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ForbiddenError('Admin account has already been claimed.');
      }
      throw err;
    }
  }

  public async updatePasswordWithAudit(params: {
    actorEmail: string;
    passwordHash: string;
    salt: string;
  }): Promise<void> {
    const now = new Date().toISOString();
    await AdminAccountModel.updateOne(
      { _id: 1 },
      {
        $set: {
          passwordHash: params.passwordHash,
          salt: params.salt,
          updatedAt: now,
        },
      }
    );

    await this.insertAuditLog(
      params.actorEmail,
      'Password Rotated',
      'Admin password updated with fresh salt.'
    );
  }

  public async getConfig(): Promise<AdminConfigDto> {
    const doc = await AdminConfigModel.findById(1).lean();
    if (doc) {
      return mapConfig(doc);
    }

    const now = new Date().toISOString();
    try {
      const created = await AdminConfigModel.create({
        _id: 1,
        requireLoginOnLaunch: true,
        accountTierOverride: 'Pro Account',
        systemAnnouncement: '',
        updatedAt: now,
      });
      return mapConfig(created.toObject());
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        const retry = await AdminConfigModel.findById(1).lean();
        if (retry) {
          return mapConfig(retry);
        }
      }
      throw err;
    }
  }

  public async updateConfigWithAudit(
    partial: UpdateAdminConfigInput,
    actorEmail: string
  ): Promise<AdminConfigDto> {
    const current = await this.getConfig();
    const next: AdminConfigDto = {
      requireLoginOnLaunch:
        partial.requireLoginOnLaunch ?? current.requireLoginOnLaunch,
      accountTierOverride:
        partial.accountTierOverride ?? current.accountTierOverride,
      systemAnnouncement:
        partial.systemAnnouncement ?? current.systemAnnouncement,
      updatedAt: new Date().toISOString(),
    };

    const updated = await AdminConfigModel.findByIdAndUpdate(
      1,
      {
        $set: {
          requireLoginOnLaunch: next.requireLoginOnLaunch,
          accountTierOverride: next.accountTierOverride,
          systemAnnouncement: next.systemAnnouncement,
          updatedAt: next.updatedAt,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean();

    await this.insertAuditLog(
      actorEmail,
      'Updated Admin Settings',
      `Startup gate: ${next.requireLoginOnLaunch ? 'On' : 'Off'} · Tier: ${next.accountTierOverride}`
    );

    return updated ? mapConfig(updated) : next;
  }

  public async listAuditLogs(limit = 50): Promise<AuditLogEntryDto[]> {
    const docs = await AdminAuditLogModel.find()
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    return docs.map(mapAuditLog);
  }

  public async appendAuditLog(
    actor: string,
    action: string,
    detail: string
  ): Promise<void> {
    await this.insertAuditLog(actor, action, detail);
  }

  public async clearAuditLogsWithEntry(actorEmail: string): Promise<void> {
    await AdminAuditLogModel.deleteMany({});
    await this.insertAuditLog(
      actorEmail,
      'Audit Log Cleared',
      'Previous entries cleared.'
    );
  }

  public async isTokenRevoked(jti: string, nowMs = Date.now()): Promise<boolean> {
    await AdminRevokedTokenModel.deleteMany({ expiresAt: { $lte: nowMs } });
    const doc = await AdminRevokedTokenModel.findById(jti)
      .select({ _id: 1 })
      .lean();
    return Boolean(doc);
  }

  public async revokeToken(
    jti: string,
    expiresAt: number,
    nowMs = Date.now()
  ): Promise<void> {
    await AdminRevokedTokenModel.deleteMany({ expiresAt: { $lte: nowMs } });
    await AdminRevokedTokenModel.findByIdAndUpdate(
      jti,
      { $set: { expiresAt } },
      { upsert: true, runValidators: true }
    );
  }

  public async getLoginAttempt(
    clientKey: string,
    nowMs = Date.now()
  ): Promise<LoginAttemptRecord | null> {
    await AdminLoginAttemptModel.deleteMany({ resetAt: { $lte: nowMs } });
    const doc = await AdminLoginAttemptModel.findById(clientKey).lean();
    if (!doc) {
      return null;
    }
    return {
      clientKey: doc._id,
      failureCount: doc.failureCount,
      resetAt: doc.resetAt,
    };
  }

  public async recordLoginFailure(
    clientKey: string,
    lockWindowMs: number,
    nowMs = Date.now()
  ): Promise<LoginAttemptRecord> {
    await AdminLoginAttemptModel.deleteMany({ resetAt: { $lte: nowMs } });

    const doc = await AdminLoginAttemptModel.findOneAndUpdate(
      { _id: clientKey },
      [
        {
          $set: {
            failureCount: {
              $add: [{ $ifNull: ['$failureCount', 0] }, 1],
            },
            resetAt: {
              $ifNull: ['$resetAt', nowMs + lockWindowMs],
            },
          },
        },
      ],
      {
        upsert: true,
        updatePipeline: true,
        returnDocument: 'after',
      }
    ).lean();

    if (!doc) {
      throw new Error('Failed to record admin login attempt.');
    }

    return {
      clientKey: doc._id,
      failureCount: doc.failureCount,
      resetAt: doc.resetAt,
    };
  }

  public async clearLoginFailures(clientKey: string): Promise<void> {
    await AdminLoginAttemptModel.deleteOne({ _id: clientKey });
  }
}
