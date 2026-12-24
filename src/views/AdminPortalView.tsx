import React, { useCallback, useEffect, useState } from 'react';
import { profileApi } from '../services/profileApi';
import { useAdminAuth } from '../store/AdminAuthContext';
import { useCareer } from '../store/CareerContext';
import type {
  AdminManagedUser,
  SupportRequestItem,
  SupportRequestStatus,
} from '../types/career';

interface AdminPortalViewProps {
  standaloneGate?: boolean;
}

export function AdminPortalView({ standaloneGate = false }: AdminPortalViewProps) {
  const {
    statusLoading,
    backendReachable,
    configuredViaEnv,
    needsSetup,
    adminUser,
    authToken,
    isAuthenticated,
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
  } = useAdminAuth();

  const {
    applications,
    interviews,
    resumes,
    settings,
    refreshProfile,
    showToast,
  } = useCareer();

  const [managedUsers, setManagedUsers] = useState<AdminManagedUser[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportRequestItem[]>([]);

  // Auth form fields
  const [email, setEmail] = useState(settings.email || 'alex.m@example.com');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Admin Console fields
  const [requireLoginDraft, setRequireLoginDraft] = useState(config.requireLoginOnLaunch);
  const [announcementDraft, setAnnouncementDraft] = useState(config.systemAnnouncement);
  const [tierDraft, setTierDraft] = useState(config.accountTierOverride);

  // Password change modal
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => {
    setRequireLoginDraft(config.requireLoginOnLaunch);
    setAnnouncementDraft(config.systemAnnouncement);
    setTierDraft(config.accountTierOverride);
  }, [config]);

  const loadAdminDirectoryAndTickets = useCallback(async () => {
    if (!isAuthenticated || !authToken) {
      setManagedUsers([]);
      setSupportTickets([]);
      return;
    }
    try {
      const [usersRes, ticketsRes] = await Promise.all([
        profileApi.listUsers(authToken),
        profileApi.listSupportRequests(authToken, 'all'),
      ]);
      setManagedUsers(usersRes.users);
      setSupportTickets(ticketsRes.supportRequests);
    } catch {
      // Non-fatal if secondary directory data fails
    }
  }, [isAuthenticated, authToken]);

  useEffect(() => {
    void loadAdminDirectoryAndTickets();
  }, [loadAdminDirectoryAndTickets]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (needsSetup) {
      if (password.length < 8) {
        setLocalError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      const ok = await claimAdmin(email, password);
      setSubmitting(false);
      if (ok) {
        setPassword('');
        setConfirmPassword('');
        showToast('Admin account created and signed in');
      }
      return;
    }

    setSubmitting(true);
    const ok = await loginAdmin(email, password);
    setSubmitting(false);
    if (ok) {
      setPassword('');
      showToast('Signed in as Admin');
    }
  };

  const handleSaveGovernance = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateAdminConfig({
      requireLoginOnLaunch: requireLoginDraft,
      systemAnnouncement: announcementDraft,
      accountTierOverride: tierDraft,
    });
    if (ok) {
      await refreshProfile();
      showToast('Admin governance settings updated');
    }
  };

  const handleUpdateTicketStatus = async (id: string, status: SupportRequestStatus) => {
    if (!authToken) return;
    try {
      const res = await profileApi.updateSupportRequestStatus(id, status, authToken);
      setSupportTickets((prev) =>
        prev.map((item) => (item.id === id ? res.supportRequest : item))
      );
      showToast(`Support ticket marked ${status}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update ticket status');
    }
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (newPw.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPw !== confirmNewPw) {
      setPwError('New passwords do not match.');
      return;
    }
    const ok = await changeAdminPassword(currentPw, newPw);
    if (ok) {
      setCurrentPw('');
      setNewPw('');
      setConfirmNewPw('');
      setPwModalOpen(false);
      showToast('Admin password updated');
    }
  };

  const handleExportWorkspace = () => {
    const raw = localStorage.getItem('career_hub_workspace_v1') || '{}';
    const blob = new Blob([raw], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `career-hub-admin-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported workspace snapshot');
  };

  if (statusLoading) {
    return (
      <div className="max-w-md mx-auto py-16 text-center text-sm text-on-surface-variant dark:text-slate-400">
        Checking admin session status...
      </div>
    );
  }

  // Unauthenticated View: First-Run Setup OR Admin Sign-In
  if (!isAuthenticated) {
    const combinedError = localError || authError;
    return (
      <div
        className={
          standaloneGate
            ? 'min-h-screen flex items-center justify-center p-4 bg-background dark:bg-[#0b1524]'
            : 'max-w-md mx-auto py-8 w-full'
        }
      >
        <div className="w-full max-w-md bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl shadow-sm p-6 md:p-8 flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary-container text-on-primary flex items-center justify-center shadow-sm shrink-0">
              <span className="material-symbols-outlined material-symbols-filled">
                admin_panel_settings
              </span>
            </div>
            <div>
              <h2 className="text-xl font-display font-bold text-on-surface dark:text-slate-100">
                {needsSetup ? 'Claim Admin Account' : 'Admin Sign In'}
              </h2>
              <p className="text-xs text-on-surface-variant dark:text-slate-400">
                {needsSetup
                  ? 'First-run setup: create your server-verified Career Hub admin password.'
                  : 'Sign in with your administrator credentials to manage Career Hub.'}
              </p>
            </div>
          </div>

          {!backendReachable && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2"
            >
              <span>Backend API is unreachable. Start the backend server to sign in or claim admin.</span>
              <button
                type="button"
                onClick={() => void refreshStatus()}
                className="font-semibold underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {configuredViaEnv && (
            <div className="px-3.5 py-2.5 rounded-lg bg-surface-container-low dark:bg-slate-800/80 border border-outline-variant/60 dark:border-slate-700 text-xs text-on-surface-variant dark:text-slate-300 flex items-start gap-2">
              <span className="material-symbols-outlined text-[16px] text-primary dark:text-inverse-primary shrink-0 mt-0.5">
                key
              </span>
              <span>
                Server passcode mode is active via <code className="font-mono">ADMIN_PASSCODE</code>. Enter your admin email and configured passcode.
              </span>
            </div>
          )}

          {combinedError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-error-container/70 dark:bg-rose-950/60 border border-error/30 text-xs font-medium text-on-error-container dark:text-rose-200 flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
              <span>{combinedError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-email"
                className="text-sm font-medium text-on-surface dark:text-slate-200"
              >
                Admin Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-password"
                className="text-sm font-medium text-on-surface dark:text-slate-200"
              >
                {configuredViaEnv
                  ? 'Admin Passcode'
                  : needsSetup
                  ? 'Create Admin Password'
                  : 'Password'}
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter your password'}
                  className="w-full pl-4 pr-11 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 p-1 rounded text-on-surface-variant dark:text-slate-400 hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {needsSetup && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="admin-confirm-password"
                  className="text-sm font-medium text-on-surface dark:text-slate-200"
                >
                  Confirm Password
                </label>
                <input
                  id="admin-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 w-full py-2.5 px-4 rounded-lg bg-primary text-on-primary font-medium text-sm hover:bg-primary-container transition-colors shadow-sm disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">
                {needsSetup ? 'verified_user' : 'login'}
              </span>
              <span>
                {submitting
                  ? 'Verifying...'
                  : needsSetup
                  ? 'Claim Admin Account'
                  : 'Sign In as Admin'}
              </span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Authenticated Admin Console
  return (
    <div className="flex flex-col gap-8 max-w-6xl mx-auto w-full">
      {/* Admin Session Header Card */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary-container text-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined material-symbols-filled">
              admin_panel_settings
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-display font-bold text-on-surface dark:text-slate-100">
                Admin Console
              </h2>
              <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                Authenticated
              </span>
            </div>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Signed in as <span className="font-medium text-on-surface dark:text-slate-200">{adminUser?.email}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!configuredViaEnv && (
            <button
              type="button"
              onClick={() => {
                setPwError(null);
                clearAuthError();
                setPwModalOpen(true);
              }}
              className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800 transition-colors"
            >
              Change Password
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void logoutAdmin();
              showToast('Signed out of Admin session');
            }}
            className="px-4 py-2 rounded-lg bg-error text-on-error text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest dark:bg-slate-900 p-5 rounded-xl border border-outline-variant/50 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
            Tracked Applications
          </div>
          <div className="text-2xl font-display font-bold text-on-surface dark:text-slate-100 mt-1 tabular-nums">
            {applications.length}
          </div>
        </div>
        <div className="bg-surface-container-lowest dark:bg-slate-900 p-5 rounded-xl border border-outline-variant/50 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
            Scheduled Interviews
          </div>
          <div className="text-2xl font-display font-bold text-on-surface dark:text-slate-100 mt-1 tabular-nums">
            {interviews.length}
          </div>
        </div>
        <div className="bg-surface-container-lowest dark:bg-slate-900 p-5 rounded-xl border border-outline-variant/50 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
            Resume Versions
          </div>
          <div className="text-2xl font-display font-bold text-on-surface dark:text-slate-100 mt-1 tabular-nums">
            {resumes.length}
          </div>
        </div>
        <div className="bg-surface-container-lowest dark:bg-slate-900 p-5 rounded-xl border border-outline-variant/50 dark:border-slate-800 shadow-sm">
          <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
            Audit Log Events
          </div>
          <div className="text-2xl font-display font-bold text-on-surface dark:text-slate-100 mt-1 tabular-nums">
            {auditLogs.length}
          </div>
        </div>
      </div>

      {/* Access & Governance Form */}
      <form
        onSubmit={handleSaveGovernance}
        className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 shadow-sm flex flex-col gap-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-outline-variant dark:border-slate-800">
          <div>
            <h3 className="text-lg font-display font-semibold text-on-surface dark:text-slate-100">
              Access &amp; Workspace Governance
            </h3>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Server-enforced access rules and workspace-wide banners.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportWorkspace}
            className="px-3.5 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-xs font-medium text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800 flex items-center gap-1.5 w-fit"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            Export Workspace JSON
          </button>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-on-surface dark:text-slate-100">
              Require Admin Login on Launch
            </div>
            <div className="text-xs text-on-surface-variant dark:text-slate-400 mt-0.5">
              When enabled, opening Career Hub requires an active Admin session before viewing dashboard data.
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={requireLoginDraft}
              onChange={(e) => setRequireLoginDraft(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-outline-variant dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-container" />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-outline-variant/60 dark:border-slate-800">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Global Workspace Announcement
            </label>
            <input
              type="text"
              maxLength={240}
              value={announcementDraft}
              onChange={(e) => setAnnouncementDraft(e.target.value)}
              placeholder="e.g. Q4 Hiring Sprint — update resume before Friday"
              className="px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Workspace Account Tier Label
            </label>
            <select
              value={tierDraft}
              onChange={(e) => setTierDraft(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
            >
              <option value="Pro Account">Pro Account</option>
              <option value="Admin Workspace">Admin Workspace</option>
              <option value="Enterprise Cohort">Enterprise Cohort</option>
            </select>
          </div>
        </div>

            <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-primary text-on-primary text-sm font-medium hover:bg-primary-container transition-colors shadow-sm"
          >
            Save Governance Settings
          </button>
        </div>
        {authError && !pwModalOpen && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-lg bg-error-container/70 dark:bg-rose-950/60 border border-error/30 text-xs font-medium text-on-error-container dark:text-rose-200 flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
            <span>{authError}</span>
          </div>
        )}
      </form>

      {/* Workspace Users & Support Requests Triage (Module 2 Cross-Module Integration) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant dark:border-slate-800">
            <h3 className="text-base font-display font-semibold text-on-surface dark:text-slate-100">
              Workspace Profiles ({managedUsers.length})
            </h3>
            <p className="text-xs text-on-surface-variant dark:text-slate-400">
              Registered and active workspace user accounts.
            </p>
          </div>
          <div className="divide-y divide-outline-variant/50 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {managedUsers.length === 0 ? (
              <div className="p-6 text-center text-sm text-on-surface-variant dark:text-slate-400">
                No user accounts found.
              </div>
            ) : (
              managedUsers.map((u) => (
                <div key={u.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-on-surface dark:text-slate-100 truncate">
                      {u.name}
                    </div>
                    <div className="text-xs text-on-surface-variant dark:text-slate-400 truncate">
                      {u.email}
                      {u.headline ? ` · ${u.headline}` : ''}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-container dark:bg-slate-800 text-on-surface-variant dark:text-slate-300 shrink-0">
                    {u.hasPassword ? 'Password Set' : 'Workspace'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant dark:border-slate-800">
            <h3 className="text-base font-display font-semibold text-on-surface dark:text-slate-100">
              Support Requests ({supportTickets.length})
            </h3>
            <p className="text-xs text-on-surface-variant dark:text-slate-400">
              User inquiries submitted from Workspace Settings.
            </p>
          </div>
          <div className="divide-y divide-outline-variant/50 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {supportTickets.length === 0 ? (
              <div className="p-6 text-center text-sm text-on-surface-variant dark:text-slate-400">
                No support requests submitted yet.
              </div>
            ) : (
              supportTickets.map((ticket) => (
                <div key={ticket.id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
                      {ticket.email} · {new Date(ticket.createdAt).toLocaleDateString()}
                    </div>
                    <p className="text-sm text-on-surface dark:text-slate-100 mt-0.5">
                      {ticket.message}
                    </p>
                  </div>
                  <select
                    aria-label={`Status for support ticket ${ticket.id}`}
                    value={ticket.status}
                    onChange={(e) =>
                      void handleUpdateTicketStatus(
                        ticket.id,
                        e.target.value as SupportRequestStatus
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-xs font-medium text-on-surface dark:text-slate-100 shrink-0"
                  >
                    <option value="open">open</option>
                    <option value="in_progress">in_progress</option>
                    <option value="resolved">resolved</option>
                  </select>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Server Audit Log Table */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant dark:border-slate-800">
          <div>
            <h3 className="text-lg font-display font-semibold text-on-surface dark:text-slate-100">
              Security Audit Log
            </h3>
            <p className="text-xs text-on-surface-variant dark:text-slate-400">
              Server-recorded authentication and configuration activity.
            </p>
          </div>
          {auditLogs.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                const ok = await clearAuditLogs();
                if (ok) showToast('Audit log cleared');
              }}
              className="px-3 py-1.5 rounded-lg border border-outline-variant dark:border-slate-700 text-xs font-medium text-on-surface-variant dark:text-slate-300 hover:bg-surface-variant dark:hover:bg-slate-800"
            >
              Clear Logs
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-surface-container-low dark:bg-slate-800/70 border-b border-outline-variant dark:border-slate-800 text-xs font-bold text-on-surface-variant dark:text-slate-400">
                <th className="p-4">Timestamp</th>
                <th className="p-4">Actor</th>
                <th className="p-4">Action</th>
                <th className="p-4">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50 dark:divide-slate-800">
              {auditLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="p-6 text-center text-on-surface-variant dark:text-slate-400"
                  >
                    No audit entries recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-container-low/60 dark:hover:bg-slate-800/40">
                    <td className="p-4 text-xs text-on-surface-variant dark:text-slate-400 tabular-nums whitespace-nowrap font-mono">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="p-4 font-medium text-on-surface dark:text-slate-200 whitespace-nowrap">
                      {log.actor}
                    </td>
                    <td className="p-4 text-primary dark:text-inverse-primary font-medium whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="p-4 text-on-surface-variant dark:text-slate-400">
                      {log.detail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Change Admin Password Modal */}
      {pwModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl p-6 space-y-4">
            <h3 className="font-display font-bold text-lg text-on-surface dark:text-slate-100">
              Rotate Admin Password
            </h3>
            {(pwError || authError) && (
              <div className="p-2.5 rounded-lg bg-error-container/70 text-xs text-on-error-container">
                {pwError || authError}
              </div>
            )}
            <form onSubmit={handlePasswordChangeSubmit} className="space-y-3">
              <input
                type="password"
                required
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Current password"
                className="w-full px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
              />
              <input
                type="password"
                required
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="New password (min 8 characters)"
                className="w-full px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
              />
              <input
                type="password"
                required
                value={confirmNewPw}
                onChange={(e) => setConfirmNewPw(e.target.value)}
                placeholder="Confirm new password"
                className="w-full px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
              />
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm text-on-surface dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
