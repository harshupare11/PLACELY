import type {
  Application,
  ApplicationNote,
  ApplicationStatus,
  ChecklistItem,
} from '../types/career';
import { apiRequest } from './apiClient';

export type ApplicationSortOption = 'recent' | 'company' | 'followup' | 'status';

export interface PipelineStats {
  total: number;
  statusCounts: Record<ApplicationStatus, number>;
  respondedCount: number;
  responseRate: number;
}

export interface ListApplicationsParams {
  status?: ApplicationStatus | 'All';
  q?: string;
  sort?: ApplicationSortOption;
  page?: number;
  limit?: number;
}

export interface ListApplicationsResponse {
  applications: Application[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats: PipelineStats;
}

export const applicationsApi = {
  list: (params: ListApplicationsParams = {}, token?: string | null) => {
    const search = new URLSearchParams();
    if (params.status && params.status !== 'All') search.set('status', params.status);
    if (params.q && params.q.trim()) search.set('q', params.q.trim());
    if (params.sort) search.set('sort', params.sort);
    if (params.page !== undefined) search.set('page', String(params.page));
    if (params.limit !== undefined) search.set('limit', String(params.limit));

    const qs = search.toString();
    return apiRequest<ListApplicationsResponse>(qs ? `/applications?${qs}` : '/applications', {
      token,
    });
  },

  getStats: (token?: string | null) =>
    apiRequest<{ stats: PipelineStats }>('/applications/stats', { token }),

  getById: (id: string, token?: string | null) =>
    apiRequest<{ application: Application }>(`/applications/${encodeURIComponent(id)}`, {
      token,
    }),

  create: (
    payload: Omit<Application, 'id' | 'notesList' | 'timeline' | 'checklist'>,
    token?: string | null
  ) =>
    apiRequest<{ application: Application }>('/applications', {
      method: 'POST',
      token,
      body: payload,
    }),

  update: (
    id: string,
    payload: Partial<Omit<Application, 'id' | 'notesList' | 'timeline' | 'checklist'>>,
    token?: string | null
  ) =>
    apiRequest<{ application: Application }>(`/applications/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    }),

  updateStatus: (
    id: string,
    status: ApplicationStatus,
    note?: string,
    token?: string | null
  ) =>
    apiRequest<{ application: Application }>(
      `/applications/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        token,
        body: { status, ...(note?.trim() ? { note: note.trim() } : {}) },
      }
    ),

  remove: (id: string, token?: string | null) =>
    apiRequest<{ deletedId: string }>(`/applications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    }),

  addNote: (appId: string, text: string, token?: string | null) =>
    apiRequest<{ note: ApplicationNote; application: Application }>(
      `/applications/${encodeURIComponent(appId)}/notes`,
      {
        method: 'POST',
        token,
        body: { text },
      }
    ),

  deleteNote: (appId: string, noteId: string, token?: string | null) =>
    apiRequest<{ application: Application }>(
      `/applications/${encodeURIComponent(appId)}/notes/${encodeURIComponent(noteId)}`,
      {
        method: 'DELETE',
        token,
      }
    ),

  addChecklistItem: (appId: string, text: string, token?: string | null) =>
    apiRequest<{ item: ChecklistItem; application: Application }>(
      `/applications/${encodeURIComponent(appId)}/checklist`,
      {
        method: 'POST',
        token,
        body: { text },
      }
    ),

  updateChecklistItem: (
    appId: string,
    itemId: string,
    partial: { completed?: boolean; text?: string },
    token?: string | null
  ) =>
    apiRequest<{ item: ChecklistItem; application: Application }>(
      `/applications/${encodeURIComponent(appId)}/checklist/${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        token,
        body: partial,
      }
    ),

  deleteChecklistItem: (appId: string, itemId: string, token?: string | null) =>
    apiRequest<{ application: Application }>(
      `/applications/${encodeURIComponent(appId)}/checklist/${encodeURIComponent(itemId)}`,
      {
        method: 'DELETE',
        token,
      }
    ),

  reset: (token?: string | null) =>
    apiRequest<{ applications: Application[] }>('/applications/reset', {
      method: 'POST',
      token,
    }),
};
