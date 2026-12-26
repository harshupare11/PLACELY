import { useEffect, useMemo, useState } from 'react';
import { useCareer } from '../store/CareerContext';
import { Interview } from '../types/career';

interface InterviewsViewProps {
  onOpenScheduleModal: () => void;
  onRescheduleInterview: (interview: Interview) => void;
}

type InterviewFilter = 'All' | 'Technical' | 'HR';

export function InterviewsView({
  onOpenScheduleModal,
  onRescheduleInterview,
}: InterviewsViewProps) {
  const {
    interviews,
    applications,
    openApplicationDetails,
    updateInterviewPrepNotes,
    updateInterviewReminderLeadTime,
    generateInterviewPrep,
    deleteInterview,
    aiStatus,
    workspaceLoading,
    workspaceError,
    refreshWorkspace,
    showToast,
  } = useCareer();

  const [filter, setFilter] = useState<InterviewFilter>('All');
  const [prepDrafts, setPrepDrafts] = useState<Record<string, string>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);

  useEffect(() => {
    setPrepDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const interview of interviews) {
        next[interview.id] =
          prev[interview.id] !== undefined ? prev[interview.id]! : interview.prepNotes;
      }
      return next;
    });
  }, [interviews]);

  const filteredInterviews = useMemo(() => {
    if (filter === 'All') return interviews;
    if (filter === 'Technical') {
      return interviews.filter(
        (i) => i.roundType === 'Technical' || i.roundType === 'Assessment'
      );
    }
    return interviews.filter(
      (i) => i.roundType === 'HR / Culture' || i.roundType === 'Portfolio Review'
    );
  }, [interviews, filter]);

  const upcomingCount = interviews.length;
  const pendingAssessmentsCount = interviews.filter(
    (i) => i.roundType === 'Assessment' || i.format === 'Take-home'
  ).length;

  const allChecklistItems = applications.flatMap((a) => a.checklist);
  const prepCompletionPct =
    allChecklistItems.length > 0
      ? Math.round(
          (allChecklistItems.filter((c) => c.completed).length /
            allChecklistItems.length) *
            100
        )
      : 85;

  const roundIcon = (interview: Interview) => {
    if (interview.roundType === 'Technical') return 'code';
    if (interview.roundType === 'HR / Culture') return 'groups';
    if (interview.roundType === 'Assessment') return 'assignment';
    return 'design_services';
  };

  const actionButtonContent = (interview: Interview) => {
    if (interview.actionType === 'directions') {
      return { icon: 'location_on', label: 'Directions', primary: false };
    }
    if (interview.actionType === 'portal') {
      return { icon: 'open_in_new', label: 'Portal', primary: false };
    }
    return { icon: 'video_call', label: 'Join Link', primary: true };
  };

  const savePrepDraft = async (interview: Interview) => {
    const draft = prepDrafts[interview.id] ?? interview.prepNotes;
    if (draft === interview.prepNotes) return;
    const ok = await updateInterviewPrepNotes(interview.id, draft);
    if (ok) {
      showToast('Prep notes saved');
    }
  };

  const handleAiPrep = async (interview: Interview) => {
    setAiLoadingId(interview.id);
    const res = await generateInterviewPrep({ interviewId: interview.id });
    setAiLoadingId(null);
    if (res.ok && res.notes) {
      setPrepDrafts((prev) => ({ ...prev, [interview.id]: res.notes! }));
      const saved = await updateInterviewPrepNotes(interview.id, res.notes);
      if (saved) {
        showToast('AI prep suggestions saved');
      }
    } else {
      showToast(res.error || 'AI prep suggestions are unavailable right now.');
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {(workspaceError || workspaceLoading) && (
        <div
          role={workspaceError ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-xl text-xs flex items-center justify-between gap-2 ${
            workspaceError
              ? 'bg-amber-50 dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              : 'bg-surface-container dark:bg-slate-800 border border-outline-variant/40 dark:border-slate-700 text-on-surface-variant dark:text-slate-300'
          }`}
        >
          <span>
            {workspaceError
              ? workspaceError
              : 'Syncing your interview schedule with the backend...'}
          </span>
          {workspaceError && (
            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              className="font-semibold underline shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Quick Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface-container-lowest dark:bg-slate-900 p-5 rounded-xl border border-outline-variant/50 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
              Upcoming This Week
            </div>
            <div className="text-2xl font-display text-on-surface dark:text-slate-100 font-bold mt-1 tabular-nums">
              {upcomingCount} {upcomingCount === 1 ? 'Interview' : 'Interviews'}
            </div>
          </div>
          <div className="w-12 h-12 rounded-lg bg-surface-container dark:bg-slate-800 flex items-center justify-center text-primary dark:text-inverse-primary">
            <span className="material-symbols-outlined material-symbols-filled">
              upcoming
            </span>
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 p-5 rounded-xl border border-outline-variant/50 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
              Pending Assessments
            </div>
            <div className="text-2xl font-display text-on-surface dark:text-slate-100 font-bold mt-1 tabular-nums">
              {pendingAssessmentsCount} {pendingAssessmentsCount === 1 ? 'Task' : 'Tasks'}
            </div>
          </div>
          <div className="w-12 h-12 rounded-lg bg-surface-container dark:bg-slate-800 flex items-center justify-center text-tertiary dark:text-slate-300">
            <span className="material-symbols-outlined">assignment</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 p-5 rounded-xl border border-outline-variant/50 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-on-surface-variant dark:text-slate-400">
              Preparation Completed
            </div>
            <div className="text-2xl font-display text-on-surface dark:text-slate-100 font-bold mt-1 tabular-nums">
              {prepCompletionPct}%
            </div>
          </div>
          <div className="w-12 h-12 rounded-lg bg-surface-container dark:bg-slate-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <span className="material-symbols-outlined">task_alt</span>
          </div>
        </div>
      </div>

      {/* Chronological List Container */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <h2 className="text-xl font-display font-medium text-on-surface dark:text-slate-100">
            Chronological Schedule
          </h2>
          <div className="flex gap-1.5">
            {(['All', 'Technical', 'HR'] as InterviewFilter[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setFilter(opt)}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  filter === opt
                    ? 'bg-surface-container-high dark:bg-primary-container text-on-surface dark:text-white font-semibold'
                    : 'text-on-surface-variant dark:text-slate-400 hover:bg-surface-variant dark:hover:bg-slate-800'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        {filteredInterviews.length === 0 ? (
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/60 dark:border-slate-800 rounded-xl p-10 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-3xl text-primary">
              event_busy
            </span>
            <h3 className="font-display font-semibold text-base text-on-surface dark:text-slate-100">
              No {filter !== 'All' ? filter.toLowerCase() : ''} interviews scheduled
            </h3>
            <p className="text-sm text-on-surface-variant dark:text-slate-400">
              Schedule a new interview round or switch filters to see your full timeline.
            </p>
            <button
              type="button"
              onClick={onOpenScheduleModal}
              className="mt-1 px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium hover:bg-primary-container"
            >
              Schedule Interview
            </button>
          </div>
        ) : (
          filteredInterviews.map((interview, index) => {
            const action = actionButtonContent(interview);
            return (
              <div
                key={interview.id}
                className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/60 dark:border-slate-800 rounded-xl p-6 shadow-sm flex flex-col gap-4 transition-colors hover:border-primary/60"
              >
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-outline-variant/30 dark:border-slate-800">
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 ${
                        index === 0
                          ? 'bg-primary-container text-on-primary-container'
                          : 'bg-surface-container dark:bg-slate-800 text-tertiary dark:text-slate-200'
                      }`}
                    >
                      <span className="material-symbols-outlined">
                        {roundIcon(interview)}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-lg font-display text-on-surface dark:text-slate-100 font-bold">
                          {interview.role}
                        </span>
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-surface-container dark:bg-slate-800 text-primary dark:text-inverse-primary">
                          {interview.roundType}
                        </span>
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-surface-container dark:bg-slate-800 text-on-surface-variant dark:text-slate-300">
                          {interview.format}
                        </span>
                      </div>
                      <div className="text-sm text-on-surface-variant dark:text-slate-400 mt-0.5">
                        Linked Application:{' '}
                        <button
                          type="button"
                          onClick={() => openApplicationDetails(interview.applicationId)}
                          className="text-primary dark:text-inverse-primary hover:underline font-medium"
                        >
                          {interview.company} - {interview.locationOrMode}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
                    <div className="md:text-right tabular-nums">
                      <div className="font-display font-medium text-base text-on-surface dark:text-slate-100">
                        {interview.displayTime}
                      </div>
                      <div className="text-xs text-on-surface-variant dark:text-slate-400">
                        {interview.countdownLabel}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Remove the ${interview.roundType} round with ${interview.company}?`
                            )
                          ) {
                            void deleteInterview(interview.id);
                          }
                        }}
                        title="Remove interview"
                        aria-label={`Remove interview with ${interview.company}`}
                        className="p-2 rounded-lg border border-outline-variant dark:border-slate-700 text-on-surface-variant dark:text-slate-300 hover:bg-surface-variant dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          delete
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRescheduleInterview(interview)}
                        title="Reschedule"
                        className="p-2 rounded-lg border border-outline-variant dark:border-slate-700 text-on-surface-variant dark:text-slate-300 hover:bg-surface-variant dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          edit_calendar
                        </span>
                      </button>
                      <a
                        href={interview.actionUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                          action.primary
                            ? 'bg-primary text-on-primary hover:bg-primary-container'
                            : 'bg-surface-variant dark:bg-slate-800 text-on-surface dark:text-slate-100 hover:bg-surface-container-high dark:hover:bg-slate-700'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {action.icon}
                        </span>
                        <span>{action.label}</span>
                      </a>
                    </div>
                  </div>
                </div>

                {/* Details & Controls Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                  <div className="flex flex-col gap-4 justify-between">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs text-on-surface-variant dark:text-slate-400 font-medium flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]">
                          notifications
                        </span>
                        Reminder Lead Time Configuration
                      </label>
                      <select
                        value={interview.reminderLeadTime}
                        onChange={(e) =>
                          void updateInterviewReminderLeadTime(
                            interview.id,
                            e.target.value as Interview['reminderLeadTime']
                          )
                        }
                        className="w-full bg-surface-container-low dark:bg-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg p-2.5 text-sm text-on-surface dark:text-slate-100 focus:ring-2 focus:ring-primary focus:border-primary"
                      >
                        <option value="1 hour before">1 hour before</option>
                        <option value="2 hours before">2 hours before</option>
                        <option value="1 day before">1 day before</option>
                        <option value="2 days before">2 days before</option>
                      </select>
                    </div>

                    <div className="flex items-start gap-2.5 text-sm text-on-surface-variant dark:text-slate-300 bg-surface-container-low dark:bg-slate-800/70 p-3.5 rounded-lg">
                      <span className="material-symbols-outlined text-primary dark:text-inverse-primary text-[18px] mt-0.5 shrink-0">
                        info
                      </span>
                      <span>{interview.interviewerInfo}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-on-surface-variant dark:text-slate-400 font-medium flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px]">edit_note</span>
                        Private Preparation Notes
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleAiPrep(interview)}
                        disabled={aiLoadingId === interview.id || aiStatus?.enabled === false}
                        title={
                          aiStatus?.enabled === false
                            ? 'AI assistance is disabled because GEMINI_API_KEY is not configured on the backend.'
                            : 'Generate preparation notes with Gemini'
                        }
                        className="text-xs font-semibold text-primary dark:text-inverse-primary hover:underline disabled:opacity-60 disabled:no-underline flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          auto_awesome
                        </span>
                        {aiLoadingId === interview.id
                          ? 'Generating...'
                          : aiStatus?.enabled === false
                          ? 'AI Disabled'
                          : 'AI Suggestions'}
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={prepDrafts[interview.id] ?? interview.prepNotes}
                      onChange={(e) =>
                        setPrepDrafts((prev) => ({
                          ...prev,
                          [interview.id]: e.target.value,
                        }))
                      }
                      onBlur={() => void savePrepDraft(interview)}
                      placeholder="Add your private notes, questions to ask, or key talking points here..."
                      className="w-full bg-surface-container-lowest dark:bg-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg p-3 text-sm text-on-surface dark:text-slate-100 focus:ring-2 focus:ring-primary focus:border-primary resize-none"
                    />
                    <span className="text-[11px] text-on-surface-variant dark:text-slate-500">
                      Notes save automatically when you leave the field.
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

