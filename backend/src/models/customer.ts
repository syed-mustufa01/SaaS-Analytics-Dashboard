import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

export const CUSTOMER_STATUSES = ['active', 'inactive', 'trial', 'churned', 'suspended'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export interface CustomerNote {
  _id: Id;
  body: string;
  authorName: string;
  createdAt: Date;
}
export interface Customer {
  _id: Id;
  orgId: Id;
  name: string;
  email: string;
  company: string;
  country: string;
  status: CustomerStatus;
  registeredAt: Date;
  lastActivityAt: Date;
  notes: CustomerNote[];
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<Customer>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    company: { type: String, default: '', maxlength: 120 },
    country: { type: String, required: true, match: /^[A-Z]{2}$/ },
    status: { type: String, enum: [...CUSTOMER_STATUSES], default: 'active' },
    registeredAt: { type: Date, required: true },
    lastActivityAt: { type: Date, required: true },
    notes: {
      type: [{ body: { type: String, required: true, maxlength: 2000 }, authorName: { type: String, required: true }, createdAt: { type: Date, required: true } }],
      default: [],
    },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, email: 1 }, { unique: true });
schema.index({ orgId: 1, archivedAt: 1, registeredAt: -1 });
schema.index({ orgId: 1, archivedAt: 1, status: 1 });
schema.index({ orgId: 1, name: 1 });

export const CustomerModel = model<Customer>('Customer', schema);
