import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { adminApi } from '../services/adminApi';
import { ApiClientError } from '../services/apiClient';
import type { AdminConfigState, AdminUser, AuditLogEntry } from '../types/career';

interface AdminAuthContextValue {
  statusLoading: boolean;
  backendReachable: boolean;
  configuredViaEnv: boolean;
  needsSetup: boolean;
  adminUser: AdminUser | null;
  authToken: string | null;
  isAuthenticated: boolean;
  config: AdminConfigState;
  auditLogs: AuditLogEntry[];
  authError: string | null;
  clearAuthError: () => void;
  claimAdmin: (email: string, password: string) => Promise<boolean>;
  loginAdmin: (email: string, password: string) => Promise<boolean>;
  logoutAdmin: () => Promise<void>;
  updateAdminConfig: (partial: Partial<AdminConfigState>) => Promise<boolean>;
  changeAdminPassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  clearAuditLogs: () => Promise<boolean>;
  refreshStatus: () => Promise<void>;
}

const DEFAULT_CONFIG: AdminConfigState = {
  requireLoginOnLaunch: true,
  accountTierOverride: 'Pro Account',
  systemAnnouncement: '',
  updatedAt: '',
};

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) {
    return err.message;
  }
  if (err instanceof TypeError) {
    return 'Unable to reach backend server. Please verify it is running.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  // Bearer token is kept strictly in React memory (never persisted in web storage).
  // After a page refresh the HttpOnly session cookie restores the admin session.
  const [token, setToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  const [statusLoading, setStatusLoading] = useState(true);
  const [backendReachable, setBackendReachable] = useState(true);
  const [configuredViaEnv, setConfiguredViaEnv] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [config, setConfig] = useState<AdminConfigState>(DEFAULT_CONFIG);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const clearSessionState = useCallback((message?: string) => {
    setToken(null);
    setAdminUser(null);
    setAuditLogs([]);
    if (message) {
      setAuthError(message);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const data = await adminApi.getStatus();
      setBackendReachable(true);
      setConfiguredViaEnv(Boolean(data.configuredViaEnv));
      setNeedsSetup(Boolean(data.needsSetup));
      setConfig((prev) => ({
        ...prev,
        requireLoginOnLaunch: Boolean(data.requireLoginOnLaunch),
        accountTierOverride: data.accountTierOverride || 'Pro Account',
        systemAnnouncement: data.systemAnnouncement || '',
      }));
    } catch {
      setBackendReachable(false);
    }
  }, []);

  const applySessionData = useCallback((data: {
    admin: AdminUser;
    configuredViaEnv: boolean;
    config?: AdminConfigState;
    auditLogs?: AuditLogEntry[];
  }) => {
    setBackendReachable(true);
    setAdminUser(data.admin);
    setConfiguredViaEnv(Boolean(data.configuredViaEnv));
    if (data.config) setConfig(data.config);
    if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
  }, []);

  const restoreSessionFromCookie = useCallback(async (): Promise<void> => {
    try {
      const data = await adminApi.getSession(null);
      applySessionData(data);
    } catch {
      // No cookie or an expired/revoked session: the visitor stays logged out.
    }
  }, [applySessionData]);

  useEffect(() => {
    void (async () => {
      await refreshStatus();
      await restoreSessionFromCookie();
      setStatusLoading(false);
    })();
  }, [refreshStatus, restoreSessionFromCookie]);

  const claimAdmin = async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const data = await adminApi.setup(email, password);
      setBackendReachable(true);
      setToken(data.token);
      setAdminUser(data.admin);
      setNeedsSetup(false);
      try {
        applySessionData(await adminApi.getSession(data.token));
      } catch {
        // Login succeeded; session details refresh on the next session fetch.
      }
      return true;
    } catch (err) {
      setAuthError(extractErrorMessage(err, 'Could not create admin account.'));
      return false;
    }
  };

  const loginAdmin = async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const data = await adminApi.login(email, password);
      setBackendReachable(true);
      setToken(data.token);
      setAdminUser(data.admin);
      try {
        applySessionData(await adminApi.getSession(data.token));
      } catch {
        // Login succeeded; session details refresh on the next session fetch.
      }
      return true;
    } catch (err) {
      setAuthError(extractErrorMessage(err, 'Invalid credentials.'));
      return false;
    }
  };

  const logoutAdmin = async () => {
    clearSessionState();
    setAuthError(null);
    try {
      await adminApi.logout(token);
    } catch {
      // Session already cleared locally; ignore network errors on logout
    }
  };

  const hasActiveSession = Boolean(adminUser);

  const updateAdminConfig = async (
    partial: Partial<AdminConfigState>
  ): Promise<boolean> => {
    if (!hasActiveSession) return false;
    setAuthError(null);
    try {
      const data = await adminApi.updateConfig(token, partial);
      if (data.config) setConfig(data.config);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      return true;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        clearSessionState('Your admin session expired. Please sign in again.');
        return false;
      }
      setAuthError(extractErrorMessage(err, 'Could not update admin configuration.'));
      return false;
    }
  };

  const changeAdminPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<boolean> => {
    if (!hasActiveSession) return false;
    setAuthError(null);
    try {
      const data = await adminApi.changePassword(token, currentPassword, newPassword);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      return true;
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        err.status === 401 &&
        err.details?.reason !== 'INVALID_CURRENT_PASSWORD'
      ) {
        clearSessionState('Your admin session expired. Please sign in again.');
        return false;
      }
      setAuthError(extractErrorMessage(err, 'Could not update password.'));
      return false;
    }
  };

  const clearAuditLogs = async (): Promise<boolean> => {
    if (!hasActiveSession) return false;
    setAuthError(null);
    try {
      const data = await adminApi.clearAuditLogs(token);
      if (Array.isArray(data.auditLogs)) {
        setAuditLogs(data.auditLogs);
      }
      return true;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        clearSessionState('Your admin session expired. Please sign in again.');
        return false;
      }
      setAuthError(extractErrorMessage(err, 'Could not clear audit logs.'));
      return false;
    }
  };

  return (
    <AdminAuthContext.Provider
      value={{
        statusLoading,
        backendReachable,
        configuredViaEnv,
        needsSetup,
        adminUser,
        authToken: token,
        isAuthenticated: hasActiveSession,
        config,
        auditLogs,
        authError,
        clearAuthError,
        claimAdmin,
        loginAdmin,
        logoutAdmin,
        updateAdminConfig,
        changeAdminPassword,
        clearAuditLogs,
        refreshStatus,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
}
