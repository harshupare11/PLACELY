import { ForbiddenError, NotFoundError } from '../../common/errors.js';
import type { Logger } from '../../common/logger.js';
import type { ProfileActor } from '../users/users.types.js';
import type { FeedMongoRepository } from './feed.mongodb.repository.js';
import type {
  ActivityItemDto,
  NotificationItemDto,
  RecordActivityInput,
  RecordNotificationInput,
  WorkspaceFeedRecorder,
} from './feed.types.js';

export class FeedService implements WorkspaceFeedRecorder {
  constructor(
    private readonly repository: FeedMongoRepository,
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

  public async listActivities(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<ActivityItemDto[]> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listActivities(userId);
  }

  public async listNotifications(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<NotificationItemDto[]> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    return this.repository.listNotifications(userId);
  }

  public async markNotificationRead(
    actor: ProfileActor,
    notificationId: string,
    requestedUserId?: number
  ): Promise<NotificationItemDto[]> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    const updated = await this.repository.markNotificationRead(userId, notificationId);
    if (!updated) {
      throw new NotFoundError('Notification not found.');
    }
    return this.repository.listNotifications(userId);
  }

  public async markAllNotificationsRead(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<NotificationItemDto[]> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    await this.repository.markAllNotificationsRead(userId);
    return this.repository.listNotifications(userId);
  }

  public async resetWorkspaceFeed(
    actor: ProfileActor,
    requestedUserId?: number
  ): Promise<{ activities: ActivityItemDto[]; notifications: NotificationItemDto[] }> {
    const userId = this.resolveTargetUserId(actor, requestedUserId);
    await this.repository.resetWorkspaceFeed(userId);
    this.logger.info('Workspace feed reset', { userId });
    const [activities, notifications] = await Promise.all([
      this.repository.listActivities(userId),
      this.repository.listNotifications(userId),
    ]);
    return { activities, notifications };
  }

  public async recordActivity(userId: number, input: RecordActivityInput): Promise<void> {
    await this.repository.insertActivity(userId, input);
  }

  public async recordNotification(
    userId: number,
    input: RecordNotificationInput
  ): Promise<void> {
    await this.repository.insertNotification(userId, input);
  }
}
