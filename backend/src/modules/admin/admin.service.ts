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
import type { AdminRepository } from './admin.repository.js';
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
    private readonly repository: AdminRepository,
    private readonly runtimeConfig: AdminRuntimeConfig,
    private readonly logger: Logger
  ) {}

  private get configuredViaEnv(): boolean {
    return this.runtimeConfig.passcode.length > 0;
  }

  public getStatus(): AdminStatusDto {
    const account = this.repository.getAccount();
    const config = this.repository.getConfig();

    return {
      configuredViaEnv: this.configuredViaEnv,
      needsSetup: !this.configuredViaEnv && !account,
      requireLoginOnLaunch: config.requireLoginOnLaunch,
      accountTierOverride: config.accountTierOverride,
      systemAnnouncement: config.systemAnnouncement,
    };
  }

  public setupAdmin(input: SetupAdminInput): AdminAuthResultDto {
    if (this.configuredViaEnv) {
      throw new ForbiddenError('Admin passcode is managed via server environment configuration.');
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(input.password, salt);

    const account = this.repository.claimAccountWithAudit({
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

  public loginAdmin(input: LoginAdminInput, clientIp: string): AdminAuthResultDto {
    const normalizedClientKey = clientIp.trim() || 'unknown';
    const existingAttempts = this.repository.getLoginAttempt(normalizedClientKey);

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
        this.repository.recordLoginFailure(
          normalizedClientKey,
          this.runtimeConfig.lockWindowMs
        );
        throw new UnauthorizedError('Invalid admin credentials.');
      }

      this.repository.clearLoginFailures(normalizedClientKey);
      this.repository.appendAuditLog(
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

    const account = this.repository.getAccount();
    if (!account) {
      throw new BadRequestError(
        'Admin account has not been configured yet. Complete first-run setup.'
      );
    }

    const candidateHash = hashPassword(input.password, account.salt);
    const emailMatches = constantTimeCompareStrings(input.email, account.email);
    const hashMatches = constantTimeCompareHex(candidateHash, account.passwordHash);

    if (!emailMatches || !hashMatches) {
      this.repository.recordLoginFailure(
        normalizedClientKey,
        this.runtimeConfig.lockWindowMs
      );
      throw new UnauthorizedError('Invalid email or password.');
    }

    this.repository.clearLoginFailures(normalizedClientKey);
    this.repository.appendAuditLog(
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

  public authenticateToken(token: string): AuthenticatedAdminContext {
    const payload = verifySessionToken(token, this.runtimeConfig.sessionSecret);
    if (!payload || this.repository.isTokenRevoked(payload.jti)) {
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

  public logoutAdmin(admin: AuthenticatedAdminContext): { ok: true } {
    this.repository.revokeToken(admin.jti, admin.exp);
    this.repository.appendAuditLog(admin.email, 'Admin Sign-Out', 'Session terminated.');
    this.logger.info('Admin signed out', { email: admin.email });
    return { ok: true };
  }

  public getSession(adminEmail: string, auditLimit = 50): AdminSessionDto {
    return {
      admin: { email: adminEmail, role: 'admin' },
      configuredViaEnv: this.configuredViaEnv,
      config: this.repository.getConfig(),
      auditLogs: this.repository.listAuditLogs(auditLimit),
    };
  }

  public updateConfig(
    adminEmail: string,
    input: UpdateAdminConfigInput
  ): { config: AdminConfigDto; auditLogs: AuditLogEntryDto[] } {
    const config = this.repository.updateConfigWithAudit(input, adminEmail);
    const auditLogs = this.repository.listAuditLogs(50);
    return { config, auditLogs };
  }

  public changePassword(
    adminEmail: string,
    input: ChangeAdminPasswordInput
  ): { ok: true; auditLogs: AuditLogEntryDto[] } {
    if (this.configuredViaEnv) {
      throw new BadRequestError('Passcode is controlled by the ADMIN_PASSCODE server secret.');
    }

    const account = this.repository.getAccount();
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
    this.repository.updatePasswordWithAudit({
      actorEmail: adminEmail,
      passwordHash: newHash,
      salt: newSalt,
    });
    this.logger.info('Admin password rotated', { email: adminEmail });

    return {
      ok: true,
      auditLogs: this.repository.listAuditLogs(50),
    };
  }

  public listAuditLogs(limit = 50): { auditLogs: AuditLogEntryDto[] } {
    return {
      auditLogs: this.repository.listAuditLogs(limit),
    };
  }

  public clearAuditLogs(adminEmail: string): { auditLogs: AuditLogEntryDto[] } {
    this.repository.clearAuditLogsWithEntry(adminEmail);
    return {
      auditLogs: this.repository.listAuditLogs(50),
    };
  }

  public recordSecurityEvent(actor: string, action: string, detail: string): void {
    this.repository.appendAuditLog(actor, action, detail);
  }
}
