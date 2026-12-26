import type {
  Interview,
  InterviewFormat,
  InterviewRoundType,
} from '../types/career';
import { apiRequest } from './apiClient';

export interface InterviewStats {
  total: number;
  upcomingCount: number;
  pendingAssessmentsCount: number;
}

export type ScheduleInterviewPayload = {
  applicationId: string;
  roundType: InterviewRoundType;
  format: InterviewFormat;
  scheduledDate: string;
  scheduledTime: string;
  locationOrMode?: string;
  actionUrl?: string;
  reminderLeadTime?: Interview['reminderLeadTime'];
  interviewerInfo?: string;
  prepNotes?: string;
  reminderEnabled?: boolean;
};

export type UpdateInterviewPayload = Partial<{
  roundType: InterviewRoundType;
  format: InterviewFormat;
  scheduledDate: string;
  scheduledTime: string;
  locationOrMode: string;
  actionUrl: string;
  reminderLeadTime: Interview['reminderLeadTime'];
  interviewerInfo: string;
  prepNotes: string;
  reminderEnabled: boolean;
}>;

export const interviewsApi = {
  list: (token?: string | null) =>
    apiRequest<{ interviews: Interview[] }>('/interviews', { token }),

  getStats: (token?: string | null) =>
    apiRequest<{ stats: InterviewStats }>('/interviews/stats', { token }),

  getById: (id: string, token?: string | null) =>
    apiRequest<{ interview: Interview }>(`/interviews/${encodeURIComponent(id)}`, {
      token,
    }),

  create: (payload: ScheduleInterviewPayload, token?: string | null) =>
    apiRequest<{ interview: Interview; application: import('../types/career').Application }>(
      '/interviews',
      {
        method: 'POST',
        token,
        body: payload,
      }
    ),

  update: (id: string, payload: UpdateInterviewPayload, token?: string | null) =>
    apiRequest<{ interview: Interview }>(`/interviews/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    }),

  remove: (id: string, token?: string | null) =>
    apiRequest<{ deletedId: string }>(`/interviews/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    }),

  reset: (token?: string | null) =>
    apiRequest<{ interviews: Interview[] }>('/interviews/reset', {
      method: 'POST',
      token,
    }),
};

