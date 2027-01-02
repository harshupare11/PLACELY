
import { model, Schema } from 'mongoose';

export interface NotificationRecord {
  _id: string;
  userId: number;
  title: string;
  detail: string;
  timeLabel: string;
  read: boolean;
  targetTab: string;
  targetAppId: string | null;
  createdAt: string;
}

const notificationSchema = new Schema<NotificationRecord>(
  {
    _id: { type: String, required: true },

    userId: { type: Number, required: true },

    title: { type: String, required: true },

    detail: { type: String, required: false, default: '' },

    timeLabel: {
      type: String,
      required: true,
      default: 'Just now',
    },

    read: {
      type: Boolean,
      required: true,
      default: false,
    },

    targetTab: {
      type: String,
      required: false,
      default: '',
    },

    targetAppId: {
      type: String,
      default: null,
    },

    createdAt: { type: String, required: true },
  },
  {
    collection: 'notifications',
    versionKey: false,
    timestamps: false,
  }
);

// User-specific notification listing.
notificationSchema.index({
  userId: 1,
  createdAt: -1,
});

// Efficient filtering of unread notifications.
notificationSchema.index({
  userId: 1,
  read: 1,
});

export const NotificationModel = model<NotificationRecord>(
  'Notification',
  notificationSchema
);
