import { model, Schema } from 'mongoose';
import { ORG_ROLES, type OrgRole, type Permission } from '../config/permissions.js';
import type { Id } from '../utils/ids.js';

/** Role definitions. orgId null holds the platform defaults; an organization can store its own version of a role. */
export interface Role {
  _id: Id;
  orgId: Id | null;
  key: OrgRole;
  permissions: Permission[];
}

const schema = new Schema<Role>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null },
    key: { type: String, enum: [...ORG_ROLES], required: true },
    permissions: { type: [String], default: [] },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, key: 1 }, { unique: true });

export const RoleModel = model<Role>('Role', schema);
