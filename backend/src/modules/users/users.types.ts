export type SupportRequestStatus = 'open' | 'in_progress' | 'resolved';

export interface UserAccountRecord {
  id: number;
  email: string;
  passwordHash: string | null;
  salt: string | null;
  role: 'user';
  createdAt: string;
  updatedAt: string;
}

export interface UserPublicDto {
  id: number;
  email: string;
  name: string;
  role: 'user';
  hasPassword: boolean;
  createdAt: string;
}

export interface UserSettingsDto {
  name: string;
  email: string;
  accountTier: string;
  headline: string;
  location: string;
  inAppReminders: boolean;
  emailAlerts: boolean;
  defaultLeadTime: string;
  darkMode: boolean;
}

export interface EducationItemDto {
  id: string;
  degree: string;
  institution: string;
  period: string;
  details: string;
}

export interface SkillGroupDto {
  id: string;
  category: string;
  skills: string[];
}

export interface SupportRequestDto {
  id: string;
  userId: number;
  email: string;
  message: string;
  status: SupportRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfileBundleDto {
  user: UserPublicDto;
  settings: UserSettingsDto;
  education: EducationItemDto[];
  skillGroups: SkillGroupDto[];
  hasPassword: boolean;
}

export interface UserSessionTokenPayload {
  sub: string;
  userId: number;
  email: string;
  role: 'user';
  jti: string;
  iat: number;
  exp: number;
}

export type ProfileActor =
  | {
      kind: 'user';
      userId: number;
      email: string;
      role: 'user';
      jti: string;
      exp: number;
    }
  | {
      kind: 'admin';
      email: string;
      role: 'admin';
      jti: string;
      exp: number;
      targetUserId: number;
    }
  | {
      kind: 'workspace';
      userId: number;
      role: 'workspace';
    };

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
  headline?: string;
  location?: string;
}

export interface LoginUserInput {
  email: string;
  password: string;
}

export interface ChangeUserPasswordInput {
  currentPassword?: string;
  newPassword: string;
}

export interface UpdateProfileInput {
  name?: string;
  email?: string;
  headline?: string;
  location?: string;
  inAppReminders?: boolean;
  emailAlerts?: boolean;
  defaultLeadTime?: string;
  darkMode?: boolean;
}

export interface CreateEducationInput {
  degree: string;
  institution: string;
  period: string;
  details: string;
}

export interface UpdateEducationInput {
  degree?: string;
  institution?: string;
  period?: string;
  details?: string;
}

export interface SkillGroupInput {
  id?: string;
  category: string;
  skills: string[];
}

export interface CreateSupportRequestInput {
  email?: string;
  message: string;
}

export interface UserAuthResultDto {
  token: string;
  user: UserPublicDto;
  profile: UserProfileBundleDto;
}
