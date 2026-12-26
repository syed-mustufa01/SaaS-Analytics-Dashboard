import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

export interface Organization {
  _id: Id;
  name: string;
  slug: string;
  logo: string | null;
  industry: string;
  website: string;
  country: string;
  status: 'active' | 'suspended';
  stripeCustomerId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<Organization>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true },
    logo: { type: String, default: null },
    industry: { type: String, default: '', maxlength: 80 },
    website: { type: String, default: '', maxlength: 200 },
    country: { type: String, default: 'US', match: /^[A-Z]{2}$/ },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    stripeCustomerId: { type: String, default: null },
  },
  { timestamps: true },
);
schema.index({ slug: 1 }, { unique: true });
schema.index({ stripeCustomerId: 1 }, { unique: true, partialFilterExpression: { stripeCustomerId: { $type: 'string' } } });
schema.index({ createdAt: -1 });

export const OrganizationModel = model<Organization>('Organization', schema);
