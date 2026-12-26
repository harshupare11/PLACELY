import React, { useState } from 'react';
import { useCareer } from '../store/CareerContext';
import { ApplicationStatus } from '../types/career';

export function AddApplicationView() {
  const {
    applications,
    editingApplicationId,
    saveApplication,
    setActiveTab,
    openApplicationDetails,
  } = useCareer();

  const existing = editingApplicationId
    ? applications.find((a) => a.id === editingApplicationId)
    : undefined;

  const todayIso = new Date().toISOString().slice(0, 10);

  const [company, setCompany] = useState(existing?.company || '');
  const [role, setRole] = useState(existing?.role || '');
  const [location, setLocation] = useState(existing?.location || 'Remote');
  const [appliedDate, setAppliedDate] = useState(existing?.appliedDate || todayIso);
  const [status, setStatus] = useState<ApplicationStatus>(existing?.status || 'Applied');
  const [followUpDate, setFollowUpDate] = useState(existing?.followUpDate || '');
  const [jobUrl, setJobUrl] = useState(existing?.jobUrl || '');
  const [salaryRange, setSalaryRange] = useState(existing?.salaryRange || '');
  const [notes, setNotes] = useState(existing?.notes || '');
  const [recruiterName, setRecruiterName] = useState(existing?.recruiter?.name || '');
  const [recruiterRole, setRecruiterRole] = useState(existing?.recruiter?.role || '');
  const [recruiterEmail, setRecruiterEmail] = useState(existing?.recruiter?.email || '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    const hasRecruiter =
      recruiterName.trim() || recruiterRole.trim() || recruiterEmail.trim();

    const result = await saveApplication(
      {
        company: company.trim(),
        role: role.trim(),
        location: location.trim() || 'Remote',
        appliedDate,
        followUpDate,
        status,
        jobUrl: jobUrl.trim(),
        salaryRange: salaryRange.trim(),
        notes: notes.trim(),
        attachedResumeId: existing?.attachedResumeId,
        recruiter: hasRecruiter
          ? {
              name: recruiterName.trim(),
              role: recruiterRole.trim(),
              email: recruiterEmail.trim(),
            }
          : undefined,
      },
      editingApplicationId
    );

    setSaving(false);
    if (!result.id) {
      setFormError(result.error || 'Could not save application.');
      return;
    }
    openApplicationDetails(result.id);
  };

  return (
    <div className="max-w-4xl mx-auto w-full">
      <div className="mb-8">
        <h2 className="text-3xl font-display font-semibold text-on-surface dark:text-slate-100 mb-2">
          {existing ? `Edit ${existing.company}` : 'Add Application'}
        </h2>
        <p className="text-base text-on-surface-variant dark:text-slate-400">
          {existing
            ? 'Update application details, status, compensation range, or personal notes.'
            : 'Track a new job or internship opportunity by filling out the details below.'}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-surface-container-lowest dark:bg-slate-900 rounded-xl p-6 md:p-8 border border-outline-variant dark:border-slate-800 shadow-sm flex flex-col gap-6"
      >
        {formError && (
          <div
            role="alert"
            className="px-4 py-3 rounded-lg bg-error-container/70 dark:bg-rose-950/60 border border-error/30 text-xs font-medium text-on-error-container dark:text-rose-200 flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
            <span>{formError}</span>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Company Name <span className="text-error">*</span>
            </label>
            <input
              type="text"
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Acme Corporation"
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Job/Internship Role <span className="text-error">*</span>
            </label>
            <input
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Senior Frontend Engineer"
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Application Date <span className="text-error">*</span>
            </label>
            <input
              type="date"
              required
              value={appliedDate}
              onChange={(e) => setAppliedDate(e.target.value)}
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              {existing ? 'Current Status' : 'Initial Status'}{' '}
              <span className="text-error">*</span>
            </label>
            <select
              required
              value={status}
              onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            >
              <option value="Applied">Applied</option>
              <option value="Shortlisted">Shortlisted</option>
              <option value="Interview">Interview</option>
              <option value="Selected">Selected</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Follow-up Date
            </label>
            <input
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Location / Work Mode
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. San Francisco, CA (Remote)"
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Job URL
            </label>
            <input
              type="url"
              value={jobUrl}
              onChange={(e) => setJobUrl(e.target.value)}
              placeholder="https://company.com/careers/job-id"
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Salary/Stipend Range
            </label>
            <input
              type="text"
              value={salaryRange}
              onChange={(e) => setSalaryRange(e.target.value)}
              placeholder="e.g. $120k - $140k / yr"
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Recruiter Name
            </label>
            <input
              type="text"
              value={recruiterName}
              onChange={(e) => setRecruiterName(e.target.value)}
              placeholder="e.g. Sarah Jenkins"
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Recruiter Role
            </label>
            <input
              type="text"
              value={recruiterRole}
              onChange={(e) => setRecruiterRole(e.target.value)}
              placeholder="e.g. Technical Recruiter"
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-on-surface dark:text-slate-200">
              Recruiter Email
            </label>
            <input
              type="email"
              value={recruiterEmail}
              onChange={(e) => setRecruiterEmail(e.target.value)}
              placeholder="e.g. sarah@company.com"
              className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-on-surface dark:text-slate-200">
            Personal Notes
          </label>
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add any notes about referrals, interview rounds, tech stack, or recruiter contacts..."
            className="px-4 py-3 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface dark:bg-slate-800 text-on-surface dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all resize-y"
          />
        </div>

        <div className="flex items-center justify-end gap-4 pt-4 border-t border-outline-variant dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('applications')}
            className="px-6 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 text-on-surface dark:text-slate-200 hover:bg-surface-variant dark:hover:bg-slate-800 text-sm font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-primary-container text-on-primary text-sm font-medium hover:bg-primary shadow-sm transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving...' : existing ? 'Save Changes' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
