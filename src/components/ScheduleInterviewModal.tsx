import React, { useState } from 'react';
import { useCareer } from '../store/CareerContext';
import { Interview, InterviewFormat, InterviewRoundType } from '../types/career';

interface ScheduleInterviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultApplicationId?: string;
  rescheduleTarget?: Interview | null;
}

export function ScheduleInterviewModal({
  isOpen,
  onClose,
  defaultApplicationId,
  rescheduleTarget,
}: ScheduleInterviewModalProps) {
  const { applications, scheduleInterview, rescheduleInterview } = useCareer();

  const initialApp =
    applications.find((a) => a.id === defaultApplicationId) || applications[0];

  const [applicationId, setApplicationId] = useState(
    rescheduleTarget?.applicationId || initialApp?.id || ''
  );
  const [roundType, setRoundType] = useState<InterviewRoundType>(
    rescheduleTarget?.roundType || 'Technical'
  );
  const [format, setFormat] = useState<InterviewFormat>(
    rescheduleTarget?.format || 'Video'
  );
  const [scheduledDate, setScheduledDate] = useState(
    rescheduleTarget?.scheduledDate || '2026-12-21'
  );
  const [scheduledTime, setScheduledTime] = useState(
    rescheduleTarget?.scheduledTime || '14:00'
  );
  const [actionUrl, setActionUrl] = useState(
    rescheduleTarget?.actionUrl || 'https://meet.google.com/new'
  );
  const [interviewerInfo, setInterviewerInfo] = useState(
    rescheduleTarget?.interviewerInfo || ''
  );
  const [prepNotes, setPrepNotes] = useState(rescheduleTarget?.prepNotes || '');

  if (!isOpen) return null;

  const formatDisplayTime = (dateStr: string, timeStr: string) => {
    const parsed = new Date(`${dateStr}T${timeStr || '09:00'}`);
    if (Number.isNaN(parsed.getTime())) return `${dateStr} ${timeStr}`;
    const d = parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const t = parsed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `${d}, ${t}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const displayTime = formatDisplayTime(scheduledDate, scheduledTime);

    if (rescheduleTarget) {
      rescheduleInterview(rescheduleTarget.id, scheduledDate, scheduledTime, displayTime);
      onClose();
      return;
    }

    const app = applications.find((a) => a.id === applicationId);
    if (!app) return;

    const actionType =
      format === 'In-person' ? 'directions' : format === 'Take-home' ? 'portal' : 'join';

    scheduleInterview({
      applicationId: app.id,
      company: app.company,
      role: app.role,
      locationOrMode: app.location || 'Remote',
      roundType,
      format,
      scheduledDate,
      scheduledTime,
      displayTime,
      countdownLabel: 'Upcoming',
      actionType,
      actionUrl: actionUrl.trim() || app.jobUrl || 'https://meet.google.com',
      reminderLeadTime: '2 hours before',
      interviewerInfo:
        interviewerInfo.trim() || `Round: ${roundType} (${format}) with ${app.company} team.`,
      prepNotes: prepNotes.trim(),
      reminderEnabled: true,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]">
      <div
        className="w-full max-w-lg bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant dark:border-slate-700 shadow-xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-modal-title"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant dark:border-slate-800">
          <h2
            id="schedule-modal-title"
            className="font-display font-bold text-lg text-on-surface dark:text-slate-100"
          >
            {rescheduleTarget
              ? `Reschedule — ${rescheduleTarget.company}`
              : 'Schedule Interview'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-on-surface-variant dark:text-slate-400 hover:bg-surface-variant dark:hover:bg-slate-800"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          {!rescheduleTarget && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Linked Application
                </label>
                <select
                  value={applicationId}
                  onChange={(e) => setApplicationId(e.target.value)}
                  required
                  className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                >
                  {applications.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.company} — {app.role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                    Round Type
                  </label>
                  <select
                    value={roundType}
                    onChange={(e) => setRoundType(e.target.value as InterviewRoundType)}
                    className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                  >
                    <option value="Technical">Technical</option>
                    <option value="HR / Culture">HR / Culture</option>
                    <option value="Portfolio Review">Portfolio Review</option>
                    <option value="Assessment">Assessment</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                    Format
                  </label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as InterviewFormat)}
                    className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                  >
                    <option value="Video">Video</option>
                    <option value="In-person">In-person</option>
                    <option value="Take-home">Take-home</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                Date
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                required
                className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                Time
              </label>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                required
                className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
              />
            </div>
          </div>

          {!rescheduleTarget && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Meeting Link / Portal URL / Location Map
                </label>
                <input
                  type="url"
                  value={actionUrl}
                  onChange={(e) => setActionUrl(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Interviewer &amp; Focus Notes
                </label>
                <input
                  type="text"
                  value={interviewerInfo}
                  onChange={(e) => setInterviewerInfo(e.target.value)}
                  placeholder="e.g. Interviewer: Jordan Lee (Staff Eng)"
                  className="px-3 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-on-surface dark:text-slate-200">
                  Preparation Notes
                </label>
                <textarea
                  rows={3}
                  value={prepNotes}
                  onChange={(e) => setPrepNotes(e.target.value)}
                  placeholder="Topics to review, questions to ask..."
                  className="px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-sm text-on-surface dark:text-slate-100 resize-none"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-outline-variant dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-sm font-medium text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-primary-container text-on-primary text-sm font-medium hover:bg-primary transition-colors shadow-sm"
            >
              {rescheduleTarget ? 'Save New Time' : 'Schedule Interview'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
