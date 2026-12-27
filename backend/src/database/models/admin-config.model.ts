
import { model, Schema } from 'mongoose';

export interface AdminConfigRecord {
  _id: number;
  requireLoginOnLaunch: boolean;
  accountTierOverride: string;
  systemAnnouncement: string;
  updatedAt: string;
}

const adminConfigSchema = new Schema<AdminConfigRecord>(
  {
    _id: { type: Number, required: true },
    requireLoginOnLaunch: {
      type: Boolean,
      required: true,
      default: false,
    },
    accountTierOverride: {
      type: String,
      required: true,
      default: 'Pro Account',
    },
    systemAnnouncement: {
      type: String,
      required: true,
      default: '',
    },
    updatedAt: { type: String, required: true },
  },
  {
    collection: 'admin_configs',
    versionKey: false,
    timestamps: false,
  }
);

export const AdminConfigModel = model<AdminConfigRecord>(
  'AdminConfig',
  adminConfigSchema
);
