export type InterviewRoundType = 'Technical' | 'HR / Culture' | 'Assessment' | 'Portfolio Review';
export type InterviewFormat = 'Video' | 'In-person' | 'Take-home';
export type InterviewActionType = 'join' | 'directions' | 'portal';
export type InterviewReminderLeadTime =
  | '1 hour before'
  | '2 hours before'
  | '1 day before'
  | '2 days before';

export interface InterviewDto {
  id: string;
  applicationId: string;
  company: string;
  role: string;
  locationOrMode: string;
  roundType: InterviewRoundType;
  format: InterviewFormat;
  scheduledDate: string;
  scheduledTime: string;
  displayTime: string;
  countdownLabel: string;
  actionType: InterviewActionType;
  actionUrl: string;
  reminderLeadTime: InterviewReminderLeadTime;
  interviewerInfo: string;
  prepNotes: string;
  reminderEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInterviewInput {
  applicationId: string;
  roundType: InterviewRoundType;
  format: InterviewFormat;
  scheduledDate: string;
  scheduledTime: string;
  locationOrMode?: string;
  actionUrl?: string;
  reminderLeadTime?: InterviewReminderLeadTime;
  interviewerInfo?: string;
  prepNotes?: string;
  reminderEnabled?: boolean;
}

export interface UpdateInterviewInput {
  roundType?: InterviewRoundType;
  format?: InterviewFormat;
  scheduledDate?: string;
  scheduledTime?: string;
  locationOrMode?: string;
  actionUrl?: string;
  reminderLeadTime?: InterviewReminderLeadTime;
  interviewerInfo?: string;
  prepNotes?: string;
  reminderEnabled?: boolean;
}

export interface InterviewStatsDto {
  total: number;
  upcomingCount: number;
  pendingAssessmentsCount: number;
}

