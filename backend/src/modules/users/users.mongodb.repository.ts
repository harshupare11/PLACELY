
import crypto from 'node:crypto';
import mongoose from 'mongoose';

import { ConflictError, NotFoundError } from '../../common/errors.js';

import { UserModel } from '../../database/models/user.model.js';
import type {
  EducationRecord,
  SkillGroupRecord,
  UserRecord,
} from '../../database/models/user.model.js';

import { SupportRequestModel } from '../../database/models/support-request.model.js';
import { UserLoginAttemptModel } from '../../database/models/user-login-attempt.model.js';
import { UserRevokedTokenModel } from '../../database/models/user-revoked-token.model.js';

import type {
  EducationItemDto,
  SkillGroupDto,
  SkillGroupInput,
  SupportRequestDto,
  SupportRequestStatus,
  UpdateEducationInput,
  UpdateProfileInput,
  UserAccountRecord,
  UserProfileBundleDto,
  UserPublicDto,
  UserSettingsDto,
} from './users.types.js';

// --------------------------------------------------
// Atomic numeric user ID counter
// --------------------------------------------------

interface UserIdCounterRecord {
  _id: string;
  seq: number;
}

const userIdCounterSchema = new mongoose.Schema<UserIdCounterRecord>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  {
    collection: 'sequence_counters',
    versionKey: false,
    timestamps: false,
  }
);

const UserIdCounterModel =
  mongoose.models.UserIdCounter ??
  mongoose.model<UserIdCounterRecord>('UserIdCounter', userIdCounterSchema);

// --------------------------------------------------
// Mapping helpers
// --------------------------------------------------

function mapUserAccount(user: UserRecord): UserAccountRecord {
  return {
    id: user._id,
    email: user.email,
    passwordHash: user.passwordHash,
    salt: user.salt,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function mapEducation(item: EducationRecord): EducationItemDto {
  return {
    id: item.id,
    degree: item.degree,
    institution: item.institution,
    period: item.period,
    details: item.details,
  };
}

function mapSkillGroups(groups: SkillGroupRecord[]): SkillGroupDto[] {
  return [...groups]
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)
    )
    .map((group) => ({
      id: group.id,
      category: group.category,
      skills: [...group.skills]
        .sort(
          (a, b) =>
            a.sortOrder - b.sortOrder || a.id - b.id
        )
        .map((skill) => skill.name),
    }));
}

