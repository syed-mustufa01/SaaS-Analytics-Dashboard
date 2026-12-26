import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';
import type { SubscriptionStatus } from './customerSubscription.js';

/** What an organization pays for Tessaly. Kept apart from the organization's own sales on purpose. */
export interface PlatformSubscription {
  _id: Id;
  orgId: Id;
  planId: Id;
  interval: 'month' | 'year';
  amount: number;
  status: SubscriptionStatus;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  trialEndsAt: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
  /** Empty for the trial that starts with registration, before any payment details exist. */
  stripeSubscriptionId: string | null;
  /** Time of the newest Stripe event applied. Older events that arrive late are skipped. */
  syncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
const subscription = new Schema<PlatformSubscription>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    planId: { type: Schema.Types.ObjectId, ref: 'SubscriptionPlan', required: true },
    interval: { type: String, enum: ['month', 'year'], required: true },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['trialing', 'active', 'past_due', 'canceled'], required: true },
    currentPeriodStart: { type: Date, required: true },
    currentPeriodEnd: { type: Date, required: true },
    trialEndsAt: { type: Date, default: null },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    canceledAt: { type: Date, default: null },
    stripeSubscriptionId: { type: String, default: null },
    syncedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
/** At most one running subscription per organization; canceled ones stay as history. */
subscription.index({ orgId: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['trialing', 'active', 'past_due'] } }, name: 'one_running_per_org' });
subscription.index({ orgId: 1, createdAt: -1 });
subscription.index({ stripeSubscriptionId: 1 }, { unique: true, partialFilterExpression: { stripeSubscriptionId: { $type: 'string' } } });
subscription.index({ status: 1 });
export const PlatformSubscriptionModel = model<PlatformSubscription>('PlatformSubscription', subscription);

export interface Invoice {
  _id: Id;
  orgId: Id;
  number: string;
  description: string;
  currency: string;
  amountDue: number;
  amountPaid: number;
  status: 'open' | 'paid' | 'void' | 'uncollectible';
  periodStart: Date;
  periodEnd: Date;
  issuedAt: Date;
  paidAt: Date | null;
  stripeInvoiceId: string | null;
  hostedUrl: string | null;
  pdfUrl: string | null;
}
const invoice = new Schema<Invoice>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    number: { type: String, required: true },
    description: { type: String, default: '' },
    currency: { type: String, default: 'USD' },
    amountDue: { type: Number, required: true, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['open', 'paid', 'void', 'uncollectible'], required: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    issuedAt: { type: Date, required: true },
    paidAt: { type: Date, default: null },
    stripeInvoiceId: { type: String, default: null },
    hostedUrl: { type: String, default: null },
    pdfUrl: { type: String, default: null },
  },
  { timestamps: true },
);
invoice.index({ orgId: 1, issuedAt: -1 });
invoice.index({ stripeInvoiceId: 1 }, { unique: true, partialFilterExpression: { stripeInvoiceId: { $type: 'string' } } });
export const InvoiceModel = model<Invoice>('Invoice', invoice);

export interface Payment {
  _id: Id;
  orgId: Id;
  invoiceId: Id | null;
  amount: number;
  refunded: number;
  currency: string;
  status: 'succeeded' | 'failed';
  failureReason: string;
  /** One row per attempt: a retry of a failed payment gets its own key. */
  attemptKey: string;
  stripeChargeId: string | null;
  occurredAt: Date;
}
const payment = new Schema<Payment>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', default: null },
    amount: { type: Number, required: true, min: 0 },
    refunded: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'USD' },
    status: { type: String, enum: ['succeeded', 'failed'], required: true },
    failureReason: { type: String, default: '' },
    attemptKey: { type: String, required: true },
    stripeChargeId: { type: String, default: null },
    occurredAt: { type: Date, required: true },
  },
  { timestamps: true },
);
payment.index({ orgId: 1, occurredAt: -1 });
payment.index({ attemptKey: 1 }, { unique: true });
payment.index({ status: 1, occurredAt: -1 });
export const PaymentModel = model<Payment>('Payment', payment);

export interface WebhookEvent {
  _id: string;
  type: string;
  status: 'processed' | 'ignored' | 'failed';
  error: string;
  receivedAt: Date;
}
/** The Stripe event id is the primary key, so an event can only be recorded once. */
const webhook = new Schema<WebhookEvent>(
  {
    _id: { type: String, required: true },
    type: { type: String, required: true },
    status: { type: String, enum: ['processed', 'ignored', 'failed'], required: true },
    error: { type: String, default: '' },
    receivedAt: { type: Date, required: true },
  },
  { collection: 'processedwebhookevents' },
);
webhook.index({ receivedAt: -1 });
export const WebhookEventModel = model<WebhookEvent>('ProcessedWebhookEvent', webhook);
