import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

/** What an organization sells. Recurring products are the plans its own customers subscribe to. */
export interface Product {
  _id: Id;
  orgId: Id;
  name: string;
  sku: string;
  category: string;
  description: string;
  billing: 'one_time' | 'recurring';
  /** One-time price, or the monthly price of a recurring product. */
  price: number;
  /** Recurring products only. */
  annualPrice: number | null;
  status: 'active' | 'archived';
  createdAt: Date;
  updatedAt: Date;
}

const cents = { validator: Number.isSafeInteger, message: 'Amounts are whole minor units.' };
const schema = new Schema<Product>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: '', maxlength: 500 },
    billing: { type: String, enum: ['one_time', 'recurring'], required: true },
    price: { type: Number, required: true, min: 0, validate: cents },
    annualPrice: { type: Number, default: null, min: 0 },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
  },
  { timestamps: true },
);
schema.index({ orgId: 1, sku: 1 }, { unique: true });
schema.index({ orgId: 1, status: 1, name: 1 });

export const ProductModel = model<Product>('Product', schema);
