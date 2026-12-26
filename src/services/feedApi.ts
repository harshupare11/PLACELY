import type { ActivityItem, NotificationItem } from '../types/career';
import { apiRequest } from './apiClient';

export interface FeedResetResponse {
  activities: ActivityItem[];
  notifications: NotificationItem[];
}

export const feedApi = {
  listActivities: (token?: string | null) =>
    apiRequest<{ activities: ActivityItem[] }>('/feed/activities', { token }),

  listNotifications: (token?: string | null) =>
    apiRequest<{ notifications: NotificationItem[] }>('/feed/notifications', { token }),

  markNotificationRead: (id: string, token?: string | null) =>
    apiRequest<{ notifications: NotificationItem[] }>(
      `/feed/notifications/${encodeURIComponent(id)}/read`,
      {
        method: 'PATCH',
        token,
      }
    ),

  markAllNotificationsRead: (token?: string | null) =>
    apiRequest<{ notifications: NotificationItem[] }>('/feed/notifications/read-all', {
      method: 'POST',
      token,
    }),

  resetFeed: (token?: string | null) =>
    apiRequest<FeedResetResponse>('/feed/activities/reset', {
      method: 'POST',
      token,
    }),
};

