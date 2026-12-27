
import { model, Schema } from 'mongoose';

export interface UserLoginAttemptRecord {
  _id: string;
  failureCount: number;
  resetAt: number;
}

const userLoginAttemptSchema = new Schema<UserLoginAttemptRecord>(
  {
    _id: { type: String, required: true },
    failureCount: { type: Number, required: true, min: 0 },
    resetAt: { type: Number, required: true },
  },
  {
    collection: 'user_login_attempts',
    versionKey: false,
    timestamps: false,
  }
);

userLoginAttemptSchema.index({ resetAt: 1 });

export const UserLoginAttemptModel = model<UserLoginAttemptRecord>(
  'UserLoginAttempt',
  userLoginAttemptSchema
);
