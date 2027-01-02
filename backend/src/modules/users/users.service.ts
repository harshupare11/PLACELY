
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

import type { UsersMongoRepository } from './users.mongodb.repository.js';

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
    private readonly repository: UsersMongoRepository,
    private readonly runtimeConfig: UserRuntimeConfig,
    private readonly adminService: AdminService,
    private readonly logger: Logger
  ) {}

  private async getEffectiveAccountTier(): Promise<string> {
    const status = await this.adminService.getStatus();
    return status.accountTierOverride || 'Pro Account';
  }

  public async isLoginRequiredOnLaunch(): Promise<boolean> {
    const status = await this.adminService.getStatus();
    return status.requireLoginOnLaunch;
  }

  private resolveTargetUserId(
    actor: ProfileActor,
    requestedUserId?: number
  ): number {
    if (actor.kind === 'admin') {
      return requestedUserId ?? actor.targetUserId;
    }

    if (
      requestedUserId !== undefined &&
      requestedUserId !== actor.userId
    ) {
      throw new ForbiddenError(
        'You do not have permission to access another user profile.'
      );
    }

    return actor.userId;
  }

  // --------------------------------------------------
  // Authentication
  // --------------------------------------------------

  public async authenticateBearerToken(
    token: string,
    requestedUserId?: number
  ): Promise<ProfileActor> {
    const userPayload = verifyUserSessionToken(
      token,
      this.runtimeConfig.sessionSecret
    );

    if (userPayload) {
      const revoked = await this.repository.isTokenRevoked(
        userPayload.jti
      );

      if (revoked) {
        throw new UnauthorizedError(
          'User session is invalid or has expired.',
          { reason: 'INVALID_SESSION' }
        );
      }

      if (
        requestedUserId !== undefined &&
        requestedUserId !== userPayload.userId
      ) {
        throw new ForbiddenError(
          'You do not have permission to access another user profile.'
        );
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

    // Fallback to Module 1 admin bearer authentication.
    const admin = await this.adminService.authenticateToken(token);

    return {
      kind: 'admin',
      email: admin.email,
      role: 'admin',
      jti: admin.jti,
      exp: admin.exp,
      targetUserId: requestedUserId ?? 1,
    };
  }

  // --------------------------------------------------
  // Registration
  // --------------------------------------------------

  public async registerUser(
    input: RegisterUserInput
  ): Promise<UserAuthResultDto> {
    const salt = generateSalt();
    const passwordHash = hashPassword(input.password, salt);

    const account = await this.repository.createUserWithProfile({
      email: input.email,
      name: input.name,
      passwordHash,
      salt,
      headline: input.headline ?? '',
      location: input.location ?? '',
    });

    const profile = await this.repository.getProfileBundle(
      account.id,
      await this.getEffectiveAccountTier()
    );

    const token = signUserSessionToken({
      userId: account.id,
      email: account.email,
      secret: this.runtimeConfig.sessionSecret,
      ttlMs: this.runtimeConfig.sessionTtlMs,
    });

    await this.adminService.recordSecurityEvent(
      account.email,
      'User Account Registered',
      `Created profile for ${profile.user.name}.`
    );

    this.logger.info('User registered', {
      userId: account.id,
      email: account.email,
    });

    return {
      token,
      user: profile.user,
      profile,
    };
  }

  // --------------------------------------------------
  // Login
  // --------------------------------------------------

  public async loginUser(
    input: LoginUserInput,
    clientIp: string
  ): Promise<UserAuthResultDto> {
    const clientKey =
      `${clientIp.trim() || 'unknown'}:${input.email}`;

    const existingAttempts =
      await this.repository.getLoginAttempt(clientKey);

    if (
      existingAttempts &&
      existingAttempts.failureCount >=
        this.runtimeConfig.maxLoginAttempts
    ) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(
          (existingAttempts.resetAt - Date.now()) / 1000
        )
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

    const account = await this.repository.getUserByEmail(
      input.email
    );

    if (
      !account ||
      !account.passwordHash ||
      !account.salt
    ) {
      await this.repository.recordLoginFailure(
        clientKey,
        this.runtimeConfig.lockWindowMs
      );

      throw new UnauthorizedError(
        'Invalid email or password.'
      );
    }

    const candidateHash = hashPassword(
      input.password,
      account.salt
    );

    if (
      !constantTimeCompareHex(
        candidateHash,
        account.passwordHash
      )
    ) {
      await this.repository.recordLoginFailure(
        clientKey,
        this.runtimeConfig.lockWindowMs
      );

      throw new UnauthorizedError(
        'Invalid email or password.'
      );
    }

    await this.repository.clearLoginFailures(clientKey);

    const profile = await this.repository.getProfileBundle(
      account.id,
      await this.getEffectiveAccountTier()
    );

    const token = signUserSessionToken({
      userId: account.id,
      email: account.email,
      secret: this.runtimeConfig.sessionSecret,
      ttlMs: this.runtimeConfig.sessionTtlMs,
    });

    this.logger.info('User logged in', {
      userId: account.id,
      email: account.email,
    });

    return {
      token,
      user: profile.user,
      profile,
    };
  }

  // --------------------------------------------------
  // Logout
  // --------------------------------------------------

  public async logoutUser(
    actor: ProfileActor
  ): Promise<{ ok: true }> {
    if (actor.kind !== 'user') {
      throw new ForbiddenError(
        'User session token required to log out user.'
      );
    }

    await this.repository.revokeToken(
      actor.jti,
      actor.exp
    );

    this.logger.info('User logged out', {
      userId: actor.userId,
      email: actor.email,
    });

    return { ok: true };
  }

  // --------------------------------------------------
  // Authenticated user profile
  // --------------------------------------------------

  public async getAuthenticatedUserProfile(
    actor: ProfileActor
  ): Promise<
    UserProfileBundleDto & {
      supportRequests: SupportRequestDto[];
    }
  > {
    if (actor.kind !== 'user') {
      throw new ForbiddenError(
        'User session token required.'
      );
    }

    const profile = await this.repository.getProfileBundle(
      actor.userId,
      await this.getEffectiveAccountTier()
    );

    const supportRequests =
      await this.repository.listSupportRequests({
        userId: actor.userId,
      });

    return {
      ...profile,
      supportRequests,
    };
  }

  // --------------------------------------------------
  // Password management
  // --------------------------------------------------

  public async changePassword(
    actor: ProfileActor,
    input: ChangeUserPasswordInput,
    requestedUserId?: number
  ): Promise<{
    ok: true;
    hasPassword: boolean;
    token?: string;
  }> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    const account = await this.repository.getUserById(
      userId
    );

    if (!account) {
      throw new BadRequestError(
        'User account not found.'
      );
    }

    if (
      account.passwordHash &&
      account.salt &&
      actor.kind !== 'admin'
    ) {
      if (!input.currentPassword) {
        throw new BadRequestError(
          'Current password is required.'
        );
      }

      const candidateHash = hashPassword(
        input.currentPassword,
        account.salt
      );

      if (
        !constantTimeCompareHex(
          candidateHash,
          account.passwordHash
        )
      ) {
        throw new UnauthorizedError(
          'Current password is incorrect.',
          { reason: 'INVALID_CURRENT_PASSWORD' }
        );
      }
    }

    const newSalt = generateSalt();
    const newHash = hashPassword(
      input.newPassword,
      newSalt
    );

    await this.repository.updateUserPassword(
      userId,
      newHash,
      newSalt
    );

    const actorLabel =
      actor.kind === 'admin'
        ? actor.email
        : account.email;

    await this.adminService.recordSecurityEvent(
      actorLabel,
      account.passwordHash
        ? 'User Password Rotated'
        : 'User Password Set',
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

  // --------------------------------------------------
  // Admin user listing
  // --------------------------------------------------

  public async listUsersForAdmin(
    actor: ProfileActor
  ): Promise<{
    users: Array<
      UserPublicDto & {
        headline: string;
        location: string;
      }
    >;
  }> {
    if (actor.kind !== 'admin') {
      throw new ForbiddenError(
        'Administrator privileges are required to list user accounts.'
      );
    }

    return {
      users: await this.repository.listUsers(
        await this.getEffectiveAccountTier()
      ),
    };
  }

  // --------------------------------------------------
  // Profile
  // --------------------------------------------------

  public async getProfile(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<UserProfileBundleDto> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    return this.repository.getProfileBundle(
      userId,
      await this.getEffectiveAccountTier()
    );
  }

  public async updateProfile(
    actor: ProfileActor,
    input: UpdateProfileInput,
    requestedUserId?: number
  ): Promise<{
    user: UserPublicDto;
    settings: UserSettingsDto;
    hasPassword: boolean;
  }> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    return this.repository.updateProfile(
      userId,
      input,
      await this.getEffectiveAccountTier()
    );
  }

  // --------------------------------------------------
  // Education
  // --------------------------------------------------

  public async addEducation(
    actor: ProfileActor,
    input: CreateEducationInput,
    requestedUserId?: number
  ): Promise<{
    item: EducationItemDto;
    education: EducationItemDto[];
  }> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    const item = await this.repository.createEducation(
      userId,
      input
    );

    const education = await this.repository.listEducation(
      userId
    );

    return {
      item,
      education,
    };
  }

  public async updateEducation(
    actor: ProfileActor,
    educationId: string,
    input: UpdateEducationInput,
    requestedUserId?: number
  ): Promise<{
    item: EducationItemDto;
    education: EducationItemDto[];
  }> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    const item = await this.repository.updateEducation(
      userId,
      educationId,
      input
    );

    const education = await this.repository.listEducation(
      userId
    );

    return {
      item,
      education,
    };
  }

  public async deleteEducation(
    actor: ProfileActor,
    educationId: string,
    requestedUserId?: number
  ): Promise<{
    education: EducationItemDto[];
  }> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    await this.repository.deleteEducation(
      userId,
      educationId
    );

    return {
      education: await this.repository.listEducation(
        userId
      ),
    };
  }

  // --------------------------------------------------
  // Skills
  // --------------------------------------------------

  public async replaceSkillGroups(
    actor: ProfileActor,
    groups: SkillGroupInput[],
    requestedUserId?: number
  ): Promise<{
    skillGroups: SkillGroupDto[];
  }> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    const skillGroups =
      await this.repository.replaceSkillGroups(
        userId,
        groups
      );

    return { skillGroups };
  }

  // --------------------------------------------------
  // Support requests
  // --------------------------------------------------

  public async createSupportRequest(
    actor: ProfileActor,
    input: CreateSupportRequestInput,
    requestedUserId?: number
  ): Promise<{
    supportRequest: SupportRequestDto;
  }> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    const profile = await this.repository.getProfileBundle(
      userId,
      await this.getEffectiveAccountTier()
    );

    const contactEmail =
      input.email ?? profile.user.email;

    const supportRequest =
      await this.repository.createSupportRequest({
        userId,
        email: contactEmail,
        message: input.message,
      });

    await this.adminService.recordSecurityEvent(
      contactEmail,
      'Support Request Submitted',
      `Ticket ${supportRequest.id} created.`
    );

    return { supportRequest };
  }

  public async listSupportRequests(
    actor: ProfileActor,
    options: {
      scope?: string;
      requestedUserId?: number;
    }
  ): Promise<{
    supportRequests: SupportRequestDto[];
  }> {
    if (options.scope === 'all') {
      if (actor.kind !== 'admin') {
        throw new ForbiddenError(
          'Administrator privileges are required to view all support requests.'
        );
      }

      return {
        supportRequests:
          await this.repository.listSupportRequests({
            limit: 100,
          }),
      };
    }

    const userId = this.resolveTargetUserId(
      actor,
      options.requestedUserId
    );

    return {
      supportRequests:
        await this.repository.listSupportRequests({
          userId,
          limit: 50,
        }),
    };
  }

  public async updateSupportRequestStatus(
    actor: ProfileActor,
    requestId: string,
    status: SupportRequestStatus
  ): Promise<{
    supportRequest: SupportRequestDto;
  }> {
    if (actor.kind !== 'admin') {
      throw new ForbiddenError(
        'Administrator privileges are required to update support request status.'
      );
    }

    const supportRequest =
      await this.repository.updateSupportRequestStatus(
        requestId,
        status
      );

    await this.adminService.recordSecurityEvent(
      actor.email,
      'Support Request Updated',
      `Ticket ${requestId} marked as ${status}.`
    );

    return { supportRequest };
  }

  // --------------------------------------------------
  // Profile reset
  // --------------------------------------------------

  public async resetProfile(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<UserProfileBundleDto> {
    const userId = this.resolveTargetUserId(
      actor,
      requestedUserId
    );

    const bundle =
      await this.repository.resetWorkspaceProfile(
        userId,
        await this.getEffectiveAccountTier()
      );

    const actorLabel =
      actor.kind === 'admin'
        ? actor.email
        : bundle.user.email;

    await this.adminService.recordSecurityEvent(
      actorLabel,
      'Profile Reset',
      `Reset profile, education, and skills for user #${userId}.`
    );

    return bundle;
  }
}
