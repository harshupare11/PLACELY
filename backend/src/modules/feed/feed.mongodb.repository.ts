import crypto from 'node:crypto';
import { ActivityModel } from '../../database/models/activity.model.js';
import { NotificationModel } from '../../database/models/notification.model.js';
import type {
  ActivityItemDto,
  NotificationItemDto,
  RecordActivityInput,
  RecordNotificationInput,
} from './feed.types.js';

const ACTIVITY_RETENTION_LIMIT = 50;
const NOTIFICATION_RETENTION_LIMIT = 50;

function mapActivity(doc: {
  _id: string;
  type: ActivityItemDto['type'];
  prefixText: string;
  highlightText: string;
  suffixText: string;
  timestampLabel: string;
  createdAt: string;
}): ActivityItemDto {
  return {
    id: doc._id,
    type: doc.type,
    prefixText: doc.prefixText,
    highlightText: doc.highlightText,
    suffixText: doc.suffixText,
    timestampLabel: doc.timestampLabel,
    createdAt: doc.createdAt,
  };
}

function mapNotification(doc: {
  _id: string;
  title: string;
  detail: string;
  timeLabel: string;
  read: boolean;
  targetTab: string;
  targetAppId: string | null;
  createdAt: string;
}): NotificationItemDto {
  return {
    id: doc._id,
    title: doc.title,
    detail: doc.detail,
    timeLabel: doc.timeLabel,
    read: doc.read,
    targetTab: doc.targetTab,
    ...(doc.targetAppId ? { targetAppId: doc.targetAppId } : {}),
    createdAt: doc.createdAt,
  };
}

export class FeedMongoRepository {
  public async listActivities(
    userId: number,
    limit = 20
  ): Promise<ActivityItemDto[]> {
    const docs = await ActivityModel.find({ userId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    return docs.map(mapActivity);
  }

  public async insertActivity(
    userId: number,
    input: RecordActivityInput
  ): Promise<ActivityItemDto> {
    const id = `act-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const created = await ActivityModel.create({
      _id: id,
      userId,
      type: input.type,
      prefixText: input.prefixText,
      highlightText: input.highlightText ?? '',
      suffixText: input.suffixText ?? '',
      timestampLabel: 'Just now',
      createdAt: now,
    });

    const total = await ActivityModel.countDocuments({ userId });
    if (total > ACTIVITY_RETENTION_LIMIT) {
      const oldest = await ActivityModel.find({ userId })
        .sort({ createdAt: 1, _id: 1 })
        .limit(total - ACTIVITY_RETENTION_LIMIT)
        .select({ _id: 1 })
        .lean<Array<{ _id: string }>>();

      if (oldest.length > 0) {
        await ActivityModel.deleteMany({
          _id: { $in: oldest.map((entry) => entry._id) },
        });
      }
    }

    return mapActivity(created.toObject());
  }

  public async listNotifications(
    userId: number,
    limit = 30
  ): Promise<NotificationItemDto[]> {
    const docs = await NotificationModel.find({ userId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    return docs.map(mapNotification);
  }

  public async insertNotification(
    userId: number,
    input: RecordNotificationInput
  ): Promise<NotificationItemDto> {
    const id = `notif-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const created = await NotificationModel.create({
      _id: id,
      userId,
      title: input.title,
      detail: input.detail ?? '',
      timeLabel: input.timeLabel ?? 'Just now',
      read: false,
      targetTab: input.targetTab ?? '',
      targetAppId: input.targetAppId ?? null,
      createdAt: now,
    });

    const total = await NotificationModel.countDocuments({ userId });
    if (total > NOTIFICATION_RETENTION_LIMIT) {
      const oldest = await NotificationModel.find({ userId })
        .sort({ createdAt: 1, _id: 1 })
        .limit(total - NOTIFICATION_RETENTION_LIMIT)
        .select({ _id: 1 })
        .lean<Array<{ _id: string }>>();

      if (oldest.length > 0) {
        await NotificationModel.deleteMany({
          _id: { $in: oldest.map((entry) => entry._id) },
        });
      }
    }

    return mapNotification(created.toObject());
  }

  public async markNotificationRead(
    userId: number,
    notificationId: string
  ): Promise<boolean> {
    const res = await NotificationModel.updateOne(
      { _id: notificationId, userId },
      { $set: { read: true } }
    );
    return res.matchedCount > 0;
  }

  public async markAllNotificationsRead(userId: number): Promise<void> {
    await NotificationModel.updateMany({ userId }, { $set: { read: true } });
  }

  public async resetWorkspaceFeed(userId: number): Promise<void> {
    await Promise.all([
      ActivityModel.deleteMany({ userId }),
      NotificationModel.deleteMany({ userId }),
    ]);

    if (userId === 1) {
      await ActivityModel.insertMany([
        {
          _id: 'act-1',
          userId: 1,
          type: 'offer',
          prefixText: 'Received job offer from ',
          highlightText: 'Stellar Technologies',
          suffixText: '.',
          timestampLabel: '2 hours ago',
          createdAt: '2026-12-17T10:00:00.000Z',
        },
        {
          _id: 'act-2',
          userId: 1,
          type: 'interview',
          prefixText: 'Scheduled interview for ',
          highlightText: 'TechCorp Global',
          suffixText: '.',
          timestampLabel: 'Yesterday',
          createdAt: '2026-12-16T10:00:00.000Z',
        },
        {
          _id: 'act-3',
          userId: 1,
          type: 'applied',
          prefixText: 'Applied to ',
          highlightText: 'Apex Innovations',
          suffixText: ' as Full Stack Lead.',
          timestampLabel: '3 days ago',
          createdAt: '2026-12-14T10:00:00.000Z',
        },
        {
          _id: 'act-4',
          userId: 1,
          type: 'resume',
          prefixText: 'Updated master resume v4.2 with cloud certs.',
          highlightText: '',
          suffixText: '',
          timestampLabel: '4 days ago',
          createdAt: '2026-12-13T10:00:00.000Z',
        },
      ]);

      await NotificationModel.insertMany([
        {
          _id: 'notif-1',
          userId: 1,
          title: 'Interview today at 2:30 PM',
          detail: 'TechCorp Global — Technical Round with David Chen',
          timeLabel: '2h 15m away',
          read: false,
          targetTab: 'interviews',
          targetAppId: null,
          createdAt: '2026-12-17T10:00:00.000Z',
        },
        {
          _id: 'notif-2',
          userId: 1,
          title: 'Offer received from Stellar Technologies',
          detail: 'Staff UI Engineer offer packet is ready for review.',
          timeLabel: '2 hours ago',
          read: false,
          targetTab: 'application-details',
          targetAppId: 'app-7',
          createdAt: '2026-12-17T10:00:00.000Z',
        },
        {
          _id: 'notif-3',
          userId: 1,
          title: 'Portfolio Review tomorrow at 10:00 AM',
          detail: 'Nexus Labs — Product UI Designer',
          timeLabel: 'In 1 day',
          read: true,
          targetTab: 'interviews',
          targetAppId: null,
          createdAt: '2026-12-16T10:00:00.000Z',
        },
      ]);
    }
  }
}
