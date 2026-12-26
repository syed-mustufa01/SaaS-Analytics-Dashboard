import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

export const SALE_STATUSES = ['completed', 'pending', 'partially_refunded', 'refunded', 'failed'] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];
/** Orders that were paid. A refund does not undo the sale; it is counted on its own. */
export const PAID_STATUSES: SaleStatus[] = ['completed', 'partially_refunded', 'refunded'];
export const PAYMENT_METHODS = ['card', 'bank_transfer', 'wallet', 'cash'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface SaleItem {
  productId: Id;
  /** Copied from the product, so later price or name changes do not rewrite history. */
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  /** quantity x unitPrice, less this line's share of the order discount. Lines add up to the order total. */
  total: number;
}
export interface Sale {
  _id: Id;
  orgId: Id;
  number: string;
  customerId: Id;
  country: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  refunded: number;
  status: SaleStatus;
  method: PaymentMethod;
  failureReason: string;
  soldAt: Date;
  notes: string;
  source: 'manual' | 'import' | 'seed';
  /** The order number of another system. Importing the same one twice is refused. */
  externalRef: string | null;
  createdBy: Id | null;
  createdAt: Date;
  updatedAt: Date;
}

const amount = { type: Number, required: true, min: 0, validate: { validator: Number.isSafeInteger, message: 'Amounts are whole minor units.' } };
const schema = new Schema<Sale>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    number: { type: String, required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    country: { type: String, required: true },
    items: {
      type: [
        {
          _id: false,
          productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
          name: { type: String, required: true },
          category: { type: String, required: true },
          quantity: { type: Number, required: true, min: 1 },
          unitPrice: amount,
          total: amount,
        },
      ],
      required: true,
    },
    subtotal: amount,
    discount: amount,
    total: amount,
    refunded: { ...amount, default: 0 },
    status: { type: String, enum: [...SALE_STATUSES], required: true },
    method: { type: String, enum: [...PAYMENT_METHODS], required: true },
    failureReason: { type: String, default: '' },
    soldAt: { type: Date, required: true },
    notes: { type: String, default: '', maxlength: 1000 },
    source: { type: String, enum: ['manual', 'import', 'seed'], default: 'manual' },
    externalRef: { type: String, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, number: 1 }, { unique: true });
schema.index({ orgId: 1, externalRef: 1 }, { unique: true, partialFilterExpression: { externalRef: { $type: 'string' } } });
schema.index({ orgId: 1, soldAt: -1 });
schema.index({ orgId: 1, status: 1, soldAt: -1 });
schema.index({ orgId: 1, customerId: 1, soldAt: -1 });

export const SaleModel = model<Sale>('Sale', schema);
