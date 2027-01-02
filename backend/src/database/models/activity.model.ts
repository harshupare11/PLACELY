
import { model, Schema } from 'mongoose';

export type ActivityType =
  | 'offer'
  | 'interview'
  | 'applied'
  | 'resume'
  | 'status';

export interface ActivityRecord {
  _id: string;
  userId: number;
  type: ActivityType;
  prefixText: string;
  highlightText: string;
  suffixText: string;
  timestampLabel: string;
  createdAt: string;
}

const activitySchema = new Schema<ActivityRecord>(
  {
    _id: { type: String, required: true },

    userId: { type: Number, required: true },

    type: {
      type: String,
      required: true,
      enum: ['offer', 'interview', 'applied', 'resume', 'status'],
    },

    prefixText: { type: String, required: false, default: '' },
    highlightText: { type: String, required: false, default: '' },
    suffixText: { type: String, required: false, default: '' },

    timestampLabel: {
      type: String,
      required: true,
      default: 'Just now',
    },

    createdAt: { type: String, required: true },
  },
  {
    collection: 'activities',
    versionKey: false,
    timestamps: false,
  }
);

activitySchema.index({
  userId: 1,
  createdAt: -1,
});

export const ActivityModel = model<ActivityRecord>(
  'Activity',
  activitySchema
);
