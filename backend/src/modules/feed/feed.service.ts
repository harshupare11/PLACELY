import { ForbiddenError, NotFoundError } from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { ProfileActor } from '../users/users.types.js';
import type { FeedRepository } from './feed.repository.js';
import type {
  ActivityItemDto,
  NotificationItemDto,
  RecordActivityInput,
  RecordNotificationInput,
  WorkspaceFeedRecorder,
} from './feed.types.js';

export class FeedService implements WorkspaceFeedRecorder {
  constructor(
    private readonly repository: FeedRepository,
    private readonly logger: Logger
  ) {}

  private resolveTargetUserId(
    actor: ProfileActor,
    requestedUserId: number | undefined
  ): number {
    if (actor.kind === 'admin') {
      return requestedUserId ?? actor.targetUserId;
    }
    if (requestedUserId !== undefined && requestedUserId !== actor.userId) {
      throw new ForbiddenError('You do not have permission to access another user feed.');
    }
    return actor.userId;
  }

  public listActivities(actor: ProfileActor, requestedUserId?: number): ActivityItemDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listActivities(userId);
  }

  public listNotifications(
    actor: ProfileActor,
    requestedUserId?: number
  ): NotificationItemDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listNotifications(userId);
  }

  public markNotificationRead(
    actor: ProfileActor,
    notificationId: string,
    requestedUserId?: number
  ): NotificationItemDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    if (!this.repository.markNotificationRead(userId, notificationId)) {
      throw new NotFoundError('Notification not found.');
    }
    return this.repository.listNotifications(userId);
  }

  public markAllNotificationsRead(
    actor: ProfileActor,
    requestedUserId?: number
  ): NotificationItemDto[] {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    this.repository.markAllNotificationsRead(userId);
    return this.repository.listNotifications(userId);
  }

  public resetWorkspaceFeed(
    actor: ProfileActor,
    requestedUserId?: number
  ): { activities: ActivityItemDto[]; notifications: NotificationItemDto[] } {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    this.repository.resetWorkspaceFeed(userId);
    this.logger.info('Workspace feed reset', { userId });
    return {
      activities: this.repository.listActivities(userId),
      notifications: this.repository.listNotifications(userId),
    };
  }

  public recordActivity(userId: number, input: RecordActivityInput): void {
    this.repository.insertActivity(userId, input);
  }

  public recordNotification(userId: number, input: RecordNotificationInput): void {
    this.repository.insertNotification(userId, input);
  }
}

