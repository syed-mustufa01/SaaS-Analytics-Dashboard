import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

/** Who did what. Written once, never changed or deleted by the application. */
export interface AuditLog {
  _id: Id;
  /** The organization it happened in. Null for platform-wide actions. */
  orgId: Id | null;
  actorId: Id | null;
  actorName: string;
  action: string;
  summary: string;
  targetType: string;
  targetId: string;
  ip: string;
  createdAt: Date;
}
const schema = new Schema<AuditLog>({
  orgId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null },
  actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  actorName: { type: String, required: true },
  action: { type: String, required: true },
  summary: { type: String, required: true, maxlength: 400 },
  targetType: { type: String, default: '' },
  targetId: { type: String, default: '' },
  ip: { type: String, default: '' },
  createdAt: { type: Date, required: true },
});
schema.index({ orgId: 1, createdAt: -1 });
schema.index({ createdAt: -1 });
schema.index({ actorId: 1, createdAt: -1 });
export const AuditLogModel = model<AuditLog>('AuditLog', schema);