function mapSupportRequest(request: {
  _id: string;
  userId: number;
  email: string;
  message: string;
  status: SupportRequestStatus;
  createdAt: string;
  updatedAt: string;
}): SupportRequestDto {
  return {
    id: request._id,
    userId: request.userId,
    email: request.email,
    message: request.message,
    status: request.status,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

// --------------------------------------------------
// Users MongoDB Repository
// --------------------------------------------------

export class UsersMongoRepository {

  // ------------------------------------------------
  // User ID generation
  // ------------------------------------------------

  private async generateUserId(): Promise<number> {
    const existingCounter = await UserIdCounterModel.findById('users').lean();

    if (!existingCounter) {
      const highestUser = await UserModel.findOne()
        .sort({ _id: -1 })
        .select({ _id: 1 })
        .lean<{ _id: number } | null>();

      try {
        await UserIdCounterModel.updateOne(
          { _id: 'users' },
          {
            $setOnInsert: {
              seq: highestUser?._id ?? 0,
            },
          },
          { upsert: true }
        );
      } catch (error) {
        if (
          !(
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 11000
          )
        ) {
          throw error;
        }
      }
    }

    const counter = await UserIdCounterModel.findOneAndUpdate(
      { _id: 'users' },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' }
    ).lean<UserIdCounterRecord | null>();

    if (!counter) {
      throw new Error('Unable to generate a user ID.');
    }

    return counter.seq;
  }

  // ------------------------------------------------
  // User lookup
  // ------------------------------------------------

  public async getUserById(
    userId: number
  ): Promise<UserAccountRecord | null> {
    const user = await UserModel.findById(userId)
      .lean<UserRecord | null>();

    return user ? mapUserAccount(user) : null;
  }

  public async getUserByEmail(
    email: string
  ): Promise<UserAccountRecord | null> {
    const user = await UserModel.findOne({
      email: email.trim().toLowerCase(),
    }).lean<UserRecord | null>();

    return user ? mapUserAccount(user) : null;
  }

  // ------------------------------------------------
  // Registration
  // ------------------------------------------------

  public async createUserWithProfile(params: {
    email: string;
    name: string;
    passwordHash: string;
    salt: string;
    headline: string;
    location: string;
  }): Promise<UserAccountRecord> {
    const now = new Date().toISOString();
    const email = params.email.trim().toLowerCase();

    const existing = await UserModel.findOne({ email }).lean();

    if (existing) {
      throw new ConflictError(
        'An account with this email already exists.'
      );
    }

    const userId = await this.generateUserId();

    try {
      const [user] = await UserModel.create([
        {
          _id: userId,
          email,
          passwordHash: params.passwordHash,
          salt: params.salt,
          role: 'user',
          profile: {
            name: params.name,
            headline: params.headline,
            location: params.location,
            inAppReminders: true,
            emailAlerts: true,
            defaultLeadTime: '24 hours before interview',
            darkMode: false,
            updatedAt: now,
          },
          education: [],
          skillGroups: [],
          createdAt: now,
          updatedAt: now,
        },
      ]);

      return mapUserAccount(user.toObject() as UserRecord);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictError(
          'An account with this email already exists.'
        );
      }

      throw error;
    }
  }

  // ------------------------------------------------
  // Password management
  // ------------------------------------------------

  public async updateUserPassword(
    userId: number,
    passwordHash: string,
    salt: string
  ): Promise<void> {
    const result = await UserModel.updateOne(
      { _id: userId },
      {
        $set: {
          passwordHash,
          salt,
          updatedAt: new Date().toISOString(),
        },
      }
    );

    if (result.matchedCount === 0) {
      throw new NotFoundError('User not found.');
    }
  }

  // ------------------------------------------------
  // User listing
  // ------------------------------------------------

  public async listUsers(
    _accountTierOverride: string
  ): Promise<Array<{
    id: number;
    email: string;
    name: string;
    role: 'user';
    hasPassword: boolean;
    createdAt: string;
    headline: string;
    location: string;
  }>> {
    const users = await UserModel.find()
      .sort({ _id: 1 })
      .lean<UserRecord[]>();

    return users.map((user) => ({
      id: user._id,
      email: user.email,
      name: user.profile.name,
      role: user.role,
      hasPassword: Boolean(user.passwordHash),
      createdAt: user.createdAt,
      headline: user.profile.headline,
      location: user.profile.location,
    }));
  }

  // ------------------------------------------------
  // Profile retrieval
  // ------------------------------------------------

  public async getProfileBundle(
    userId: number,
    accountTier: string
  ): Promise<UserProfileBundleDto> {
    const user = await UserModel.findById(userId)
      .lean<UserRecord | null>();

    if (!user) {
      throw new NotFoundError('User not found.');
    }

    const publicUser: UserPublicDto = {
      id: user._id,
      email: user.email,
      name: user.profile.name,
      role: user.role,
      hasPassword: Boolean(user.passwordHash),
      createdAt: user.createdAt,
    };

    const settings: UserSettingsDto = {
      name: user.profile.name,
      email: user.email,
      accountTier,
      headline: user.profile.headline,
      location: user.profile.location,
      inAppReminders: user.profile.inAppReminders,
      emailAlerts: user.profile.emailAlerts,
      defaultLeadTime: user.profile.defaultLeadTime,
      darkMode: user.profile.darkMode,
    };

    return {
      user: publicUser,
      settings,
      education: [...user.education]
        .sort(
          (a, b) =>
            b.createdAt.localeCompare(a.createdAt) ||
            b.id.localeCompare(a.id)
        )
        .map(mapEducation),
      skillGroups: mapSkillGroups(user.skillGroups),
      hasPassword: Boolean(user.passwordHash),
    };
  }

  // ------------------------------------------------
  // Profile updates
  // ------------------------------------------------

  public async updateProfile(
    userId: number,
    input: UpdateProfileInput,
    accountTier: string
  ): Promise<
    Pick<UserProfileBundleDto, 'user' | 'settings' | 'hasPassword'>
  > {
    const user = await UserModel.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found.');
    }

    if (input.email !== undefined) {
      const email = input.email.trim().toLowerCase();

      const existing = await UserModel.findOne({
        email,
        _id: { $ne: userId },
      }).lean();

      if (existing) {
        throw new ConflictError(
          'An account with this email already exists.'
        );
      }

      user.email = email;
    }

    if (input.name !== undefined) user.profile.name = input.name;
    if (input.headline !== undefined) user.profile.headline = input.headline;
    if (input.location !== undefined) user.profile.location = input.location;
    if (input.inAppReminders !== undefined) {
      user.profile.inAppReminders = input.inAppReminders;
    }
    if (input.emailAlerts !== undefined) {
      user.profile.emailAlerts = input.emailAlerts;
    }
    if (input.defaultLeadTime !== undefined) {
      user.profile.defaultLeadTime = input.defaultLeadTime;
    }
    if (input.darkMode !== undefined) {
      user.profile.darkMode = input.darkMode;
    }

    const now = new Date().toISOString();

    user.profile.updatedAt = now;
    user.updatedAt = now;

    await user.save();

    const bundle = await this.getProfileBundle(
      userId,
      accountTier
    );

    return {
      user: bundle.user,
      settings: bundle.settings,
      hasPassword: bundle.hasPassword,
    };
  }

  // ------------------------------------------------
  // Education management
  // ------------------------------------------------

  public async listEducation(
    userId: number
  ): Promise<EducationItemDto[]> {
    const user = await UserModel.findById(userId)
      .lean<UserRecord | null>();

    if (!user) {
      throw new NotFoundError('User not found.');
    }

    return [...user.education]
      .sort(
        (a, b) =>
          b.createdAt.localeCompare(a.createdAt) ||
          b.id.localeCompare(a.id)
      )
      .map(mapEducation);
  }

  public async createEducation(
    userId: number,
    input: {
      degree: string;
      institution: string;
      period: string;
      details: string;
    }
  ): Promise<EducationItemDto> {
    const now = new Date().toISOString();

    const item: EducationRecord = {
      id: `edu-${crypto.randomUUID()}`,
      ...input,
      createdAt: now,
      updatedAt: now,
    };

    const result = await UserModel.updateOne(
      { _id: userId },
      {
        $push: { education: item },
        $set: { updatedAt: now },
      }
    );

    if (result.matchedCount === 0) {
      throw new NotFoundError('User not found.');
    }

    return mapEducation(item);
  }

  public async updateEducation(
    userId: number,
    educationId: string,
    input: UpdateEducationInput
  ): Promise<EducationItemDto> {
    const user = await UserModel.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found.');
    }

    const item = user.education.find(
      (education) => education.id === educationId
    );

    if (!item) {
      throw new NotFoundError('Education record not found.');
    }

    if (input.degree !== undefined) item.degree = input.degree;
    if (input.institution !== undefined) {
      item.institution = input.institution;
    }
    if (input.period !== undefined) item.period = input.period;
    if (input.details !== undefined) item.details = input.details;

    const now = new Date().toISOString();

    item.updatedAt = now;
    user.updatedAt = now;

    await user.save();

    return mapEducation(item);
  }

  public async deleteEducation(
    userId: number,
    educationId: string
  ): Promise<void> {
    const result = await UserModel.updateOne(
      {
        _id: userId,
        'education.id': educationId,
      },
      {
        $pull: { education: { id: educationId } },
        $set: { updatedAt: new Date().toISOString() },
      }
    );

    if (result.matchedCount === 0) {
      throw new NotFoundError('Education record not found.');
    }
  }

  // ------------------------------------------------
  // Skill management
  // ------------------------------------------------

  public async listSkillGroups(
    userId: number
  ): Promise<SkillGroupDto[]> {
    const user = await UserModel.findById(userId)
      .lean<UserRecord | null>();

    if (!user) {
      throw new NotFoundError('User not found.');
    }

    return mapSkillGroups(user.skillGroups);
  }

  public async replaceSkillGroups(
    userId: number,
    groups: SkillGroupInput[]
  ): Promise<SkillGroupDto[]> {
    const user = await UserModel.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found.');
    }

    const now = new Date().toISOString();

    const nextGroups: SkillGroupRecord[] = groups.map(
      (group, groupIndex) => {
        const groupId =
          group.id || `sg-${crypto.randomUUID()}`;

        return {
          id: groupId,
          category: group.category,
          sortOrder: groupIndex,
          createdAt:
            user.skillGroups.find(
              (existing) => existing.id === groupId
            )?.createdAt ?? now,
          updatedAt: now,
          skills: group.skills.map((name, skillIndex) => ({
            id: skillIndex + 1,
            name,
            sortOrder: skillIndex,
          })),
        };
      }
    );

    user.skillGroups = nextGroups;
    user.updatedAt = now;

    await user.save();

    return mapSkillGroups(nextGroups);
  }

  // ------------------------------------------------
  // Support requests
  // ------------------------------------------------

  public async createSupportRequest(params: {
    userId: number;
    email: string;
    message: string;
  }): Promise<SupportRequestDto> {
    const now = new Date().toISOString();

    const request = await SupportRequestModel.create({
      _id: `sup-${crypto.randomUUID()}`,
      userId: params.userId,
      email: params.email,
      message: params.message,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    });

    return mapSupportRequest(request.toObject());
  }

  public async listSupportRequests(
    options: {
      userId?: number;
      limit?: number;
    } = {}
  ): Promise<SupportRequestDto[]> {
    const query =
      options.userId !== undefined
        ? { userId: options.userId }
        : {};

    const requests = await SupportRequestModel.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(options.limit ?? 50)
      .lean();

    return requests.map(mapSupportRequest);
  }

  public async updateSupportRequestStatus(
    requestId: string,
    status: SupportRequestStatus
  ): Promise<SupportRequestDto> {
    const request = await SupportRequestModel.findByIdAndUpdate(
      requestId,
      {
        $set: {
          status,
          updatedAt: new Date().toISOString(),
        },
      },
      {
        returnDocument: 'after',
        runValidators: true,
      }
    ).lean();

    if (!request) {
      throw new NotFoundError('Support request not found.');
    }

    return mapSupportRequest(request);
  }

  // ------------------------------------------------
  // Token revocation
  // ------------------------------------------------

  public async isTokenRevoked(
    jti: string,
    nowMs = Date.now()
  ): Promise<boolean> {
    await UserRevokedTokenModel.deleteMany({
      expiresAt: { $lte: nowMs },
    });

    const revoked = await UserRevokedTokenModel.exists({
      _id: jti,
    });

    return revoked !== null;
  }

  public async revokeToken(
    jti: string,
    expiresAt: number,
    nowMs = Date.now()
  ): Promise<void> {
    await UserRevokedTokenModel.deleteMany({
      expiresAt: { $lte: nowMs },
    });

    await UserRevokedTokenModel.replaceOne(
      { _id: jti },
      {
        _id: jti,
        expiresAt,
      },
      { upsert: true }
    );
  }

  // ------------------------------------------------
  // Login attempt tracking
  // ------------------------------------------------

  public async getLoginAttempt(
    clientKey: string,
    nowMs = Date.now()
  ): Promise<{
    clientKey: string;
    failureCount: number;
    resetAt: number;
  } | null> {
    await UserLoginAttemptModel.deleteMany({
      resetAt: { $lte: nowMs },
    });

    const attempt = await UserLoginAttemptModel.findById(
      clientKey
    ).lean();

    if (!attempt) {
      return null;
    }

    return {
      clientKey: attempt._id,
      failureCount: attempt.failureCount,
      resetAt: attempt.resetAt,
    };
  }

  public async recordLoginFailure(
    clientKey: string,
    lockWindowMs: number,
    nowMs = Date.now()
  ): Promise<void> {
    await UserLoginAttemptModel.deleteMany({
      resetAt: { $lte: nowMs },
    });

    await UserLoginAttemptModel.findOneAndUpdate(
      { _id: clientKey },
      [
        {
          $set: {
            failureCount: {
              $add: [
                { $ifNull: ['$failureCount', 0] },
                1,
              ],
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
    );
  }

  public async clearLoginFailures(
    clientKey: string
  ): Promise<void> {
    await UserLoginAttemptModel.deleteOne({
      _id: clientKey,
    });
  }

  // ------------------------------------------------
  // Workspace profile reset
  // ------------------------------------------------

  public async resetWorkspaceProfile(
    userId: number,
    accountTier: string
  ): Promise<UserProfileBundleDto> {
    const user = await UserModel.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found.');
    }

    const now = new Date().toISOString();

    user.education = [];
    user.skillGroups = [];

    if (userId === 1) {
      user.email = 'alex.m@example.com';

      user.profile.name = 'Alex Morgan';
      user.profile.headline =
        'Senior Frontend & Product Engineer';
      user.profile.location = 'San Francisco, CA';
      user.profile.inAppReminders = true;
      user.profile.emailAlerts = true;
      user.profile.defaultLeadTime =
        '24 hours before interview';
      user.profile.darkMode = false;
      user.profile.updatedAt = now;

      user.education = [
        {
          id: 'edu-1',
          degree: 'B.S. in Computer Science',
          institution: 'Stanford University',
          period: '2018 - 2022',
          details:
            'GPA: 3.84 / 4.0 • Focus on Distributed Systems & Human-Computer Interaction',
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: 'edu-2',
          degree: 'Full-Stack Web Development Bootcamp',
          institution: 'App Academy',
          period: '2022',
          details:
            'Immersive 1000-hour software engineering program.',
          createdAt: '2026-12-01T09:00:00.000Z',
          updatedAt: '2026-12-01T09:00:00.000Z',
        },
      ];

      user.skillGroups = [
        {
          id: 'sg-1',
          category: 'Frontend Engineering',
          sortOrder: 0,
          createdAt: now,
          updatedAt: now,
          skills: [
            'React / Next.js',
            'TypeScript',
            'Tailwind CSS',
            'HTML5 / CSS3',
          ].map((name, index) => ({
            id: index + 1,
            name,
            sortOrder: index,
          })),
        },
        {
          id: 'sg-2',
          category: 'Backend & Cloud',
          sortOrder: 1,
          createdAt: now,
          updatedAt: now,
          skills: [
            'Node.js',
            'Python / FastAPI',
            'PostgreSQL',
            'AWS Lambda',
          ].map((name, index) => ({
            id: index + 1,
            name,
            sortOrder: index,
          })),
        },
        {
          id: 'sg-3',
          category: 'Tools & Methodologies',
          sortOrder: 2,
          createdAt: now,
          updatedAt: now,
          skills: [
            'Git / GitHub Actions',
            'Docker',
            'Agile / Scrum',
          ].map((name, index) => ({
            id: index + 1,
            name,
            sortOrder: index,
          })),
        },
      ];
    } else {
      user.profile.headline = '';
      user.profile.location = '';
      user.profile.inAppReminders = true;
      user.profile.emailAlerts = true;
      user.profile.defaultLeadTime =
        '24 hours before interview';
      user.profile.darkMode = false;
      user.profile.updatedAt = now;
    }

    user.updatedAt = now;

    await user.save();

    return this.getProfileBundle(userId, accountTier);
  }
}
