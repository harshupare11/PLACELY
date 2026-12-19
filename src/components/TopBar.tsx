import { useEffect, useRef, useState } from 'react';
import { useAdminAuth } from '../store/AdminAuthContext';
import { useCareer } from '../store/CareerContext';
import { Avatar } from './Avatar';

interface TopBarProps {
  onOpenMobileMenu: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenScheduleModal: () => void;
}

export function TopBar({
  onOpenMobileMenu,
  searchQuery,
  onSearchChange,
  onOpenScheduleModal,
}: TopBarProps) {
  const {
    activeTab,
    setActiveTab,
    openAddApplication,
    editingApplicationId,
    settings,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    openApplicationDetails,
  } = useCareer();

  const { isAuthenticated, needsSetup } = useAdminAuth();

  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const renderLeftZone = () => {
    if (activeTab === 'add-application') {
      return (
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab('applications')}
            className="text-lg md:text-2xl font-display font-bold text-primary dark:text-inverse-primary hover:underline whitespace-nowrap"
          >
            Applications
          </button>
          <span className="text-outline-variant dark:text-slate-600">/</span>
          <span className="text-on-surface-variant dark:text-slate-300 text-sm font-medium truncate">
            {editingApplicationId ? 'Edit Application' : 'Add Application'}
          </span>
        </div>
      );
    }

    if (activeTab === 'application-details') {
      return (
        <button
          type="button"
          onClick={() => setActiveTab('applications')}
          className="flex items-center gap-2 text-on-surface-variant dark:text-slate-300 hover:text-primary dark:hover:text-inverse-primary transition-colors font-medium text-sm whitespace-nowrap"
        >
          <span className="material-symbols-outlined">arrow_back</span>
          <span>Back to Applications</span>
        </button>
      );
    }

    const titleMap: Record<string, string> = {
      dashboard: 'Dashboard',
      applications: 'Applications',
      interviews: 'Interviews',
      resumes: 'Resumes & Profile',
      profile: 'Profile & Skills',
      settings: 'Settings',
      admin: isAuthenticated
        ? 'Admin Console'
        : needsSetup
        ? 'Admin Setup'
        : 'Admin Login',
    };

    return (
      <h1 className="text-xl md:text-2xl font-display font-extrabold text-primary dark:text-inverse-primary whitespace-nowrap">
        {titleMap[activeTab] || 'Career Hub'}
      </h1>
    );
  };

  return (
    <header className="sticky top-0 z-20 w-full bg-surface/95 dark:bg-[#131e30]/95 backdrop-blur-sm border-b border-outline-variant dark:border-slate-800">
      <div className="flex justify-between items-center w-full px-4 md:px-8 py-3.5 max-w-7xl mx-auto gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="p-2 rounded-lg text-on-surface-variant dark:text-slate-300 hover:bg-surface-variant dark:hover:bg-slate-800 md:hidden shrink-0"
          >
            <span className="material-symbols-outlined">menu</span>
          </button>
          {renderLeftZone()}
        </div>

        <div className="flex items-center gap-3 md:gap-4 shrink-0">
          {(activeTab === 'applications' || activeTab === 'application-details') && (
            <div className="relative hidden sm:block">
              <span className="material-symbols-outlined absolute left-3 top-2.5 text-outline dark:text-slate-400 text-[18px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={
                  activeTab === 'application-details'
                    ? 'Search notes or milestones...'
                    : 'Quick search...'
                }
                className="pl-9 pr-4 py-2 bg-surface-container-low dark:bg-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg text-sm text-on-surface dark:text-slate-100 placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary w-56 lg:w-64"
              />
            </div>
          )}

          {activeTab === 'applications' && (
            <button
              type="button"
              onClick={openAddApplication}
              className="bg-primary hover:bg-primary-container text-on-primary px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Application</span>
            </button>
          )}

          {activeTab === 'interviews' && (
            <button
              type="button"
              onClick={onOpenScheduleModal}
              className="bg-primary-container hover:bg-primary text-on-primary px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Schedule Interview</span>
            </button>
          )}

          {activeTab !== 'admin' && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                isAuthenticated
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-surface-container dark:bg-slate-800 text-on-surface dark:text-slate-200 border-outline-variant/60 dark:border-slate-700 hover:bg-surface-container-high dark:hover:bg-slate-700'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                admin_panel_settings
              </span>
              <span>
                {isAuthenticated
                  ? 'Admin Console'
                  : needsSetup
                  ? 'Admin Setup'
                  : 'Admin Login'}
              </span>
            </button>
          )}

          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              className="p-2 rounded-lg text-on-surface-variant dark:text-slate-300 hover:bg-surface-variant dark:hover:bg-slate-800 transition-colors relative"
            >
              <span className="material-symbols-outlined">notifications</span>
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 rounded-xl shadow-lg overflow-hidden z-40">
                <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/60 dark:border-slate-800 bg-surface-container-low dark:bg-slate-800/60">
                  <span className="font-display font-bold text-sm text-on-surface dark:text-slate-100">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs font-medium text-primary dark:text-inverse-primary hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant/40 dark:divide-slate-800">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-sm text-on-surface-variant dark:text-slate-400">
                      No notifications right now.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          if (n.targetAppId) {
                            openApplicationDetails(n.targetAppId);
                          } else if (n.targetTab) {
                            setActiveTab(n.targetTab);
                          }
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-surface-container-low dark:hover:bg-slate-800/70 transition-colors flex flex-col gap-0.5 ${
                          !n.read ? 'bg-primary-fixed/25 dark:bg-primary/10' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-on-surface dark:text-slate-100 truncate">
                            {n.title}
                          </span>
                          <span className="text-xs text-on-surface-variant dark:text-slate-400 shrink-0 tabular-nums">
                            {n.timeLabel}
                          </span>
                        </div>
                        <p className="text-xs text-on-surface-variant dark:text-slate-400">
                          {n.detail}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="hidden sm:block h-6 w-[1px] bg-outline-variant dark:bg-slate-700" />

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-surface-variant/60 dark:hover:bg-slate-800 transition-colors"
          >
            <span className="text-sm font-medium text-on-surface dark:text-slate-100 hidden sm:inline whitespace-nowrap">
              {settings.name}
            </span>
            <Avatar name={settings.name} sizeClass="w-8 h-8" />
          </button>
        </div>
      </div>
    </header>
  );
}
