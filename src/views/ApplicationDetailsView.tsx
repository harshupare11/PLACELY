import React, { useState } from 'react';
import { useCareer } from '../store/CareerContext';
import { ApplicationStatus } from '../types/career';
import {
  downloadResumeFile,
  formatShortDate,
  getInitials,
  getStatusStyle,
} from '../utils/formatters';

interface ApplicationDetailsViewProps {
  searchQuery: string;
  onScheduleForApp: (appId: string) => void;
}

const ALL_STATUSES: ApplicationStatus[] = [
  'Applied',
  'Shortlisted',
  'Interview',
  'Selected',
  'Rejected',
];

export function ApplicationDetailsView({
  searchQuery,
  onScheduleForApp,
}: ApplicationDetailsViewProps) {
  const {
    applications,
    interviews,
    resumes,
    selectedApplicationId,
    updateApplicationStatus,
    addApplicationNote,
    deleteApplicationNote,
    updateApplicationNotes,
    toggleChecklistItem,
    addChecklistItem,
    deleteChecklistItem,
    openEditApplication,
    setActiveTab,
    fetchResumeContent,
    showToast,
  } = useCareer();

  const app = applications.find((a) => a.id === selectedApplicationId) || applications[0];

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<ApplicationStatus>(app?.status || 'Applied');
  const [statusMilestoneNote, setStatusMilestoneNote] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);

  const [quickNote, setQuickNote] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(app?.notes || '');
  const [newTaskText, setNewTaskText] = useState('');
  const [taskSaving, setTaskSaving] = useState(false);

  if (!app) {
    return (
      <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-xl p-10 border border-outline-variant dark:border-slate-800 text-center">
        <p className="text-on-surface-variant dark:text-slate-400 mb-4">
          No application selected.
        </p>
        <button
          type="button"
          onClick={() => setActiveTab('applications')}
          className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium"
        >
          Back to Applications
        </button>
      </div>
    );
  }

  const linkedInterview = interviews.find((i) => i.applicationId === app.id);
  const attachedResume =
    resumes.find((r) => r.id === app.attachedResumeId) ||
    resumes.find((r) => r.isPrimary) ||
    resumes[0];

  const st = getStatusStyle(app.status);
  const q = searchQuery.trim().toLowerCase();

  const filteredTimeline = q
    ? app.timeline.filter(
        (t) =>
          t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
      )
    : app.timeline;

  const filteredNotes = q
    ? app.notesList.filter((n) => n.text.toLowerCase().includes(q))
    : app.notesList;

  const handleOpenStatusEdit = () => {
    setNextStatus(app.status);
    setStatusMilestoneNote('');
    setStatusModalOpen(true);
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusSaving(true);
    const ok = await updateApplicationStatus(app.id, nextStatus, statusMilestoneNote);
    setStatusSaving(false);
    if (ok) {
      setStatusModalOpen(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNote.trim()) return;
    setNoteSaving(true);
    const ok = await addApplicationNote(app.id, quickNote);
    setNoteSaving(false);
    if (ok) {
      setQuickNote('');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    setTaskSaving(true);
    const ok = await addChecklistItem(app.id, newTaskText);
    setTaskSaving(false);
    if (ok) {
      setNewTaskText('');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Card with Application Summary */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/50 dark:border-slate-800 p-6 rounded-xl shadow-sm flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-xl bg-surface-container-high dark:bg-slate-800 flex items-center justify-center text-primary dark:text-inverse-primary font-display text-2xl font-bold border border-outline-variant dark:border-slate-700 shrink-0">
            {getInitials(app.company)}
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="font-display text-2xl md:text-3xl font-semibold text-on-surface dark:text-slate-100">
                {app.role}
              </h2>
              <span
                className={`px-3 py-1 rounded text-xs font-bold flex items-center gap-1 ${st.badge}`}
              >
                <span className="material-symbols-outlined text-[14px]">{st.icon}</span>
                {app.status}
              </span>
            </div>
            <p className="text-base text-on-surface-variant dark:text-slate-400">
              {app.company} · {app.location}
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-1 text-sm text-on-surface-variant dark:text-slate-400 tabular-nums">
              {app.salaryRange && (
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">payments</span>
                  {app.salaryRange}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">calendar_today</span>
                Applied {formatShortDate(app.appliedDate)}
              </span>
              {app.jobUrl && (
                <a
                  href={app.jobUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary dark:text-inverse-primary hover:underline flex items-center gap-1 font-medium"
                >
                  View Job Posting
                  <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-end lg:self-center shrink-0">
          <button
            type="button"
            onClick={() => openEditApplication(app.id)}
            className="px-3.5 py-2 border border-outline-variant dark:border-slate-700 text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800 rounded-lg text-sm font-medium transition-colors"
          >
            Edit Details
          </button>
          <button
            type="button"
            onClick={handleOpenStatusEdit}
            className="px-4 py-2 border border-outline-variant dark:border-slate-700 text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px]">edit</span>
            Edit Status
          </button>
          <button
            type="button"
            onClick={() => onScheduleForApp(app.id)}
            className="px-4 py-2 bg-primary-container text-on-primary hover:bg-primary rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            Schedule Interview
          </button>
        </div>
      </div>

      {/* Bento Grid Layout for Deep Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Timeline & Private Notes */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Status History Timeline Card */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/50 dark:border-slate-800 p-6 rounded-xl shadow-sm flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h3 className="font-display text-xl font-semibold text-on-surface dark:text-slate-100">
                Application Timeline
              </h3>
              <span className="text-xs font-medium text-on-surface-variant dark:text-slate-400 tabular-nums">
                {filteredTimeline.length}{' '}
                {filteredTimeline.length === 1 ? 'milestone' : 'milestones'} reached
              </span>
            </div>

            <div className="relative pl-7 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-outline-variant dark:before:bg-slate-700">
              {filteredTimeline.map((item, idx) => {
                const isLatest = idx === filteredTimeline.length - 1;
                const badgeClass =
                  item.status === 'Shortlisted'
                    ? 'bg-purple-600'
                    : item.status === 'Interview'
                    ? 'bg-amber-500'
                    : item.status === 'Selected'
                    ? 'bg-emerald-600'
                    : item.status === 'Rejected'
                    ? 'bg-rose-600'
                    : 'bg-primary';

                return (
                  <div key={item.id} className="relative flex items-start gap-4">
                    <span
                      className={`absolute -left-7 w-5 h-5 rounded-full ${badgeClass} flex items-center justify-center text-white ring-4 ring-surface dark:ring-slate-900`}
                    >
                      <span className="material-symbols-outlined text-[12px]">
                        {isLatest && item.status === 'Interview' ? 'schedule' : 'check'}
                      </span>
                    </span>
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className={`text-sm font-bold ${
                            isLatest && item.status === 'Interview'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-on-surface dark:text-slate-100'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="text-xs text-on-surface-variant dark:text-slate-400 tabular-nums">
                          {item.date}
                        </span>
                        {isLatest && (
                          <span className="text-xs font-bold text-primary dark:text-inverse-primary bg-primary-fixed dark:bg-primary/20 px-2 py-0.5 rounded">
                            Current
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-on-surface-variant dark:text-slate-400 mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Private Notes Card */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/50 dark:border-slate-800 p-6 rounded-xl shadow-sm flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h3 className="font-display text-xl font-semibold text-on-surface dark:text-slate-100">
                Private Notes
              </h3>
              <button
                type="button"
                onClick={async () => {
                  if (editingSummary) {
                    const ok = await updateApplicationNotes(app.id, summaryDraft);
                    if (ok) setEditingSummary(false);
                  } else {
                    setSummaryDraft(app.notes);
                    setEditingSummary(true);
                  }
                }}
                className="text-primary dark:text-inverse-primary hover:underline text-sm font-medium flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">edit_note</span>
                {editingSummary ? 'Save Summary' : 'Edit Notes'}
              </button>
            </div>

            {editingSummary ? (
              <textarea
                rows={3}
                value={summaryDraft}
                onChange={(e) => setSummaryDraft(e.target.value)}
                className="w-full px-3 py-2.5 bg-surface dark:bg-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg text-sm text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Write application summary notes..."
              />
            ) : (
              app.notes && (
                <p className="text-sm text-on-surface-variant dark:text-slate-300 leading-relaxed">
                  {app.notes}
                </p>
              )
            )}

            <div className="bg-surface-container-low dark:bg-slate-800/70 p-4 rounded-lg border border-outline-variant/30 dark:border-slate-700 text-sm text-on-surface dark:text-slate-200 space-y-2">
              {filteredNotes.length === 0 ? (
                <p className="text-on-surface-variant dark:text-slate-400">
                  No logged notes yet. Add a note below to capture recruiter conversations or round takeaways.
                </p>
              ) : (
                filteredNotes.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-3 group">
                    <p className="flex-1">• {n.text}</p>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-on-surface-variant dark:text-slate-400 tabular-nums">
                        {n.createdAt}
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteApplicationNote(app.id, n.id)}
                        aria-label="Delete note"
                        title="Delete note"
                        className="p-0.5 rounded text-on-surface-variant/60 hover:text-error transition-colors"
                      >
                        <span className="material-symbols-outlined text-[15px]">delete</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                type="text"
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Add a quick note..."
                className="flex-1 px-4 py-2 bg-surface dark:bg-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg text-sm text-on-surface dark:text-slate-100 focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={noteSaving}
                className="px-4 py-2 bg-primary text-on-primary rounded-lg text-sm font-medium hover:bg-primary-container transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {noteSaving ? 'Saving...' : 'Add Note'}
              </button>
            </form>
          </div>
        </div>

        {/* Right 1 Column: Upcoming Interview & Quick Metadata */}
        <div className="flex flex-col gap-6">
          {/* Upcoming Interview Card */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/50 dark:border-slate-800 p-6 rounded-xl shadow-sm flex flex-col gap-4 border-t-4 border-t-primary">
            <div className="flex justify-between items-center gap-2">
              <h3 className="font-display text-lg font-semibold text-on-surface dark:text-slate-100">
                Upcoming Interview
              </h3>
              {linkedInterview && (
                <span className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 rounded text-xs font-bold flex items-center gap-1 whitespace-nowrap">
                  <span className="material-symbols-outlined text-[14px]">
                    notifications_active
                  </span>
                  Reminder Set
                </span>
              )}
            </div>

            {linkedInterview ? (
              <div className="flex flex-col gap-2.5 text-sm text-on-surface-variant dark:text-slate-300">
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-primary dark:text-inverse-primary text-[18px]">
                    calendar_month
                  </span>
                  <span className="tabular-nums">{linkedInterview.displayTime}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-primary dark:text-inverse-primary text-[18px]">
                    video_call
                  </span>
                  <a
                    href={linkedInterview.actionUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary dark:text-inverse-primary hover:underline font-medium"
                  >
                    {linkedInterview.format === 'In-person'
                      ? 'Open Location Map'
                      : linkedInterview.format === 'Take-home'
                      ? 'Open Assessment Portal'
                      : 'Join Meeting Room'}
                  </a>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-primary dark:text-inverse-primary text-[18px] mt-0.5">
                    group
                  </span>
                  <span>{linkedInterview.interviewerInfo}</span>
                </div>
              </div>
            ) : (
              <div className="py-2 flex flex-col gap-3">
                <p className="text-sm text-on-surface-variant dark:text-slate-400">
                  No interview scheduled for this application yet.
                </p>
                <button
                  type="button"
                  onClick={() => onScheduleForApp(app.id)}
                  className="px-3.5 py-2 bg-surface-container dark:bg-slate-800 hover:bg-surface-container-high dark:hover:bg-slate-700 text-primary dark:text-inverse-primary rounded-lg text-xs font-semibold w-fit"
                >
                  Schedule Round
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-outline-variant/40 dark:border-slate-800 flex flex-col gap-2.5">
              <span className="text-xs font-bold text-on-surface dark:text-slate-200">
                Preparation Checklist
              </span>
              {app.checklist.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-sm text-on-surface-variant dark:text-slate-300"
                >
                  <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={() => void toggleChecklistItem(app.id, item.id)}
                      className="rounded border-outline-variant dark:border-slate-600 text-primary focus:ring-primary"
                    />
                    <span className={item.completed ? 'line-through opacity-65' : ''}>
                      {item.text}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void deleteChecklistItem(app.id, item.id)}
                    aria-label={`Remove task ${item.text}`}
                    title="Remove task"
                    className="p-0.5 rounded text-on-surface-variant/60 hover:text-error shrink-0"
                  >
                    <span className="material-symbols-outlined text-[15px]">close</span>
                  </button>
                </div>
              ))}
              <form onSubmit={handleAddTask} className="flex gap-2 mt-1">
                <input
                  type="text"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                  placeholder="Add prep task..."
                  className="flex-1 px-3 py-1.5 bg-surface dark:bg-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg text-xs text-on-surface dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={taskSaving}
                  className="px-3 py-1.5 bg-surface-container dark:bg-slate-800 hover:bg-surface-variant dark:hover:bg-slate-700 text-on-surface dark:text-slate-200 rounded-lg text-xs font-medium disabled:opacity-60"
                >
                  {taskSaving ? '...' : 'Add'}
                </button>
              </form>
            </div>
          </div>

          {/* Documents & Contacts Card */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/50 dark:border-slate-800 p-6 rounded-xl shadow-sm flex flex-col gap-4">
            <h3 className="font-display text-lg font-semibold text-on-surface dark:text-slate-100">
              Documents &amp; Contacts
            </h3>
            <div className="flex flex-col gap-2.5">
              {attachedResume && (
                <div className="flex items-center justify-between p-3 bg-surface-container-low dark:bg-slate-800/70 rounded-lg border border-outline-variant/30 dark:border-slate-700 gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-primary dark:text-inverse-primary shrink-0">
                      description
                    </span>
                    <span className="text-sm font-medium text-on-surface dark:text-slate-100 truncate">
                      {attachedResume.fileName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        const dataUrl = attachedResume.dataUrl
                          ? attachedResume.dataUrl
                          : attachedResume.hasFile
                          ? await fetchResumeContent(attachedResume.id)
                          : null;
                        downloadResumeFile(attachedResume, dataUrl);
                        showToast(`Downloaded ${attachedResume.fileName}`);
                      })();
                    }}
                    title="Download Resume"
                    aria-label="Download attached resume"
                    className="p-1.5 text-outline hover:text-primary dark:text-slate-400 dark:hover:text-inverse-primary rounded-lg transition-colors shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]">download</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between p-3 bg-surface-container-low dark:bg-slate-800/70 rounded-lg border border-outline-variant/30 dark:border-slate-700 gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="material-symbols-outlined text-primary dark:text-inverse-primary shrink-0">
                    mail
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-medium text-on-surface dark:text-slate-100 truncate">
                      {app.recruiter?.name || 'Talent Team'}
                    </span>
                    <span className="text-xs text-on-surface-variant dark:text-slate-400 truncate">
                      {app.recruiter?.role || `${app.company} Recruiting`}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const email =
                      app.recruiter?.email ||
                      `careers@${app.company.toLowerCase().replace(/\s+/g, '')}.com`;
                    navigator.clipboard?.writeText(email);
                    showToast(`Copied ${email}`);
                  }}
                  title="Copy recruiter email"
                  aria-label="Copy recruiter email"
                  className="p-1.5 text-outline hover:text-primary dark:text-slate-400 dark:hover:text-inverse-primary rounded-lg transition-colors shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]">send</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Status Modal */}
      {statusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant dark:border-slate-800">
              <h3 className="font-display font-bold text-lg text-on-surface dark:text-slate-100">
                Update Application Status
              </h3>
              <button
                type="button"
                onClick={() => setStatusModalOpen(false)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-variant dark:hover:bg-slate-800"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSaveStatus} className="p-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Stage
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as ApplicationStatus)}
                  className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Milestone Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={statusMilestoneNote}
                  onChange={(e) => setStatusMilestoneNote(e.target.value)}
                  placeholder="Add context for the timeline..."
                  className="px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100 resize-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={statusSaving}
                  className="px-5 py-2 rounded-lg bg-primary text-on-primary text-sm font-medium hover:bg-primary-container disabled:opacity-60"
                >
                  {statusSaving ? 'Updating...' : 'Update Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
