
import { model, Schema } from 'mongoose';

export type SupportRequestStatus =
  | 'open'
  | 'in_progress'
  | 'resolved';

export interface SupportRequestRecord {
  _id: string;
  userId: number;
  email: string;
  message: string;
  status: SupportRequestStatus;
  createdAt: string;
  updatedAt: string;
}

const supportRequestSchema = new Schema<SupportRequestRecord>(
  {
    _id: { type: String, required: true },
    userId: { type: Number, required: true },
    email: { type: String, required: true },
    message: { type: String, required: true },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'resolved'],
      default: 'open',
      required: true,
    },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  {
    collection: 'support_requests',
    versionKey: false,
    timestamps: false,
  }
);

supportRequestSchema.index({ userId: 1, createdAt: -1 });

export const SupportRequestModel = model<SupportRequestRecord>(
  'SupportRequest',
  supportRequestSchema
);
