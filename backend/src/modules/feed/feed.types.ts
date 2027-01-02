export type ActivityType = 'offer' | 'interview' | 'applied' | 'resume' | 'status';

export interface ActivityItemDto {
  id: string;
  type: ActivityType;
  prefixText: string;
  highlightText: string;
  suffixText: string;
  timestampLabel: string;
  createdAt: string;
}

export interface NotificationItemDto {
  id: string;
  title: string;
  detail: string;
  timeLabel: string;
  read: boolean;
  targetTab: string;
  targetAppId?: string;
  createdAt: string;
}

export interface RecordActivityInput {
  type: ActivityType;
  prefixText: string;
  highlightText?: string;
  suffixText?: string;
}

export interface RecordNotificationInput {
  title: string;
  detail?: string;
  timeLabel?: string;
  targetTab?: string;
  targetAppId?: string;
}

/**
 * Cross-module recorder contract consumed by the applications, interviews,
 * and resumes services to persist workspace activity & notification events.
 */
export interface WorkspaceFeedRecorder {
  recordActivity(userId: number, input: RecordActivityInput): Promise<void>;
  recordNotification(userId: number, input: RecordNotificationInput): Promise<void>;
}
