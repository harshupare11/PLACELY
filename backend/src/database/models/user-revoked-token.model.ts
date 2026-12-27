
import { model, Schema } from 'mongoose';

export interface UserRevokedTokenRecord {
  _id: string;
  expiresAt: number;
}

const userRevokedTokenSchema = new Schema<UserRevokedTokenRecord>(
  {
    _id: { type: String, required: true },
    expiresAt: { type: Number, required: true },
  },
  {
    collection: 'user_revoked_tokens',
    versionKey: false,
    timestamps: false,
  }
);

userRevokedTokenSchema.index({ expiresAt: 1 });

export const UserRevokedTokenModel = model<UserRevokedTokenRecord>(
  'UserRevokedToken',
  userRevokedTokenSchema
);
