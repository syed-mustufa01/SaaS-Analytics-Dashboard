import { model, Schema } from 'mongoose';
import { ORG_ROLES, type OrgRole } from '../config/permissions.js';
import type { Id } from '../utils/ids.js';

export interface Invitation {
  _id: Id;
  orgId: Id;
  email: string;
  role: OrgRole;
  tokenHash: string;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: Id;
  invitedByName: string;
  expiresAt: Date;
  lastSentAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<Invitation>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: [...ORG_ROLES], required: true },
    tokenHash: { type: String, required: true },
    status: { type: String, enum: ['pending', 'accepted', 'revoked'], default: 'pending' },
    invitedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    invitedByName: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    lastSentAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'teaminvitations' },
);
schema.index({ tokenHash: 1 }, { unique: true });
/** One open invitation per address and organization. */
schema.index({ orgId: 1, email: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

export const InvitationModel = model<Invitation>('TeamInvitation', schema);
