import type { ResumeItem } from '../types/career';
import { apiRequest } from './apiClient';

export interface UploadResumePayload {
  fileName: string;
  targetRole?: string;
  fileSizeLabel?: string;
  dataUrl?: string;
}

export interface ResumeContent {
  id: string;
  fileName: string;
  dataUrl: string | null;
}

export const resumesApi = {
  list: (token?: string | null) =>
    apiRequest<{ resumes: ResumeItem[] }>('/resumes', { token }),

  getContent: (id: string, token?: string | null) =>
    apiRequest<{ resume: ResumeContent }>(`/resumes/${encodeURIComponent(id)}/content`, {
      token,
    }),

  upload: (payload: UploadResumePayload, token?: string | null) =>
    apiRequest<{ resume: ResumeItem }>('/resumes', {
      method: 'POST',
      token,
      body: payload,
    }),

  promotePrimary: (id: string, token?: string | null) =>
    apiRequest<{ resumes: ResumeItem[] }>(`/resumes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: { isPrimary: true },
    }),

  updateTargetRole: (id: string, targetRole: string, token?: string | null) =>
    apiRequest<{ resumes: ResumeItem[] }>(`/resumes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: { targetRole },
    }),

  remove: (id: string, token?: string | null) =>
    apiRequest<{ resumes: ResumeItem[] }>(`/resumes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    }),

  reset: (token?: string | null) =>
    apiRequest<{ resumes: ResumeItem[] }>('/resumes/reset', {
      method: 'POST',
      token,
    }),
};

