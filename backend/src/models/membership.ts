import { model, Schema } from 'mongoose';
import { ORG_ROLES, type OrgRole } from '../config/permissions.js';
import type { Id } from '../utils/ids.js';

export interface Membership {
  _id: Id;
  orgId: Id;
  userId: Id;
  role: OrgRole;
  status: 'active' | 'suspended';
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<Membership>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: [...ORG_ROLES], required: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  },
  { timestamps: true, collection: 'organizationmembers' },
);
schema.index({ orgId: 1, userId: 1 }, { unique: true });
schema.index({ userId: 1 });

export const MembershipModel = model<Membership>('OrganizationMember', schema);
