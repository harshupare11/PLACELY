
import { model, Schema } from 'mongoose';

export interface AdminAccountMongoRecord {
  _id: number;
  email: string;
  passwordHash: string;
  salt: string;
  claimedAt: string;
  updatedAt: string;
}

const adminAccountSchema = new Schema<AdminAccountMongoRecord>(
  {
    _id: { type: Number, required: true },
    email: { type: String, required: true },
    passwordHash: { type: String, required: true },
    salt: { type: String, required: true },
    claimedAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  {
    collection: 'admin_accounts',
    versionKey: false,
    timestamps: false,
  }
);

adminAccountSchema.index({ email: 1 }, { unique: true });

export const AdminAccountModel = model<AdminAccountMongoRecord>(
  'AdminAccount',
  adminAccountSchema
);
