/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { ScheduleInterviewModal } from './components/ScheduleInterviewModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { AdminAuthProvider, useAdminAuth } from './store/AdminAuthContext';
import { CareerProvider, useCareer } from './store/CareerContext';
import { ApplicationStatus, Interview } from './types/career';
import { AddApplicationView } from './views/AddApplicationView';
import { AdminPortalView } from './views/AdminPortalView';
import { ApplicationDetailsView } from './views/ApplicationDetailsView';
import { ApplicationsListView } from './views/ApplicationsListView';
import { DashboardView } from './views/DashboardView';
import { InterviewsView } from './views/InterviewsView';
import { ResumesProfileView } from './views/ResumesProfileView';
import { SettingsView } from './views/SettingsView';

function CareerHubShell() {
  const { activeTab, toastMessage } = useCareer();
  const { config, isAuthenticated, statusLoading } = useAdminAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleAppId, setScheduleAppId] = useState<string | undefined>(undefined);
  const [rescheduleTarget, setRescheduleTarget] = useState<Interview | null>(null);

  const openScheduleForApp = (appId?: string) => {
    setRescheduleTarget(null);
    setScheduleAppId(appId);
    setScheduleModalOpen(true);
  };

  const openReschedule = (interview: Interview) => {
    setRescheduleTarget(interview);
    setScheduleAppId(interview.applicationId);
    setScheduleModalOpen(true);
  };

  // Optional admin-enforced startup login gate
  if (!statusLoading && config.requireLoginOnLaunch && !isAuthenticated) {
    return (
      <>
        <AdminPortalView standaloneGate />
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-inverse-surface text-inverse-on-surface border border-slate-700 shadow-lg text-sm font-medium flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px] text-inverse-primary">
              check_circle
            </span>
            <span>{toastMessage}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-background dark:bg-[#0b1524] text-on-background dark:text-slate-100">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col md:pl-64 min-w-0">
        <TopBar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenScheduleModal={() => openScheduleForApp()}
        />

        <main className="flex-1 px-4 md:px-8 py-6 md:py-8 max-w-7xl w-full mx-auto">
          {config.systemAnnouncement && (
            <div className="mb-6 px-4 py-3 rounded-xl bg-primary-fixed/60 dark:bg-primary/15 border border-primary/25 text-sm text-on-primary-fixed dark:text-inverse-on-surface flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[18px] text-primary dark:text-inverse-primary shrink-0">
                campaign
              </span>
              <span>{config.systemAnnouncement}</span>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              onSelectStatusFilter={setStatusFilter}
              onRescheduleInterview={openReschedule}
            />
          )}

          {activeTab === 'applications' && (
            <ApplicationsListView
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          )}

          {activeTab === 'add-application' && <AddApplicationView />}

          {activeTab === 'application-details' && (
            <ApplicationDetailsView
              searchQuery={searchQuery}
              onScheduleForApp={(id) => openScheduleForApp(id)}
            />
          )}

          {activeTab === 'interviews' && (
            <InterviewsView
              onOpenScheduleModal={() => openScheduleForApp()}
              onRescheduleInterview={openReschedule}
            />
          )}

          {activeTab === 'resumes' && <ResumesProfileView mode="resumes" />}

          {activeTab === 'profile' && <ResumesProfileView mode="profile" />}

          {activeTab === 'settings' && <SettingsView />}

          {activeTab === 'admin' && <AdminPortalView />}
        </main>
      </div>

      {scheduleModalOpen && (
        <ScheduleInterviewModal
          isOpen={scheduleModalOpen}
          onClose={() => {
            setScheduleModalOpen(false);
            setRescheduleTarget(null);
          }}
          defaultApplicationId={scheduleAppId}
          rescheduleTarget={rescheduleTarget}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-inverse-surface text-inverse-on-surface border border-slate-700 shadow-lg text-sm font-medium flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[18px] text-inverse-primary">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AdminAuthProvider>
      <CareerProvider>
        <CareerHubShell />
      </CareerProvider>
    </AdminAuthProvider>
  );
}
