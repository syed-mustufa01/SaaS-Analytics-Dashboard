import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';
import { PAYMENT_METHODS, type PaymentMethod } from './sale.js';

/**
 * The money ledger of an organization: every charge and refund for its orders and
 * its customers' subscriptions. All revenue figures come from here. What the
 * organization pays for Tessaly itself lives in payments and invoices instead.
 */
export interface Transaction {
  _id: Id;
  orgId: Id;
  reference: string;
  type: 'charge' | 'refund';
  source: 'sale' | 'subscription';
  saleId: Id | null;
  subscriptionId: Id | null;
  productId: Id | null;
  customerId: Id;
  country: string;
  /** Always positive. The type says which way the money went. */
  amount: number;
  status: 'succeeded' | 'pending' | 'failed';
  method: PaymentMethod;
  failureReason: string;
  occurredAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<Transaction>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    reference: { type: String, required: true },
    type: { type: String, enum: ['charge', 'refund'], required: true },
    source: { type: String, enum: ['sale', 'subscription'], required: true },
    saleId: { type: Schema.Types.ObjectId, ref: 'Sale', default: null },
    subscriptionId: { type: Schema.Types.ObjectId, ref: 'CustomerSubscription', default: null },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    country: { type: String, required: true },
    amount: { type: Number, required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'Amounts are whole minor units.' } },
    status: { type: String, enum: ['succeeded', 'pending', 'failed'], required: true },
    method: { type: String, enum: [...PAYMENT_METHODS], required: true },
    failureReason: { type: String, default: '' },
    occurredAt: { type: Date, required: true },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, reference: 1 }, { unique: true });
schema.index({ orgId: 1, occurredAt: -1 });
schema.index({ orgId: 1, status: 1, type: 1, occurredAt: -1 });
schema.index({ orgId: 1, customerId: 1, occurredAt: -1 });
schema.index({ saleId: 1 });
schema.index({ subscriptionId: 1 });

export const TransactionModel = model<Transaction>('Transaction', schema);
