import type {
  AdminManagedUser,
  AuthUser,
  EducationItem,
  SkillGroup,
  SupportRequestItem,
  SupportRequestStatus,
  UserSettings,
} from '../types/career';
import { apiRequest } from './apiClient';

export interface UserProfileResponse {
  user: AuthUser;
  settings: UserSettings;
  education: EducationItem[];
  skillGroups: SkillGroup[];
  hasPassword: boolean;
}

export interface UserAuthResponse {
  token: string;
  user: AuthUser;
  profile: UserProfileResponse;
}

export interface UserMeResponse extends UserProfileResponse {
  supportRequests: SupportRequestItem[];
}

export interface ChangePasswordResponse {
  ok: true;
  hasPassword: boolean;
  token?: string;
}

export const profileApi = {
  getProfile: (token?: string | null) =>
    apiRequest<UserProfileResponse>('/profile', { token }),

  updateProfile: (partial: Partial<UserSettings>, token?: string | null) =>
    apiRequest<{ user: AuthUser; settings: UserSettings; hasPassword: boolean }>('/profile', {
      method: 'PATCH',
      token,
      body: partial,
    }),

  addEducation: (item: Omit<EducationItem, 'id'>, token?: string | null) =>
    apiRequest<{ item: EducationItem; education: EducationItem[] }>('/profile/education', {
      method: 'POST',
      token,
      body: item,
    }),

  updateEducation: (
    id: string,
    partial: Partial<Omit<EducationItem, 'id'>>,
    token?: string | null
  ) =>
    apiRequest<{ item: EducationItem; education: EducationItem[] }>(
      `/profile/education/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        token,
        body: partial,
      }
    ),

  deleteEducation: (id: string, token?: string | null) =>
    apiRequest<{ education: EducationItem[] }>(
      `/profile/education/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        token,
      }
    ),

  replaceSkillGroups: (skillGroups: SkillGroup[], token?: string | null) =>
    apiRequest<{ skillGroups: SkillGroup[] }>('/profile/skills', {
      method: 'PUT',
      token,
      body: { skillGroups },
    }),

  listSupportRequests: (token?: string | null, scope?: 'all') =>
    apiRequest<{ supportRequests: SupportRequestItem[] }>(
      scope === 'all' ? '/profile/support-requests?scope=all' : '/profile/support-requests',
      { token }
    ),

  createSupportRequest: (
    payload: { email?: string; message: string },
    token?: string | null
  ) =>
    apiRequest<{ supportRequest: SupportRequestItem }>('/profile/support-requests', {
      method: 'POST',
      token,
      body: payload,
    }),

  updateSupportRequestStatus: (
    id: string,
    status: SupportRequestStatus,
    token: string
  ) =>
    apiRequest<{ supportRequest: SupportRequestItem }>(
      `/profile/support-requests/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        token,
        body: { status },
      }
    ),

  resetProfile: (token?: string | null) =>
    apiRequest<UserProfileResponse>('/profile/reset', {
      method: 'POST',
      token,
    }),

  registerUser: (payload: {
    name: string;
    email: string;
    password: string;
    headline?: string;
    location?: string;
  }) =>
    apiRequest<UserAuthResponse>('/users/register', {
      method: 'POST',
      body: payload,
    }),

  loginUser: (payload: { email: string; password: string }) =>
    apiRequest<UserAuthResponse>('/users/login', {
      method: 'POST',
      body: payload,
    }),

  logoutUser: (token: string) =>
    apiRequest<{ ok: true }>('/users/logout', {
      method: 'POST',
      token,
    }),

  getMe: (token: string) =>
    apiRequest<UserMeResponse>('/users/me', {
      method: 'GET',
      token,
    }),

  changePassword: (
    payload: { currentPassword?: string; newPassword: string },
    token?: string | null
  ) =>
    apiRequest<ChangePasswordResponse>('/users/change-password', {
      method: 'POST',
      token,
      body: payload,
    }),

  listUsers: (token: string) =>
    apiRequest<{ users: AdminManagedUser[] }>('/users', {
      method: 'GET',
      token,
    }),
};
