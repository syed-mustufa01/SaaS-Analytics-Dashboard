import { model, Schema } from 'mongoose';
import { ALL_FEATURES, type Feature } from '../config/entitlements.js';
import type { Id } from '../utils/ids.js';

/** A Tessaly plan that organizations subscribe to. */
export interface Plan {
  _id: Id;
  key: string;
  name: string;
  description: string;
  highlights: string[];
  currency: string;
  priceMonthly: number;
  priceAnnual: number;
  intervals: ('month' | 'year')[];
  features: Feature[];
  /** null means unlimited. */
  limits: { teamMembers: number | null; customers: number | null; products: number | null };
  trialDays: number;
  featured: boolean;
  sortOrder: number;
  status: 'active' | 'disabled' | 'archived';
  stripeProductId: string | null;
  stripePrices: { month: string | null; year: string | null };
  createdAt: Date;
  updatedAt: Date;
}

const limit = { type: Number, default: null, min: 0 };
const schema = new Schema<Plan>(
  {
    key: { type: String, required: true, lowercase: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: '', maxlength: 240 },
    highlights: { type: [String], default: [] },
    currency: { type: String, default: 'USD' },
    priceMonthly: { type: Number, required: true, min: 0 },
    priceAnnual: { type: Number, required: true, min: 0 },
    intervals: { type: [String], default: ['month', 'year'] },
    features: { type: [{ type: String, enum: ALL_FEATURES }], default: [] },
    limits: { teamMembers: limit, customers: limit, products: limit },
    trialDays: { type: Number, default: 0, min: 0, max: 90 },
    featured: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'disabled', 'archived'], default: 'active' },
    stripeProductId: { type: String, default: null },
    stripePrices: { month: { type: String, default: null }, year: { type: String, default: null } },
  },
  { timestamps: true, collection: 'subscriptionplans' },
);
schema.index({ key: 1 }, { unique: true });
schema.index({ status: 1, sortOrder: 1 });

export const PlanModel = model<Plan>('SubscriptionPlan', schema);
