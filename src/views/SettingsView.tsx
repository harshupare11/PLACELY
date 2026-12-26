import React, { useEffect, useState } from 'react';
import { useCareer } from '../store/CareerContext';

export function SettingsView() {
  const {
    settings,
    updateSettings,
    resetAllData,
    exportWorkspaceBackup,
    showToast,
    userAuth,
    registerUserAccount,
    loginUserAccount,
    logoutUserAccount,
    changeUserPassword,
    supportRequests,
    submitSupportRequest,
    aiStatus,
  } = useCareer();

  const [name, setName] = useState(settings.name);
  const [email, setEmail] = useState(settings.email);
  const [headline, setHeadline] = useState(settings.headline);
  const [location, setLocation] = useState(settings.location);
  const [inAppReminders, setInAppReminders] = useState(settings.inAppReminders);
  const [emailAlerts, setEmailAlerts] = useState(settings.emailAlerts);
  const [defaultLeadTime, setDefaultLeadTime] = useState(settings.defaultLeadTime);
  const [darkMode, setDarkMode] = useState(settings.darkMode);
  const [savingSettings, setSavingSettings] = useState(false);

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [supportModal, setSupportModal] = useState<'contact' | 'faq' | 'health' | null>(null);
  const [supportMessage, setSupportMessage] = useState('');
  const [supportError, setSupportError] = useState<string | null>(null);
  const [supportSubmitting, setSupportSubmitting] = useState(false);

  useEffect(() => {
    setName(settings.name);
    setEmail(settings.email);
    setHeadline(settings.headline);
    setLocation(settings.location);
    setInAppReminders(settings.inAppReminders);
    setEmailAlerts(settings.emailAlerts);
    setDefaultLeadTime(settings.defaultLeadTime);
    setDarkMode(settings.darkMode);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    const ok = await updateSettings({
      name: name.trim() || 'Alex Morgan',
      email: email.trim() || 'alex.m@example.com',
      headline: headline.trim(),
      location: location.trim(),
      inAppReminders,
      emailAlerts,
      defaultLeadTime,
      darkMode,
    });
    setSavingSettings(false);
    if (ok) {
      showToast('Settings saved');
    }
  };

  const handleCancel = () => {
    setName(settings.name);
    setEmail(settings.email);
    setHeadline(settings.headline);
    setLocation(settings.location);
    setInAppReminders(settings.inAppReminders);
    setEmailAlerts(settings.emailAlerts);
    setDefaultLeadTime(settings.defaultLeadTime);
    setDarkMode(settings.darkMode);
    showToast('Reverted unsaved changes');
  };

  const handleUserAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    const ok =
      authMode === 'register'
        ? await registerUserAccount({
            name: authName.trim(),
            email: authEmail.trim(),
            password: authPassword,
          })
        : await loginUserAccount(authEmail.trim(), authPassword);
    setAuthSubmitting(false);
    if (ok) {
      setAuthPassword('');
      setAuthModalOpen(false);
    }
  };

  const handlePasswordSave = async () => {
    setPasswordError(null);
    if (userAuth.hasPassword && !currentPassword) {
      setPasswordError('Current password is required.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    setPasswordSaving(true);
    const res = await changeUserPassword(
      userAuth.hasPassword ? currentPassword : undefined,
      newPassword
    );
    setPasswordSaving(false);
    if (!res.ok) {
      setPasswordError(res.error || 'Could not update password.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setPasswordModalOpen(false);
  };

  const handleSupportSubmit = async () => {
    setSupportError(null);
    if (supportMessage.trim().length < 5) {
      setSupportError('Please enter at least 5 characters describing your request.');
      return;
    }
    setSupportSubmitting(true);
    const res = await submitSupportRequest(supportMessage.trim(), email.trim());
    setSupportSubmitting(false);
    if (!res.ok) {
      setSupportError(res.error || 'Could not submit support request.');
      return;
    }
    setSupportMessage('');
    setSupportModal(null);
  };

  return (
    <form onSubmit={handleSave} className="max-w-5xl mx-auto w-full space-y-8">
      {/* Intro Banner */}
      <div className="bg-surface-container-low dark:bg-slate-800/70 border border-outline-variant dark:border-slate-700 rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-medium text-primary dark:text-inverse-primary mb-1">
            Preferences &amp; Account Management
          </h2>
          <p className="text-sm text-on-surface-variant dark:text-slate-400">
            Manage your personal details, notification cadence, appearance, and support options.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-on-primary-fixed dark:text-inverse-primary">
          <span className="material-symbols-outlined text-[16px]">verified_user</span>
          <span>
            {userAuth.isAuthenticated
              ? `Signed in as ${userAuth.user?.email}`
              : 'Workspace Profile Synced'}
          </span>
        </div>
      </div>

      {/* User Account Session Card */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-display font-semibold text-on-surface dark:text-slate-100">
            User Account &amp; Multi-Profile Access
          </h3>
          <p className="text-sm text-on-surface-variant dark:text-slate-400">
            {userAuth.isAuthenticated
              ? `Active authenticated session for ${userAuth.user?.name} (${userAuth.user?.email}).`
              : 'Sign in or register an isolated user profile backed by server authentication.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {userAuth.isAuthenticated ? (
            <button
              type="button"
              onClick={() => void logoutUserAccount()}
              className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800"
            >
              Sign Out
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  userAuth.clearAuthError();
                  setAuthMode('login');
                  setAuthEmail(email);
                  setAuthPassword('');
                  setAuthModalOpen(true);
                }}
                className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  userAuth.clearAuthError();
                  setAuthMode('register');
                  setAuthName('');
                  setAuthEmail('');
                  setAuthPassword('');
                  setAuthModalOpen(true);
                }}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium hover:bg-primary-container"
              >
                Create Account
              </button>
            </>
          )}
        </div>
      </section>

      {/* Account & Security Section */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-outline-variant dark:border-slate-800">
          <div className="p-2 bg-primary-fixed dark:bg-primary/20 rounded-lg text-primary dark:text-inverse-primary">
            <span className="material-symbols-outlined">shield_lock</span>
          </div>
          <div>
            <h3 className="text-xl font-display font-medium text-on-surface dark:text-slate-100">
              Account &amp; Security
            </h3>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Update your personal identification, appearance preferences, and workspace data.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-sm font-semibold text-on-surface dark:text-slate-200 block">
              Profile Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-on-surface dark:text-slate-200 block">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-on-surface dark:text-slate-200 block">
              Professional Headline
            </label>
            <input
              type="text"
              maxLength={140}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g. Senior Frontend & Product Engineer"
              className="w-full px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-on-surface dark:text-slate-200 block">
              Location
            </label>
            <input
              type="text"
              maxLength={120}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. San Francisco, CA"
              className="w-full px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            />
          </div>
        </div>

        {/* Appearance Dark Mode Toggle */}
        <div className="pt-4 border-t border-outline-variant dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h4 className="text-base font-semibold text-on-surface dark:text-slate-100">
              Dark Mode Theme
            </h4>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Switch between crisp daylight surfaces and high-contrast slate dark mode.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={darkMode}
              onChange={(e) => {
                const next = e.target.checked;
                setDarkMode(next);
                updateSettings({ darkMode: next });
              }}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-outline-variant dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-container" />
          </label>
        </div>

        <div className="pt-4 border-t border-outline-variant dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h4 className="text-base font-semibold text-on-surface dark:text-slate-100">
              Password Change
            </h4>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Ensure your account is secure by using a strong password.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPasswordError(null);
              setCurrentPassword('');
              setNewPassword('');
              setPasswordModalOpen(true);
            }}
            className="px-4 py-2 bg-surface-variant dark:bg-slate-800 text-on-surface dark:text-slate-100 hover:bg-surface-container-high dark:hover:bg-slate-700 rounded-lg text-sm font-medium transition-colors"
          >
            {userAuth.hasPassword ? 'Update Password' : 'Set Password'}
          </button>
        </div>

        <div className="pt-4 border-t border-outline-variant dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-error-container/25 dark:bg-rose-950/30 p-4 rounded-lg">
          <div>
            <h4 className="text-base font-semibold text-error dark:text-rose-400">
              Workspace Reset &amp; Deletion
            </h4>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Clear local career history or reset your workspace to the default starter entries.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            className="px-4 py-2 bg-error text-on-error hover:opacity-90 rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
          >
            Reset Workspace
          </button>
        </div>
      </section>

      {/* Notification Preferences Section */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-outline-variant dark:border-slate-800">
          <div className="p-2 bg-primary-fixed dark:bg-primary/20 rounded-lg text-primary dark:text-inverse-primary">
            <span className="material-symbols-outlined">notifications_active</span>
          </div>
          <div>
            <h3 className="text-xl font-display font-medium text-on-surface dark:text-slate-100">
              Notification Preferences
            </h3>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Configure how and when you receive application updates and reminders.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between py-2 gap-4">
            <div>
              <div className="text-base font-semibold text-on-surface dark:text-slate-100">
                In-App Reminders
              </div>
              <div className="text-sm text-on-surface-variant dark:text-slate-400">
                Receive alerts inside the platform for upcoming interview milestones.
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={inAppReminders}
                onChange={(e) => setInAppReminders(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-outline-variant dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-container" />
            </label>
          </div>

          <div className="flex items-center justify-between py-2 border-t border-outline-variant dark:border-slate-800 gap-4">
            <div>
              <div className="text-base font-semibold text-on-surface dark:text-slate-100">
                Email Alerts
              </div>
              <div className="text-sm text-on-surface-variant dark:text-slate-400">
                Get instant email summaries when recruiter status updates occur.
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => setEmailAlerts(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-outline-variant dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-container" />
            </label>
          </div>

          <div className="pt-4 border-t border-outline-variant dark:border-slate-800">
            <label className="text-sm font-semibold text-on-surface dark:text-slate-200 block mb-2">
              Notification Lead Time
            </label>
            <select
              value={defaultLeadTime}
              onChange={(e) => setDefaultLeadTime(e.target.value)}
              className="w-full md:w-1/2 px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:border-primary focus:ring-1 focus:ring-primary text-sm"
            >
              <option value="24 hours before interview">24 hours before interview</option>
              <option value="12 hours before interview">12 hours before interview</option>
              <option value="2 hours before interview">2 hours before interview</option>
              <option value="1 hour before interview">1 hour before interview</option>
            </select>
          </div>
        </div>
      </section>

      {/* Help & Support Section */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-outline-variant dark:border-slate-800">
          <div className="p-2 bg-primary-fixed dark:bg-primary/20 rounded-lg text-primary dark:text-inverse-primary">
            <span className="material-symbols-outlined">help</span>
          </div>
          <div>
            <h3 className="text-xl font-display font-medium text-on-surface dark:text-slate-100">
              Help &amp; Support
            </h3>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Access FAQs, workspace storage details, and direct support.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-container-low dark:bg-slate-800/60 border border-outline-variant/50 dark:border-slate-700 px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-on-surface-variant dark:text-slate-300">
            <span className="material-symbols-outlined text-[18px] text-primary dark:text-inverse-primary">
              auto_awesome
            </span>
            <span>
              AI Interview Assistance{' '}
              <span className="font-semibold text-on-surface dark:text-slate-100">
                {aiStatus ? (aiStatus.enabled ? `enabled (${aiStatus.model})` : 'disabled') : 'status unknown'}
              </span>
            </span>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded ${
              aiStatus?.enabled
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
            }`}
          >
            {aiStatus?.enabled ? 'Gemini ready' : 'Set GEMINI_API_KEY on the backend to enable'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setSupportModal('contact')}
            className="p-4 rounded-lg border border-outline-variant dark:border-slate-700 hover:border-primary transition-colors bg-surface dark:bg-slate-800/60 flex flex-col justify-between space-y-4 text-left"
          >
            <div>
              <span className="material-symbols-outlined text-primary dark:text-inverse-primary mb-2">
                support_agent
              </span>
              <h4 className="text-base font-semibold text-on-surface dark:text-slate-100">
                Contact Support
              </h4>
              <p className="text-sm text-on-surface-variant dark:text-slate-400 mt-1">
                Send a message or feedback directly to our career workspace team.
              </p>
            </div>
            <span className="text-sm text-primary dark:text-inverse-primary font-semibold flex items-center gap-1">
              Open Form <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSupportModal('faq')}
            className="p-4 rounded-lg border border-outline-variant dark:border-slate-700 hover:border-primary transition-colors bg-surface dark:bg-slate-800/60 flex flex-col justify-between space-y-4 text-left"
          >
            <div>
              <span className="material-symbols-outlined text-primary dark:text-inverse-primary mb-2">
                quiz
              </span>
              <h4 className="text-base font-semibold text-on-surface dark:text-slate-100">
                Frequently Asked Questions
              </h4>
              <p className="text-sm text-on-surface-variant dark:text-slate-400 mt-1">
                Browse guides on resume uploads, application tracking, and interview prep.
              </p>
            </div>
            <span className="text-sm text-primary dark:text-inverse-primary font-semibold flex items-center gap-1">
              View FAQs <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSupportModal('health')}
            className="p-4 rounded-lg border border-outline-variant dark:border-slate-700 hover:border-primary transition-colors bg-surface dark:bg-slate-800/60 flex flex-col justify-between space-y-4 text-left"
          >
            <div>
              <span className="material-symbols-outlined text-primary dark:text-inverse-primary mb-2">
                dns
              </span>
              <h4 className="text-base font-semibold text-on-surface dark:text-slate-100">
                Storage &amp; Export
              </h4>
              <p className="text-sm text-on-surface-variant dark:text-slate-400 mt-1">
                Inspect local browser persistence and export your application data.
              </p>
            </div>
            <span className="text-sm text-primary dark:text-inverse-primary font-semibold flex items-center gap-1">
              Inspect Storage <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </span>
          </button>
        </div>
      </section>

      {/* Save Action Footer */}
      <div className="flex items-center justify-end gap-4 pt-2 pb-8">
        <button
          type="button"
          onClick={handleCancel}
          className="px-6 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800 text-sm font-medium transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={savingSettings}
          className="px-6 py-2.5 rounded-lg bg-primary-container text-on-primary hover:bg-primary text-sm font-medium transition-colors shadow-sm disabled:opacity-60"
        >
          {savingSettings ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {/* Password Modal */}
      {passwordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl p-6 space-y-4">
            <h3 className="font-display font-bold text-lg text-on-surface dark:text-slate-100">
              {userAuth.hasPassword ? 'Update Password' : 'Set Account Password'}
            </h3>
            {passwordError && (
              <div className="p-2.5 rounded-lg bg-error-container/70 text-xs text-on-error-container">
                {passwordError}
              </div>
            )}
            <div className="space-y-3">
              {userAuth.hasPassword && (
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                />
              )}
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 characters)"
                className="w-full px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm text-on-surface dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={passwordSaving}
                onClick={() => void handlePasswordSave()}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium disabled:opacity-60"
              >
                {passwordSaving ? 'Saving...' : 'Save Password'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User Sign In / Register Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-on-surface dark:text-slate-100">
                {authMode === 'register' ? 'Create User Account' : 'User Sign In'}
              </h3>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-variant dark:hover:bg-slate-800"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {userAuth.authError && (
              <div className="p-2.5 rounded-lg bg-error-container/70 text-xs text-on-error-container">
                {userAuth.authError}
              </div>
            )}

            <div className="space-y-3">
              {authMode === 'register' && (
                <input
                  type="text"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                />
              )}
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="Email address"
                className="w-full px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
              />
              <input
                type="password"
                required
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder={
                  authMode === 'register' ? 'Password (min 8 characters)' : 'Password'
                }
                className="w-full px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  userAuth.clearAuthError();
                  setAuthMode((m) => (m === 'login' ? 'register' : 'login'));
                }}
                className="text-xs font-medium text-primary dark:text-inverse-primary hover:underline"
              >
                {authMode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign In'}
              </button>
              <button
                type="button"
                disabled={authSubmitting}
                onClick={(e) => void handleUserAuthSubmit(e)}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium disabled:opacity-60"
              >
                {authSubmitting
                  ? 'Please wait...'
                  : authMode === 'register'
                  ? 'Create Account'
                  : 'Sign In'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Workspace Confirmation Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl p-6 space-y-4">
            <h3 className="font-display font-bold text-lg text-error">
              Reset Workspace Data?
            </h3>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              This resets your server-persisted workspace edits and restores the starter applications, interviews, resumes, activities, and notifications.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm text-on-surface dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteModalOpen(false);
                  void resetAllData();
                }}
                className="px-4 py-2 rounded-lg bg-error text-on-error text-sm font-medium"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Support Modal */}
      {supportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant dark:border-slate-800">
              <h3 className="font-display font-bold text-lg text-on-surface dark:text-slate-100">
                {supportModal === 'contact'
                  ? 'Contact Support'
                  : supportModal === 'faq'
                  ? 'Frequently Asked Questions'
                  : 'Local Storage & Data Export'}
              </h3>
              <button
                type="button"
                onClick={() => setSupportModal(null)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-variant dark:hover:bg-slate-800"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm text-on-surface-variant dark:text-slate-300">
              {supportModal === 'contact' && (
                <>
                  <p>Describe your question or issue and our team will follow up at {email}.</p>
                  {supportError && (
                    <div className="p-2.5 rounded-lg bg-error-container/70 text-xs text-on-error-container">
                      {supportError}
                    </div>
                  )}
                  <textarea
                    rows={4}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100"
                  />
                  {supportRequests.length > 0 && (
                    <div className="pt-2 border-t border-outline-variant dark:border-slate-800 space-y-2 max-h-36 overflow-y-auto">
                      <div className="text-xs font-semibold text-on-surface dark:text-slate-200">
                        Recent Support Requests
                      </div>
                      {supportRequests.slice(0, 5).map((req) => (
                        <div
                          key={req.id}
                          className="p-2 rounded-lg bg-surface-container-low dark:bg-slate-800/70 text-xs flex items-start justify-between gap-2"
                        >
                          <span className="truncate">{req.message}</span>
                          <span className="px-1.5 py-0.5 rounded bg-surface-container-high dark:bg-slate-700 font-semibold uppercase text-[10px] shrink-0">
                            {req.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSupportError(null);
                        setSupportModal(null);
                      }}
                      className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={supportSubmitting}
                      onClick={() => void handleSupportSubmit()}
                      className="px-4 py-2 rounded-lg bg-primary text-on-primary font-medium disabled:opacity-60"
                    >
                      {supportSubmitting ? 'Submitting...' : 'Submit'}
                    </button>
                  </div>
                </>
              )}

              {supportModal === 'faq' && (
                <div className="space-y-4">
                  <div>
                    <h4 className="font-semibold text-on-surface dark:text-slate-100">
                      How are my applications and notes saved?
                    </h4>
                    <p className="mt-1">
                      All applications, interview prep notes, resumes, and profile updates are persisted automatically in your private backend workspace.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-on-surface dark:text-slate-100">
                      How do I link an interview to an existing application?
                    </h4>
                    <p className="mt-1">
                      Open any application&apos;s detail page and click Schedule Interview, or use the Schedule Interview button on the Interviews tab.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-on-surface dark:text-slate-100">
                      Can I mark a specific resume as my primary default?
                    </h4>
                    <p className="mt-1">
                      Yes—on the Resumes page, click the star icon next to any uploaded resume to mark it as Primary.
                    </p>
                  </div>
                </div>
              )}

              {supportModal === 'health' && (
                <div className="space-y-4">
                  <p>
                    Your Career Hub workspace is served by the Placely backend, with applications,
                    interviews, resumes, and activity history persisted per account.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        const backup = await exportWorkspaceBackup();
                        if (!backup) {
                          showToast('Could not reach the backend for export');
                          return;
                        }
                        const blob = new Blob([backup], { type: 'application/json' });
                        const link = document.createElement('a');
                        link.href = URL.createObjectURL(blob);
                        link.download = 'career-hub-backup.json';
                        link.click();
                        showToast('Exported JSON backup');
                      })();
                    }}
                    className="px-4 py-2 rounded-lg bg-primary text-on-primary font-medium"
                  >
                    Download JSON Backup
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
