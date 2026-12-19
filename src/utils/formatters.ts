import { ApplicationStatus, ResumeItem } from '../types/career';

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return 'N/A';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getStatusStyle(status: ApplicationStatus): {
  badge: string;
  dot: string;
  icon: string;
  subtitle: string;
} {
  switch (status) {
    case 'Applied':
      return {
        badge: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
        dot: 'text-blue-600 dark:text-blue-400',
        icon: 'send',
        subtitle: 'Awaiting review',
      };
    case 'Shortlisted':
      return {
        badge: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
        dot: 'text-purple-600 dark:text-purple-400',
        icon: 'grade',
        subtitle: 'Profile reviewed',
      };
    case 'Interview':
      return {
        badge: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
        dot: 'text-amber-600 dark:text-amber-400',
        icon: 'event_available',
        subtitle: 'Rounds in progress',
      };
    case 'Selected':
      return {
        badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
        dot: 'text-emerald-600 dark:text-emerald-400',
        icon: 'task_alt',
        subtitle: 'Offers received',
      };
    case 'Rejected':
      return {
        badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
        dot: 'text-rose-600 dark:text-rose-400',
        icon: 'cancel',
        subtitle: 'Archived applications',
      };
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'CH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function downloadResumeFile(resume: ResumeItem): void {
  const link = document.createElement('a');
  if (resume.dataUrl) {
    link.href = resume.dataUrl;
    link.download = resume.fileName;
  } else {
    const summaryContent = [
      `CAREER HUB — RESUME RECORD`,
      `File: ${resume.fileName}`,
      `Target: ${resume.targetRole}`,
      `Uploaded: ${resume.uploadedAt}`,
      `Size: ${resume.fileSizeLabel}`,
      `Primary Version: ${resume.isPrimary ? 'Yes' : 'No'}`,
      ``,
      `Candidate: Alex Morgan`,
      `Email: alex.m@example.com`,
      `Location: San Francisco, CA`,
    ].join('\n');
    const blob = new Blob([summaryContent], { type: 'text/plain;charset=utf-8' });
    link.href = URL.createObjectURL(blob);
    link.download = resume.fileName.replace(/\.pdf$/i, '.txt');
  }
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
