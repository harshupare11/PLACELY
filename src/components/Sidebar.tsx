import { useAdminAuth } from '../store/AdminAuthContext';
import { useCareer } from '../store/CareerContext';
import { NavTab } from '../types/career';
import { Avatar } from './Avatar';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'applications', label: 'Applications', icon: 'work' },
  { id: 'interviews', label: 'Interviews', icon: 'event' },
  { id: 'resumes', label: 'Resumes', icon: 'description' },
  { id: 'profile', label: 'Profile', icon: 'person' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'admin', label: 'Admin', icon: 'admin_panel_settings' },
];

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const { activeTab, setActiveTab, settings } = useCareer();
  const { isAuthenticated, config } = useAdminAuth();

  const isNavActive = (itemId: NavTab) => {
    if (
      itemId === 'applications' &&
      (activeTab === 'applications' ||
        activeTab === 'add-application' ||
        activeTab === 'application-details')
    ) {
      return true;
    }
    return activeTab === itemId;
  };

  const handleNavClick = (id: NavTab) => {
    setActiveTab(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col justify-between h-full p-4">
      <div className="flex flex-col gap-6">
        {/* Brand Header */}
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex items-center gap-3 px-2 py-2 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <div className="w-10 h-10 rounded-xl bg-primary-container flex items-center justify-center text-on-primary font-display font-bold shadow-sm shrink-0">
            <span className="material-symbols-outlined material-symbols-filled">hub</span>
          </div>
          <div className="min-w-0">
            <div className="text-[20px] leading-6 font-display font-bold text-primary dark:text-inverse-primary whitespace-nowrap">
              Career Hub
            </div>
            <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400 whitespace-nowrap">
              {config.accountTierOverride || settings.accountTier}
            </div>
          </div>
        </button>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex items-center justify-between gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active
                    ? 'text-primary dark:text-white bg-surface-container-high dark:bg-primary-container font-bold'
                    : 'text-on-surface-variant dark:text-slate-300 hover:bg-surface-variant dark:hover:bg-slate-800 hover:text-on-surface dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      active ? 'material-symbols-filled' : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
                {item.id === 'admin' && isAuthenticated && (
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Active
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile Card */}
      <button
        type="button"
        onClick={() => handleNavClick('profile')}
        className="flex items-center gap-3 p-3 bg-surface-container dark:bg-slate-800/80 rounded-xl border border-outline-variant/30 dark:border-slate-700 hover:border-primary/40 transition-colors text-left w-full"
      >
        <Avatar name={settings.name} sizeClass="w-10 h-10" />
        <div className="flex flex-col min-w-0">
          <span className="text-sm font-bold text-on-surface dark:text-slate-100 truncate">
            {settings.name}
          </span>
          <span className="text-xs text-on-surface-variant dark:text-slate-400 truncate">
            {settings.email}
          </span>
        </div>
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden md:flex flex-col left-0 top-0 h-screen w-64 bg-surface-container-low dark:bg-[#131e30] border-r border-outline-variant dark:border-slate-800 shadow-sm fixed z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] h-full bg-surface-container-low dark:bg-[#131e30] border-r border-outline-variant dark:border-slate-800 shadow-xl z-10">
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 p-2 rounded-lg text-on-surface-variant hover:bg-surface-variant dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
