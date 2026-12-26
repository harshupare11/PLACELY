export type ApplicationStatus =
  | 'Applied'
  | 'Shortlisted'
  | 'Interview'
  | 'Selected'
  | 'Rejected';

export type NavTab =
  | 'dashboard'
  | 'applications'
  | 'add-application'
  | 'application-details'
  | 'interviews'
  | 'resumes'
  | 'profile'
  | 'settings'
  | 'admin';

export interface AdminUser {
  email: string;
  role: 'admin';
}

export interface AdminConfigState {
  requireLoginOnLaunch: boolean;
  accountTierOverride: string;
  systemAnnouncement: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface TimelineMilestone {
  id: string;
  title: string;
  date: string;
  description: string;
  status: ApplicationStatus;
}

export interface ApplicationNote {
  id: string;
  text: string;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface Application {
  id: string;
  company: string;
  role: string;
  location: string;
  appliedDate: string; // YYYY-MM-DD
  followUpDate: string; // YYYY-MM-DD or ''
  status: ApplicationStatus;
  jobUrl: string;
  salaryRange: string;
  notes: string;
  notesList: ApplicationNote[];
  timeline: TimelineMilestone[];
  attachedResumeId?: string;
  recruiter?: {
    name: string;
    role: string;
    email: string;
  };
  checklist: ChecklistItem[];
}

export type InterviewRoundType = 'Technical' | 'HR / Culture' | 'Assessment' | 'Portfolio Review';
export type InterviewFormat = 'Video' | 'In-person' | 'Take-home';

export interface Interview {
  id: string;
  applicationId: string;
  company: string;
  role: string;
  locationOrMode: string;
  roundType: InterviewRoundType;
  format: InterviewFormat;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  displayTime: string;
  countdownLabel: string;
  actionType: 'join' | 'directions' | 'portal';
  actionUrl: string;
  reminderLeadTime: '1 hour before' | '2 hours before' | '1 day before' | '2 days before';
  interviewerInfo: string;
  prepNotes: string;
  reminderEnabled: boolean;
}

export interface ResumeItem {
  id: string;
  fileName: string;
  uploadedAt: string;
  fileSizeLabel: string;
  targetRole: string;
  isPrimary: boolean;
  hasFile?: boolean;
  dataUrl?: string;
}

export interface EducationItem {
  id: string;
  degree: string;
  institution: string;
  period: string;
  details: string;
}

export interface SkillGroup {
  id: string;
  category: string;
  skills: string[];
}

export interface ActivityItem {
  id: string;
  type: 'offer' | 'interview' | 'applied' | 'resume' | 'status';
  prefixText: string;
  highlightText: string;
  suffixText: string;
  timestampLabel: string;
  createdAt: string;
}

export interface UserSettings {
  name: string;
  email: string;
  accountTier: string;
  headline: string;
  location: string;
  inAppReminders: boolean;
  emailAlerts: boolean;
  defaultLeadTime: string;
  darkMode: boolean;
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: 'user';
  hasPassword: boolean;
  createdAt: string;
}

export type SupportRequestStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportRequestItem {
  id: string;
  userId: number;
  email: string;
  message: string;
  status: SupportRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminManagedUser {
  id: number;
  email: string;
  name: string;
  role: 'user';
  hasPassword: boolean;
  createdAt: string;
  headline: string;
  location: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timeLabel: string;
  read: boolean;
  targetTab?: NavTab;
  targetAppId?: string;
  createdAt?: string;
}
