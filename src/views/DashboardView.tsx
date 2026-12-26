import { useCareer } from '../store/CareerContext';
import { ApplicationStatus, Interview } from '../types/career';
import { getStatusStyle } from '../utils/formatters';

interface DashboardViewProps {
  onSelectStatusFilter: (status: ApplicationStatus | 'All') => void;
  onRescheduleInterview: (interview: Interview) => void;
}

const PIPELINE_STATUSES: ApplicationStatus[] = [
  'Applied',
  'Shortlisted',
  'Interview',
  'Selected',
  'Rejected',
];

export function DashboardView({
  onSelectStatusFilter,
  onRescheduleInterview,
}: DashboardViewProps) {
  const {
    applications,
    pipelineStats,
    applicationsError,
    refreshApplications,
    interviews,
    activities,
    settings,
    setActiveTab,
    openAddApplication,
    openApplicationDetails,
  } = useCareer();

  const totalApps = pipelineStats.total || applications.length;
  const activeInterviewsCount = interviews.length;
  const respondedCount =
    pipelineStats.total > 0
      ? pipelineStats.respondedCount
      : applications.filter((a) => a.status !== 'Applied').length;
  const responseRate =
    pipelineStats.total > 0
      ? pipelineStats.responseRate
      : totalApps > 0
      ? Math.round((respondedCount / totalApps) * 100)
      : 0;

  const statusCounts =
    pipelineStats.total > 0
      ? pipelineStats.statusCounts
      : PIPELINE_STATUSES.reduce<Record<ApplicationStatus, number>>(
          (acc, status) => {
            acc[status] = applications.filter((a) => a.status === status).length;
            return acc;
          },
          { Applied: 0, Shortlisted: 0, Interview: 0, Selected: 0, Rejected: 0 }
        );

  const firstName = settings.name.split(' ')[0] || 'there';
  const displayedInterviews = interviews.slice(0, 2);

  const activityStyle = (type: string) => {
    switch (type) {
      case 'offer':
        return {
          wrap: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
          icon: 'task_alt',
        };
      case 'interview':
        return {
          wrap: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
          icon: 'event',
        };
      case 'applied':
        return {
          wrap: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
          icon: 'send',
        };
      default:
        return {
          wrap: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
          icon: 'description',
        };
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {applicationsError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2"
        >
          <span>{applicationsError}</span>
          <button
            type="button"
            onClick={() => void refreshApplications()}
            className="font-semibold underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Welcome Banner / Quick Actions Row */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-surface-container-lowest dark:bg-slate-900 p-6 rounded-xl border border-outline-variant/40 dark:border-slate-800 shadow-sm">
        <div>
          <h2 className="text-xl font-display font-semibold text-on-surface dark:text-slate-100 mb-1">
            Welcome back, {firstName}
          </h2>
          <p className="text-sm text-on-surface-variant dark:text-slate-400">
            You have <span className="font-semibold tabular-nums">{activeInterviewsCount}</span>{' '}
            upcoming {activeInterviewsCount === 1 ? 'interview' : 'interviews'} on your schedule. Keep up the momentum.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <button
            type="button"
            onClick={openAddApplication}
            className="flex-1 lg:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-on-primary rounded-lg text-sm font-medium hover:bg-primary-container transition-colors shadow-sm whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Add Application</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('resumes')}
            className="flex-1 lg:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-surface-container dark:bg-slate-800 text-on-surface dark:text-slate-100 border border-outline-variant/50 dark:border-slate-700 rounded-lg text-sm font-medium hover:bg-surface-container-high dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">description</span>
            <span>Update Resume</span>
          </button>
        </div>
      </div>

      {/* Personal Pipeline Summary Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-surface-container-lowest dark:bg-slate-900 p-6 rounded-xl border border-outline-variant/40 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-on-surface-variant dark:text-slate-400">
              Total Applications
            </span>
            <div className="w-10 h-10 rounded-lg bg-surface-container dark:bg-slate-800 flex items-center justify-center text-primary dark:text-inverse-primary">
              <span className="material-symbols-outlined">work</span>
            </div>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-display font-bold text-on-surface dark:text-slate-100 tabular-nums">
              {totalApps}
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5 tabular-nums">
              <span className="material-symbols-outlined text-[14px]">trending_up</span>
              +12% this month
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 p-6 rounded-xl border border-outline-variant/40 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-on-surface-variant dark:text-slate-400">
              Active Interviews
            </span>
            <div className="w-10 h-10 rounded-lg bg-surface-container dark:bg-slate-800 flex items-center justify-center text-primary dark:text-inverse-primary">
              <span className="material-symbols-outlined">event</span>
            </div>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-display font-bold text-on-surface dark:text-slate-100 tabular-nums">
              {activeInterviewsCount}
            </span>
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300 tabular-nums">
              {interviews.filter((i) => i.displayTime.startsWith('Today')).length || 1} scheduled today
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 p-6 rounded-xl border border-outline-variant/40 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-medium text-on-surface-variant dark:text-slate-400">
              Response Rate
            </span>
            <div className="w-10 h-10 rounded-lg bg-surface-container dark:bg-slate-800 flex items-center justify-center text-primary dark:text-inverse-primary">
              <span className="material-symbols-outlined">analytics</span>
            </div>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-display font-bold text-on-surface dark:text-slate-100 tabular-nums">
              {responseRate}%
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5 tabular-nums">
              <span className="material-symbols-outlined text-[14px]">trending_up</span>
              +5% vs avg
            </span>
          </div>
        </div>
      </div>

      {/* Application Pipeline Breakdown */}
      <div className="flex flex-col gap-4">
        <h2 className="text-xl font-display font-semibold text-on-surface dark:text-slate-100">
          Application Pipeline
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {PIPELINE_STATUSES.map((status, idx) => {
            const st = getStatusStyle(status);
            return (
              <button
                key={status}
                type="button"
                onClick={() => {
                  onSelectStatusFilter(status);
                  setActiveTab('applications');
                }}
                className={`bg-surface-container-lowest dark:bg-slate-900 p-4 rounded-xl border border-outline-variant/40 dark:border-slate-800 shadow-sm flex flex-col gap-2 text-left hover:border-primary/60 transition-all ${
                  idx === 4 ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded ${st.badge}`}>
                    {status}
                  </span>
                  <span className={`material-symbols-outlined text-[18px] ${st.dot}`}>
                    {st.icon}
                  </span>
                </div>
                <span className="text-2xl font-display font-semibold text-on-surface dark:text-slate-100 tabular-nums">
                  {statusCounts[status]}
                </span>
                <span className="text-xs text-on-surface-variant dark:text-slate-400">
                  {st.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Two Column Layout: Upcoming Interviews & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Upcoming Interviews (2 Cols) */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-display font-semibold text-on-surface dark:text-slate-100">
              Upcoming Interviews
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('interviews')}
              className="text-sm font-medium text-primary dark:text-inverse-primary hover:underline"
            >
              View all
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {displayedInterviews.length === 0 ? (
              <div className="bg-surface-container-lowest dark:bg-slate-900 p-8 rounded-xl border border-outline-variant/40 dark:border-slate-800 text-center">
                <p className="text-sm text-on-surface-variant dark:text-slate-400 mb-3">
                  No upcoming interviews scheduled yet.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('interviews')}
                  className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium"
                >
                  Schedule Interview
                </button>
              </div>
            ) : (
              displayedInterviews.map((interview, index) => (
                <div
                  key={interview.id}
                  className="bg-surface-container-lowest dark:bg-slate-900 p-6 rounded-xl border border-outline-variant/40 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                        index === 0
                          ? 'bg-primary-container text-on-primary-container'
                          : 'bg-surface-container dark:bg-slate-800 text-on-surface dark:text-slate-100'
                      }`}
                    >
                      <span className="material-symbols-outlined">
                        {index === 0 ? 'apartment' : 'rocket'}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openApplicationDetails(interview.applicationId)}
                          className="font-display font-medium text-base text-on-surface dark:text-slate-100 hover:text-primary text-left"
                        >
                          {interview.role}
                        </button>
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded ${
                            index === 0
                              ? 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'text-purple-700 bg-purple-50 dark:bg-purple-950/60 dark:text-purple-300'
                          }`}
                        >
                          {interview.roundType}
                        </span>
                      </div>
                      <p className="text-sm text-on-surface-variant dark:text-slate-400">
                        {interview.company} · {interview.locationOrMode}
                      </p>
                      <div className="flex items-center gap-3 mt-1 text-xs text-on-surface-variant dark:text-slate-400 tabular-nums">
                        <span className="flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">schedule</span>
                          {interview.displayTime}
                        </span>
                        <span
                          className={`flex items-center gap-1 ${
                            index === 0
                              ? 'font-semibold text-primary dark:text-inverse-primary'
                              : ''
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]">timer</span>
                          {interview.countdownLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                    <button
                      type="button"
                      onClick={() => openApplicationDetails(interview.applicationId)}
                      className="px-3 py-1.5 bg-surface-container dark:bg-slate-800 text-on-surface dark:text-slate-100 rounded-lg text-xs font-medium hover:bg-surface-container-high dark:hover:bg-slate-700 transition-colors border border-outline-variant/40 dark:border-slate-700 flex items-center gap-1 whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[14px]">menu_book</span>
                      Prep Kit
                    </button>
                    {index === 0 ? (
                      <a
                        href={interview.actionUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-1.5 bg-primary text-on-primary rounded-lg text-xs font-medium hover:bg-primary-container transition-colors shadow-sm whitespace-nowrap"
                      >
                        Join Call
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRescheduleInterview(interview)}
                        className="px-4 py-1.5 bg-surface-container dark:bg-slate-800 text-on-surface dark:text-slate-100 border border-outline-variant/50 dark:border-slate-700 rounded-lg text-xs font-medium hover:bg-surface-container-high dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                      >
                        Reschedule
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Activity Feed (1 Col) */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-display font-semibold text-on-surface dark:text-slate-100">
              Recent Activity
            </h2>
            <span className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
              Timeline
            </span>
          </div>

          <div className="bg-surface-container-lowest dark:bg-slate-900 p-6 rounded-xl border border-outline-variant/40 dark:border-slate-800 shadow-sm flex flex-col gap-5">
            {activities.slice(0, 4).map((act, index) => {
              const st = activityStyle(act.type);
              const isLast = index === Math.min(activities.length, 4) - 1;
              return (
                <div
                  key={act.id}
                  className={`flex items-start gap-3 ${
                    !isLast ? 'pb-5 border-b border-outline-variant/30 dark:border-slate-800' : ''
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${st.wrap}`}
                  >
                    <span className="material-symbols-outlined text-[16px]">{st.icon}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <p className="text-sm text-on-surface dark:text-slate-200">
                      {act.prefixText}
                      {act.highlightText && (
                        <strong className="font-semibold">{act.highlightText}</strong>
                      )}
                      {act.suffixText}
                    </p>
                    <span className="text-xs text-on-surface-variant dark:text-slate-400 tabular-nums">
                      {act.timestampLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
