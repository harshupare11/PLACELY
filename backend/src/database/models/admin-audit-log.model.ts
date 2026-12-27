
import { model, Schema } from 'mongoose';

export interface AdminAuditLogRecord {
  _id: string;
  actor: string;
  action: string;
  detail: string;
  createdAt: string;
}

const adminAuditLogSchema = new Schema<AdminAuditLogRecord>(
  {
    _id: { type: String, required: true },
    actor: { type: String, required: true },
    action: { type: String, required: true },
    detail: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  {
    collection: 'admin_audit_logs',
    versionKey: false,
    timestamps: false,
  }
);

adminAuditLogSchema.index({ createdAt: -1 });

export const AdminAuditLogModel = model<AdminAuditLogRecord>(
  'AdminAuditLog',
  adminAuditLogSchema
);
