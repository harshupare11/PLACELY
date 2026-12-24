import {
  BadRequestError,
  ForbiddenError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { UserRuntimeConfig } from '../../config/env.js';
import type { AdminService } from '../admin/admin.service.js';
import {
  constantTimeCompareHex,
  generateSalt,
  hashPassword,
  signUserSessionToken,
  verifyUserSessionToken,
} from './users.crypto.js';
import type { UsersRepository } from './users.repository.js';
import type {
  ChangeUserPasswordInput,
  CreateEducationInput,
  CreateSupportRequestInput,
  EducationItemDto,
  LoginUserInput,
  ProfileActor,
  RegisterUserInput,
  SkillGroupDto,
  SkillGroupInput,
  SupportRequestDto,
  SupportRequestStatus,
  UpdateEducationInput,
  UpdateProfileInput,
  UserAuthResultDto,
  UserProfileBundleDto,
  UserPublicDto,
  UserSettingsDto,
} from './users.types.js';

export class UsersService {
  constructor(
    private readonly repository: UsersRepository,
    private readonly runtimeConfig: UserRuntimeConfig,
    private readonly adminService: AdminService,
    private readonly logger: Logger
  ) {}

  private getEffectiveAccountTier(): string {
    return this.adminService.getStatus().accountTierOverride || 'Pro Account';
  }

  public isLoginRequiredOnLaunch(): boolean {
    return this.adminService.getStatus().requireLoginOnLaunch;
  }

  private resolveTargetUserId(actor: ProfileActor, requestedUserId?: number): number {
    if (actor.kind === 'admin') {
      return requestedUserId ?? actor.targetUserId;
    }
    if (requestedUserId !== undefined && requestedUserId !== actor.userId) {
      throw new ForbiddenError('You do not have permission to access another user profile.');
    }
    return actor.userId;
  }

  public authenticateBearerToken(token: string, requestedUserId?: number): ProfileActor {
    const userPayload = verifyUserSessionToken(token, this.runtimeConfig.sessionSecret);
    if (userPayload) {
      if (this.repository.isTokenRevoked(userPayload.jti)) {
        throw new UnauthorizedError('User session is invalid or has expired.', {
          reason: 'INVALID_SESSION',
        });
      }
      if (requestedUserId !== undefined && requestedUserId !== userPayload.userId) {
        throw new ForbiddenError('You do not have permission to access another user profile.');
      }
      return {
        kind: 'user',
        userId: userPayload.userId,
        email: userPayload.email,
        role: 'user',
        jti: userPayload.jti,
        exp: userPayload.exp,
      };
    }

    // Fallback to Module 1 admin bearer authentication
    const admin = this.adminService.authenticateToken(token);
    return {
      kind: 'admin',
      email: admin.email,
      role: 'admin',
      jti: admin.jti,
      exp: admin.exp,
      targetUserId: requestedUserId ?? 1,
    };
  }

  public registerUser(input: RegisterUserInput): UserAuthResultDto {
    const salt = generateSalt();
    const passwordHash = hashPassword(input.password, salt);

    const account = this.repository.createUserWithProfile({
      email: input.email,
      name: input.name,
      passwordHash,
      salt,
      headline: input.headline ?? '',
      location: input.location ?? '',
    });

    const profile = this.repository.getProfileBundle(
      account.id,
      this.getEffectiveAccountTier()
    );

    const token = signUserSessionToken({
      userId: account.id,
      email: account.email,
      secret: this.runtimeConfig.sessionSecret,
      ttlMs: this.runtimeConfig.sessionTtlMs,
    });

    this.adminService.recordSecurityEvent(
      account.email,
      'User Account Registered',
      `Created profile for ${profile.user.name}.`
    );
    this.logger.info('User registered', { userId: account.id, email: account.email });

    return {
      token,
      user: profile.user,
      profile,
    };
  }

  public loginUser(input: LoginUserInput, clientIp: string): UserAuthResultDto {
    const clientKey = `${clientIp.trim() || 'unknown'}:${input.email}`;
    const existingAttempts = this.repository.getLoginAttempt(clientKey);

    if (
      existingAttempts &&
      existingAttempts.failureCount >= this.runtimeConfig.maxLoginAttempts
    ) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existingAttempts.resetAt - Date.now()) / 1000)
      );
      this.logger.warn('User login rate limit exceeded', {
        email: input.email,
        retryAfterSeconds,
      });
      throw new TooManyRequestsError(
        'Too many failed login attempts. Please try again later.',
        { retryAfterSeconds }
      );
    }

    const account = this.repository.getUserByEmail(input.email);
    if (!account || !account.passwordHash || !account.salt) {
      this.repository.recordLoginFailure(clientKey, this.runtimeConfig.lockWindowMs);
      throw new UnauthorizedError('Invalid email or password.');
    }

    const candidateHash = hashPassword(input.password, account.salt);
    if (!constantTimeCompareHex(candidateHash, account.passwordHash)) {
      this.repository.recordLoginFailure(clientKey, this.runtimeConfig.lockWindowMs);
      throw new UnauthorizedError('Invalid email or password.');
    }

    this.repository.clearLoginFailures(clientKey);
    const profile = this.repository.getProfileBundle(
      account.id,
      this.getEffectiveAccountTier()
    );

    const token = signUserSessionToken({
      userId: account.id,
      email: account.email,
      secret: this.runtimeConfig.sessionSecret,
      ttlMs: this.runtimeConfig.sessionTtlMs,
    });

    this.logger.info('User logged in', { userId: account.id, email: account.email });

    return {
      token,
      user: profile.user,
      profile,
    };
  }

  public logoutUser(actor: ProfileActor): { ok: true } {
    if (actor.kind !== 'user') {
      throw new ForbiddenError('User session token required to log out user.');
    }
    this.repository.revokeToken(actor.jti, actor.exp);
    this.logger.info('User logged out', { userId: actor.userId, email: actor.email });
    return { ok: true };
  }

  public getAuthenticatedUserProfile(actor: ProfileActor): UserProfileBundleDto & {
    supportRequests: SupportRequestDto[];
  } {
    if (actor.kind !== 'user') {
      throw new ForbiddenError('User session token required.');
    }
    const profile = this.repository.getProfileBundle(
      actor.userId,
      this.getEffectiveAccountTier()
    );
    const supportRequests = this.repository.listSupportRequests({ userId: actor.userId });
    return { ...profile, supportRequests };
  }

  public changePassword(
    actor: ProfileActor,
    input: ChangeUserPasswordInput,
    requestedUserId?: number
  ): { ok: true; hasPassword: boolean; token?: string } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const account = this.repository.getUserById(userId);
    if (!account) {
      throw new BadRequestError('User account not found.');
    }

    // If account already has a password and caller is not an admin override, verify currentPassword
    if (account.passwordHash && account.salt && actor.kind !== 'admin') {
      if (!input.currentPassword) {
        throw new BadRequestError('Current password is required.');
      }
      const candidateHash = hashPassword(input.currentPassword, account.salt);
      if (!constantTimeCompareHex(candidateHash, account.passwordHash)) {
        throw new UnauthorizedError('Current password is incorrect.', {
          reason: 'INVALID_CURRENT_PASSWORD',
        });
      }
    }

    const newSalt = generateSalt();
    const newHash = hashPassword(input.newPassword, newSalt);
    this.repository.updateUserPassword(userId, newHash, newSalt);

    const actorLabel = actor.kind === 'admin' ? actor.email : account.email;
    this.adminService.recordSecurityEvent(
      actorLabel,
      account.passwordHash ? 'User Password Rotated' : 'User Password Set',
      `Updated credentials for ${account.email}.`
    );

    const token =
      actor.kind === 'workspace'
        ? signUserSessionToken({
            userId: account.id,
            email: account.email,
            secret: this.runtimeConfig.sessionSecret,
            ttlMs: this.runtimeConfig.sessionTtlMs,
          })
        : undefined;

    return {
      ok: true,
      hasPassword: true,
      ...(token ? { token } : {}),
    };
  }

  public listUsersForAdmin(
    actor: ProfileActor
  ): { users: Array<UserPublicDto & { headline: string; location: string }> } {
    if (actor.kind !== 'admin') {
      throw new ForbiddenError('Administrator privileges are required to list user accounts.');
    }
    return {
      users: this.repository.listUsers(this.getEffectiveAccountTier()),
    };
  }

  public getProfile(actor: ProfileActor, requestedUserId?: number): UserProfileBundleDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.getProfileBundle(userId, this.getEffectiveAccountTier());
  }

  public updateProfile(
    actor: ProfileActor,
    input: UpdateProfileInput,
    requestedUserId?: number
  ): { user: UserPublicDto; settings: UserSettingsDto; hasPassword: boolean } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.updateProfile(userId, input, this.getEffectiveAccountTier());
  }

  public addEducation(
    actor: ProfileActor,
    input: CreateEducationInput,
    requestedUserId?: number
  ): { item: EducationItemDto; education: EducationItemDto[] } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const item = this.repository.createEducation(userId, input);
    const education = this.repository.listEducation(userId);
    return { item, education };
  }

  public updateEducation(
    actor: ProfileActor,
    educationId: string,
    input: UpdateEducationInput,
    requestedUserId?: number
  ): { item: EducationItemDto; education: EducationItemDto[] } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const item = this.repository.updateEducation(userId, educationId, input);
    const education = this.repository.listEducation(userId);
    return { item, education };
  }

  public deleteEducation(
    actor: ProfileActor,
    educationId: string,
    requestedUserId?: number
  ): { education: EducationItemDto[] } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    this.repository.deleteEducation(userId, educationId);
    return { education: this.repository.listEducation(userId) };
  }

  public replaceSkillGroups(
    actor: ProfileActor,
    groups: SkillGroupInput[],
    requestedUserId?: number
  ): { skillGroups: SkillGroupDto[] } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const skillGroups = this.repository.replaceSkillGroups(userId, groups);
    return { skillGroups };
  }

  public createSupportRequest(
    actor: ProfileActor,
    input: CreateSupportRequestInput,
    requestedUserId?: number
  ): { supportRequest: SupportRequestDto } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const profile = this.repository.getProfileBundle(userId, this.getEffectiveAccountTier());
    const contactEmail = input.email ?? profile.user.email;

    const supportRequest = this.repository.createSupportRequest({
      userId,
      email: contactEmail,
      message: input.message,
    });

    this.adminService.recordSecurityEvent(
      contactEmail,
      'Support Request Submitted',
      `Ticket ${supportRequest.id} created.`
    );

    return { supportRequest };
  }

  public listSupportRequests(
    actor: ProfileActor,
    options: { scope?: string; requestedUserId?: number }
  ): { supportRequests: SupportRequestDto[] } {
    if (options.scope === 'all') {
      if (actor.kind !== 'admin') {
        throw new ForbiddenError('Administrator privileges are required to view all support requests.');
      }
      return {
        supportRequests: this.repository.listSupportRequests({ limit: 100 }),
      };
    }

    const userId = this.resolveTargetUserId(actor, options.requestedUserId);
    return {
      supportRequests: this.repository.listSupportRequests({ userId, limit: 50 }),
    };
  }

  public updateSupportRequestStatus(
    actor: ProfileActor,
    requestId: string,
    status: SupportRequestStatus
  ): { supportRequest: SupportRequestDto } {
    if (actor.kind !== 'admin') {
      throw new ForbiddenError('Administrator privileges are required to update support request status.');
    }
    const supportRequest = this.repository.updateSupportRequestStatus(requestId, status);
    this.adminService.recordSecurityEvent(
      actor.email,
      'Support Request Updated',
      `Ticket ${requestId} marked as ${status}.`
    );
    return { supportRequest };
  }

  public resetProfile(actor: ProfileActor, requestedUserId?: number): UserProfileBundleDto {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const bundle = this.repository.resetWorkspaceProfile(userId, this.getEffectiveAccountTier());

    const actorLabel = actor.kind === 'admin' ? actor.email : bundle.user.email;
    this.adminService.recordSecurityEvent(
      actorLabel,
      'Profile Reset',
      `Reset profile, education, and skills for user #${userId}.`
    );

    return bundle;
  }
}
