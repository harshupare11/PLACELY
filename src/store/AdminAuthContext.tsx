import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AdminConfigState, AdminUser, AuditLogEntry } from '../types/career';

interface AdminStatusResponse {
  configuredViaEnv: boolean;
  needsSetup: boolean;
  requireLoginOnLaunch: boolean;
  accountTierOverride: string;
  systemAnnouncement: string;
}

interface AdminAuthContextValue {
  statusLoading: boolean;
  configuredViaEnv: boolean;
  needsSetup: boolean;
  adminUser: AdminUser | null;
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
  requireLoginOnLaunch: false,
  accountTierOverride: 'Pro Account',
  systemAnnouncement: '',
  updatedAt: '',
};

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  // Token kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  const [statusLoading, setStatusLoading] = useState(true);
  const [configuredViaEnv, setConfiguredViaEnv] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [config, setConfig] = useState<AdminConfigState>(DEFAULT_CONFIG);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = () => setAuthError(null);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status');
      if (!res.ok) return;
      const data = (await res.json()) as AdminStatusResponse;
      setConfiguredViaEnv(Boolean(data.configuredViaEnv));
      setNeedsSetup(Boolean(data.needsSetup));
      setConfig((prev) => ({
        ...prev,
        requireLoginOnLaunch: Boolean(data.requireLoginOnLaunch),
        accountTierOverride: data.accountTierOverride || 'Pro Account',
        systemAnnouncement: data.systemAnnouncement || '',
      }));
    } catch {
      // Network unavailable
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const loadSessionData = useCallback(async (activeToken: string) => {
    try {
      const res = await fetch('/api/admin/session', {
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      });
      if (res.status === 401) {
        setToken(null);
        setAdminUser(null);
        setAuditLogs([]);
        return false;
      }
      if (!res.ok) return false;
      const data = await res.json();
      setAdminUser(data.admin);
      setConfiguredViaEnv(Boolean(data.configuredViaEnv));
      if (data.config) setConfig(data.config);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      return true;
    } catch {
      return false;
    }
  }, []);

  const claimAdmin = async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not create admin account.');
        return false;
      }
      setToken(data.token);
      setAdminUser(data.admin);
      setNeedsSetup(false);
      await loadSessionData(data.token);
      return true;
    } catch {
      setAuthError('Unable to reach server. Please try again.');
      return false;
    }
  };

  const loginAdmin = async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
        return false;
      }
      setToken(data.token);
      setAdminUser(data.admin);
      await loadSessionData(data.token);
      return true;
    } catch {
      setAuthError('Unable to reach server. Please try again.');
      return false;
    }
  };

  const logoutAdmin = async () => {
    const activeToken = token;
    setToken(null);
    setAdminUser(null);
    setAuditLogs([]);
    setAuthError(null);
    if (!activeToken) return;
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      });
    } catch {
      // Ignore network errors on logout
    }
  };

  const updateAdminConfig = async (
    partial: Partial<AdminConfigState>
  ): Promise<boolean> => {
    if (!token) return false;
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(partial),
      });
      if (res.status === 401) {
        setToken(null);
        setAdminUser(null);
        setAuthError('Your admin session expired. Please sign in again.');
        return false;
      }
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not update admin configuration.');
        return false;
      }
      if (data.config) setConfig(data.config);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      return true;
    } catch {
      setAuthError('Unable to update configuration.');
      return false;
    }
  };

  const changeAdminPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<boolean> => {
    if (!token) return false;
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.status === 401 && !currentPassword) {
        setToken(null);
        setAdminUser(null);
        return false;
      }
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not update password.');
        return false;
      }
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      return true;
    } catch {
      setAuthError('Unable to update password.');
      return false;
    }
  };

  const clearAuditLogs = async (): Promise<boolean> => {
    if (!token) return false;
    try {
      const res = await fetch('/api/admin/audit-logs', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.status === 401) {
        setToken(null);
        setAdminUser(null);
        return false;
      }
      const data = await res.json();
      if (res.ok && Array.isArray(data.auditLogs)) {
        setAuditLogs(data.auditLogs);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  return (
    <AdminAuthContext.Provider
      value={{
        statusLoading,
        configuredViaEnv,
        needsSetup,
        adminUser,
        isAuthenticated: Boolean(token && adminUser),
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
