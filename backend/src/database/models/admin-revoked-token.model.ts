
import { model, Schema } from 'mongoose';

export interface AdminRevokedTokenRecord {
  _id: string;
  expiresAt: number;
}

const adminRevokedTokenSchema = new Schema<AdminRevokedTokenRecord>(
  {
    _id: { type: String, required: true },
    expiresAt: { type: Number, required: true },
  },
  {
    collection: 'admin_revoked_tokens',
    versionKey: false,
    timestamps: false,
  }
);

adminRevokedTokenSchema.index({ expiresAt: 1 });

export const AdminRevokedTokenModel = model<AdminRevokedTokenRecord>(
  'AdminRevokedToken',
  adminRevokedTokenSchema
);
