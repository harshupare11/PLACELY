import {
  BadRequestError,
  ForbiddenError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { AdminRuntimeConfig } from '../../config/env.js';
import {
  constantTimeCompareHex,
  constantTimeCompareStrings,
  generateSalt,
  hashPassword,
  signSessionToken,
  verifySessionToken,
} from './admin.crypto.js';
import type { AdminMongoRepository } from './admin.mongodb.repository.js';
import type {
  AdminAuthResultDto,
  AdminConfigDto,
  AdminSessionDto,
  AdminStatusDto,
  AuditLogEntryDto,
  AuthenticatedAdminContext,
  ChangeAdminPasswordInput,
  LoginAdminInput,
  SetupAdminInput,
  UpdateAdminConfigInput,
} from './admin.types.js';

export class AdminService {
  constructor(
    private readonly repository: AdminMongoRepository,
    private readonly runtimeConfig: AdminRuntimeConfig,
    private readonly logger: Logger
  ) {}

  private get configuredViaEnv(): boolean {
    return this.runtimeConfig.passcode.length > 0;
  }

  public async getStatus(): Promise<AdminStatusDto> {
    const [account, config] = await Promise.all([
      this.repository.getAccount(),
      this.repository.getConfig(),
    ]);

    return {
      configuredViaEnv: this.configuredViaEnv,
      needsSetup: !this.configuredViaEnv && !account,
      requireLoginOnLaunch: config.requireLoginOnLaunch,
      accountTierOverride: config.accountTierOverride,
      systemAnnouncement: config.systemAnnouncement,
    };
  }

  public async setupAdmin(input: SetupAdminInput): Promise<AdminAuthResultDto> {
    if (this.configuredViaEnv) {
      throw new ForbiddenError('Admin passcode is managed via server environment configuration.');
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(input.password, salt);

    const account = await this.repository.claimAccountWithAudit({
      email: input.email,
      passwordHash,
      salt,
    });

    this.logger.info('Admin account claimed', { email: account.email });

    const token = signSessionToken({
      email: account.email,
      secret: this.runtimeConfig.sessionSecret,
      ttlMs: this.runtimeConfig.sessionTtlMs,
    });

    return {
      token,
      admin: { email: account.email, role: 'admin' },
    };
  }

  public async loginAdmin(
    input: LoginAdminInput,
    clientIp: string
  ): Promise<AdminAuthResultDto> {
    const normalizedClientKey = clientIp.trim() || 'unknown';
    const existingAttempts = await this.repository.getLoginAttempt(normalizedClientKey);

    if (
      existingAttempts &&
      existingAttempts.failureCount >= this.runtimeConfig.maxLoginAttempts
    ) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existingAttempts.resetAt - Date.now()) / 1000)
      );
      this.logger.warn('Admin login rate limit exceeded', {
        clientKey: normalizedClientKey,
        retryAfterSeconds,
      });
      throw new TooManyRequestsError(
        'Too many failed login attempts. Please try again later.',
        { retryAfterSeconds }
      );
    }

    if (this.configuredViaEnv) {
      const ok = constantTimeCompareStrings(input.password, this.runtimeConfig.passcode);
      if (!ok) {
        await this.repository.recordLoginFailure(
          normalizedClientKey,
          this.runtimeConfig.lockWindowMs
        );
        throw new UnauthorizedError('Invalid admin credentials.');
      }

      await this.repository.clearLoginFailures(normalizedClientKey);
      await this.repository.appendAuditLog(
        input.email,
        'Admin Sign-In',
        'Authenticated via environment passcode.'
      );
      this.logger.info('Admin authenticated via env passcode', { email: input.email });

      const token = signSessionToken({
        email: input.email,
        secret: this.runtimeConfig.sessionSecret,
        ttlMs: this.runtimeConfig.sessionTtlMs,
      });

      return {
        token,
        admin: { email: input.email, role: 'admin' },
      };
    }

    const account = await this.repository.getAccount();
    if (!account) {
      throw new BadRequestError(
        'Admin account has not been configured yet. Complete first-run setup.'
      );
    }

    const candidateHash = hashPassword(input.password, account.salt);
    const emailMatches = constantTimeCompareStrings(input.email, account.email);
    const hashMatches = constantTimeCompareHex(candidateHash, account.passwordHash);

    if (!emailMatches || !hashMatches) {
      await this.repository.recordLoginFailure(
        normalizedClientKey,
        this.runtimeConfig.lockWindowMs
      );
      throw new UnauthorizedError('Invalid email or password.');
    }

    await this.repository.clearLoginFailures(normalizedClientKey);
    await this.repository.appendAuditLog(
      account.email,
      'Admin Sign-In',
      'Session started via password.'
    );
    this.logger.info('Admin authenticated via password', { email: account.email });

    const token = signSessionToken({
      email: account.email,
      secret: this.runtimeConfig.sessionSecret,
      ttlMs: this.runtimeConfig.sessionTtlMs,
    });

    return {
      token,
      admin: { email: account.email, role: 'admin' },
    };
  }

  public async authenticateToken(token: string): Promise<AuthenticatedAdminContext> {
    const payload = verifySessionToken(token, this.runtimeConfig.sessionSecret);
    if (!payload || (await this.repository.isTokenRevoked(payload.jti))) {
      throw new UnauthorizedError('Session is invalid or has expired.', {
        reason: 'INVALID_SESSION',
      });
    }

    return {
      email: payload.email,
      role: 'admin',
      jti: payload.jti,
      exp: payload.exp,
    };
  }

  public async logoutAdmin(admin: AuthenticatedAdminContext): Promise<{ ok: true }> {
    await this.repository.revokeToken(admin.jti, admin.exp);
    await this.repository.appendAuditLog(admin.email, 'Admin Sign-Out', 'Session terminated.');
    this.logger.info('Admin signed out', { email: admin.email });
    return { ok: true };
  }

  public async getSession(adminEmail: string, auditLimit = 50): Promise<AdminSessionDto> {
    const [config, auditLogs] = await Promise.all([
      this.repository.getConfig(),
      this.repository.listAuditLogs(auditLimit),
    ]);

    return {
      admin: { email: adminEmail, role: 'admin' },
      configuredViaEnv: this.configuredViaEnv,
      config,
      auditLogs,
    };
  }

  public async updateConfig(
    adminEmail: string,
    input: UpdateAdminConfigInput
  ): Promise<{ config: AdminConfigDto; auditLogs: AuditLogEntryDto[] }> {
    const config = await this.repository.updateConfigWithAudit(input, adminEmail);
    const auditLogs = await this.repository.listAuditLogs(50);
    return { config, auditLogs };
  }

  public async changePassword(
    adminEmail: string,
    input: ChangeAdminPasswordInput
  ): Promise<{ ok: true; auditLogs: AuditLogEntryDto[] }> {
    if (this.configuredViaEnv) {
      throw new BadRequestError('Passcode is controlled by the ADMIN_PASSCODE server secret.');
    }

    const account = await this.repository.getAccount();
    if (!account) {
      throw new BadRequestError('No claimed admin account found.');
    }

    const currentHash = hashPassword(input.currentPassword, account.salt);
    if (!constantTimeCompareHex(currentHash, account.passwordHash)) {
      throw new UnauthorizedError('Current password is incorrect.', {
        reason: 'INVALID_CURRENT_PASSWORD',
      });
    }

    const newSalt = generateSalt();
    const newHash = hashPassword(input.newPassword, newSalt);
    await this.repository.updatePasswordWithAudit({
      actorEmail: adminEmail,
      passwordHash: newHash,
      salt: newSalt,
    });
    this.logger.info('Admin password rotated', { email: adminEmail });

    return {
      ok: true,
      auditLogs: await this.repository.listAuditLogs(50),
    };
  }

  public async listAuditLogs(limit = 50): Promise<{ auditLogs: AuditLogEntryDto[] }> {
    return {
      auditLogs: await this.repository.listAuditLogs(limit),
    };
  }

  public async clearAuditLogs(
    adminEmail: string
  ): Promise<{ auditLogs: AuditLogEntryDto[] }> {
    await this.repository.clearAuditLogsWithEntry(adminEmail);
    return {
      auditLogs: await this.repository.listAuditLogs(50),
    };
  }

  public async recordSecurityEvent(
    actor: string,
    action: string,
    detail: string
  ): Promise<void> {
    await this.repository.appendAuditLog(actor, action, detail);
  }
}
