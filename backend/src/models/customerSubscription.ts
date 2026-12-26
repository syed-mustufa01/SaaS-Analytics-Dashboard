import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

export const SUBSCRIPTION_STATUSES = ['trialing', 'active', 'past_due', 'canceled'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
/** Statuses that count towards MRR. A trial pays nothing yet; a late payer is still a subscriber. */
export const PAYING_STATUSES: SubscriptionStatus[] = ['active', 'past_due'];

/** A customer of the organization subscribing to one of the organization's recurring products. */
export interface CustomerSubscription {
  _id: Id;
  orgId: Id;
  customerId: Id;
  productId: Id;
  planName: string;
  interval: 'month' | 'year';
  /** Price per period. */
  amount: number;
  /** Price normalized to a month. Zero during a trial and after cancellation. */
  mrr: number;
  status: SubscriptionStatus;
  startedAt: Date;
  trialEndsAt: Date | null;
  /** When the customer first counted as paying. */
  activatedAt: Date | null;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  canceledAt: Date | null;
  cancelReason: string;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<CustomerSubscription>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    planName: { type: String, required: true },
    interval: { type: String, enum: ['month', 'year'], required: true },
    amount: { type: Number, required: true, min: 0 },
    mrr: { type: Number, required: true, min: 0 },
    status: { type: String, enum: [...SUBSCRIPTION_STATUSES], required: true },
    startedAt: { type: Date, required: true },
    trialEndsAt: { type: Date, default: null },
    activatedAt: { type: Date, default: null },
    currentPeriodStart: { type: Date, required: true },
    currentPeriodEnd: { type: Date, required: true },
    canceledAt: { type: Date, default: null },
    cancelReason: { type: String, default: '', maxlength: 300 },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, status: 1 });
schema.index({ orgId: 1, customerId: 1 });
schema.index({ orgId: 1, startedAt: -1 });
schema.index({ status: 1, currentPeriodEnd: 1 });

export const CustomerSubscriptionModel = model<CustomerSubscription>('CustomerSubscription', schema);

export const MRR_EVENT_TYPES = ['new', 'expansion', 'contraction', 'churn', 'reactivation'] as const;
/** Every change of recurring revenue. Adding up the deltas until a moment gives the MRR at that moment. */
export interface MrrEvent {
  _id: Id;
  orgId: Id;
  subscriptionId: Id;
  customerId: Id;
  productId: Id;
  type: (typeof MRR_EVENT_TYPES)[number];
  delta: number;
  at: Date;
}
const events = new Schema<MrrEvent>({
  orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
  subscriptionId: { type: Schema.Types.ObjectId, ref: 'CustomerSubscription', required: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
  type: { type: String, enum: [...MRR_EVENT_TYPES], required: true },
  delta: { type: Number, required: true },
  at: { type: Date, required: true },
});
events.index({ orgId: 1, at: 1 });
events.index({ subscriptionId: 1 });
export const MrrEventModel = model<MrrEvent>('MrrEvent', events);
