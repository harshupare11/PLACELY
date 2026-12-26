import type { InterviewRoundType } from '../types/career';
import { apiRequest } from './apiClient';

export interface AiStatus {
  enabled: boolean;
  model: string;
}

export interface AiPrepPayload {
  applicationId?: string;
  interviewId?: string;
  roundType?: InterviewRoundType;
  focus?: string;
}

export interface AiPrepResult {
  notes: string;
  questions: string[];
  source: 'gemini';
}

export const aiApi = {
  getStatus: (token?: string | null) =>
    apiRequest<{ ai: AiStatus }>('/ai/status', { token }),

  generateInterviewPrep: (payload: AiPrepPayload, token?: string | null) =>
    apiRequest<{ prep: AiPrepResult }>('/ai/interview-prep', {
      method: 'POST',
      token,
      body: payload,
    }),
};

