export interface AdminAccountRecord {
  id: number;
  email: string;
  passwordHash: string;
  salt: string;
  claimedAt: string;
  updatedAt: string;
}

export interface AdminUserDto {
  email: string;
  role: 'admin';
}

export interface AdminConfigDto {
  requireLoginOnLaunch: boolean;
  accountTierOverride: string;
  systemAnnouncement: string;
  updatedAt: string;
}

export interface AuditLogEntryDto {
  id: string;
  actor: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface AdminStatusDto {
  configuredViaEnv: boolean;
  needsSetup: boolean;
  requireLoginOnLaunch: boolean;
  accountTierOverride: string;
  systemAnnouncement: string;
}

export interface AdminAuthResultDto {
  token: string;
  admin: AdminUserDto;
}

export interface AdminSessionDto {
  admin: AdminUserDto;
  configuredViaEnv: boolean;
  config: AdminConfigDto;
  auditLogs: AuditLogEntryDto[];
}

export interface UpdateAdminConfigInput {
  requireLoginOnLaunch?: boolean;
  accountTierOverride?: string;
  systemAnnouncement?: string;
}

export interface SetupAdminInput {
  email: string;
  password: string;
}

export interface LoginAdminInput {
  email: string;
  password: string;
}

export interface ChangeAdminPasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface SessionTokenPayload {
  sub: 'admin';
  email: string;
  role: 'admin';
  jti: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedAdminContext {
  email: string;
  role: 'admin';
  jti: string;
  exp: number;
}

export interface LoginAttemptRecord {
  clientKey: string;
  failureCount: number;
  resetAt: number;
}
