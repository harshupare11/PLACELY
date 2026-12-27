
import { model, Schema } from 'mongoose';

export interface AdminLoginAttemptRecord {
  _id: string;
  failureCount: number;
  resetAt: number;
}

const adminLoginAttemptSchema = new Schema<AdminLoginAttemptRecord>(
  {
    _id: { type: String, required: true },
    failureCount: { type: Number, required: true, min: 0 },
    resetAt: { type: Number, required: true },
  },
  {
    collection: 'admin_login_attempts',
    versionKey: false,
    timestamps: false,
  }
);

adminLoginAttemptSchema.index({ resetAt: 1 });

export const AdminLoginAttemptModel = model<AdminLoginAttemptRecord>(
  'AdminLoginAttempt',
  adminLoginAttemptSchema
);
