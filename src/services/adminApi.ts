import type { AdminConfigState, AdminUser, AuditLogEntry } from '../types/career';
import { apiRequest } from './apiClient';

export interface AdminStatusResponse {
  configuredViaEnv: boolean;
  needsSetup: boolean;
  requireLoginOnLaunch: boolean;
  accountTierOverride: string;
  systemAnnouncement: string;
}

export interface AdminAuthResponse {
  token: string;
  admin: AdminUser;
}

export interface AdminSessionResponse {
  admin: AdminUser;
  configuredViaEnv: boolean;
  config: AdminConfigState;
  auditLogs: AuditLogEntry[];
}

export interface AdminConfigUpdateResponse {
  config: AdminConfigState;
  auditLogs: AuditLogEntry[];
}

export interface AdminAuditLogsResponse {
  auditLogs: AuditLogEntry[];
}

export interface AdminChangePasswordResponse {
  ok: true;
  auditLogs: AuditLogEntry[];
}

export const adminApi = {
  getStatus: () => apiRequest<AdminStatusResponse>('/admin/status'),

  setup: (email: string, password: string) =>
    apiRequest<AdminAuthResponse>('/admin/setup', {
      method: 'POST',
      body: { email, password },
    }),

  login: (email: string, password: string) =>
    apiRequest<AdminAuthResponse>('/admin/login', {
      method: 'POST',
      body: { email, password },
    }),

  logout: (token: string) =>
    apiRequest<{ ok: true }>('/admin/logout', {
      method: 'POST',
      token,
    }),

  getSession: (token: string) =>
    apiRequest<AdminSessionResponse>('/admin/session', {
      method: 'GET',
      token,
    }),

  updateConfig: (token: string, partial: Partial<AdminConfigState>) =>
    apiRequest<AdminConfigUpdateResponse>('/admin/config', {
      method: 'PATCH',
      token,
      body: partial,
    }),

  changePassword: (token: string, currentPassword: string, newPassword: string) =>
    apiRequest<AdminChangePasswordResponse>('/admin/change-password', {
      method: 'POST',
      token,
      body: { currentPassword, newPassword },
    }),

  clearAuditLogs: (token: string) =>
    apiRequest<AdminAuditLogsResponse>('/admin/audit-logs', {
      method: 'DELETE',
      token,
    }),
};
