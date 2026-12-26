import { CustomerSubscriptionModel, ProductModel, SaleModel, PAID_STATUSES } from '../models/index.js';
import type { OrgContext, RequestMeta } from '../utils/endpoint.js';
import { conflict, invalid, isDuplicateKey, notFound, planRequired } from '../utils/errors.js';
import { newId, oid, type Id } from '../utils/ids.js';
import { contains, pageMeta, skipOf, sortOf, type Page } from '../utils/list.js';
import { audit } from './audit.service.js';

type Ctx = OrgContext & { meta: RequestMeta };
export interface ProductInput {
  name: string;
  sku: string;
  category: string;
  description: string;
  billing: 'one_time' | 'recurring';
  price: number;
  annualPrice: number | null;
}

/** Sales of all time for products, from the order lines. */
async function soldBy(orgId: Id, ids: Id[]) {
  return SaleModel.aggregate<{ _id: Id; units: number; amount: number }>([
    { $match: { orgId, status: { $in: PAID_STATUSES }, 'items.productId': { $in: ids } } },
    { $unwind: '$items' },
    { $match: { 'items.productId': { $in: ids } } },
    { $group: { _id: '$items.productId', units: { $sum: '$items.quantity' }, amount: { $sum: '$items.total' } } },
  ]);
}

export async function listProducts(ctx: OrgContext, query: Page & { q: string; sort: string; billing?: 'one_time' | 'recurring'; category?: string; status: 'active' | 'archived' }) {
  const { orgId } = ctx;
  const filter = {
    orgId,
    status: query.status,
    ...(query.billing ? { billing: query.billing } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.q ? { $or: [{ name: contains(query.q) }, { sku: contains(query.q) }] } : {}),
  };
  const [rows, total] = await Promise.all([ProductModel.find(filter).sort(sortOf(query.sort)).skip(skipOf(query)).limit(query.pageSize).lean(), ProductModel.countDocuments(filter)]);
  const ids = rows.map((r) => r._id);
  const [sold, subscribers] = await Promise.all([
    soldBy(orgId, ids),
    CustomerSubscriptionModel.aggregate<{ _id: Id; count: number; mrr: number }>([
      { $match: { orgId, productId: { $in: ids }, status: { $in: ['active', 'past_due'] } } },
      { $group: { _id: '$productId', count: { $sum: 1 }, mrr: { $sum: '$mrr' } } },
    ]),
  ]);
  return {
    rows: rows.map((p) => {
      const s = sold.find((x) => String(x._id) === String(p._id));
      const r = subscribers.find((x) => String(x._id) === String(p._id));
      return { id: String(p._id), name: p.name, sku: p.sku, category: p.category, description: p.description, billing: p.billing, price: p.price, annualPrice: p.annualPrice, status: p.status, unitsSold: s?.units ?? 0, salesAmount: s?.amount ?? 0, subscribers: r?.count ?? 0, mrr: r?.mrr ?? 0 };
    }),
    meta: pageMeta(query, total),
  };
}

export const listCategories = async (orgId: Id) => (await ProductModel.distinct('category', { orgId })).sort();

const duplicateSku = (error: unknown) => (isDuplicateKey(error) ? invalid('sku', 'Another product already uses this SKU.') : error);
/** Annual prices only exist for recurring products. */
const clean = (input: ProductInput) => {
  if (input.billing === 'recurring' && !input.annualPrice) throw invalid('annualPrice', 'Enter a price per year.');
  return { ...input, annualPrice: input.billing === 'recurring' ? input.annualPrice : null };
};

export async function createProduct(ctx: Ctx, input: ProductInput) {
  const limit = ctx.entitlements.limits.products;
  if (limit !== null && (await ProductModel.countDocuments({ orgId: ctx.orgId, status: 'active' })) >= limit) {
    throw planRequired(limit ? `Your plan includes ${limit} products. Upgrade to add more.` : 'Choose a plan to add products.', 'products');
  }
  const _id = newId();
  try {
    await ProductModel.create({ _id, orgId: ctx.orgId, ...clean(input) });
  } catch (error) {
    throw duplicateSku(error);
  }
  await audit(ctx, { action: 'product.created', summary: `Added the product ${input.name}`, targetType: 'product', targetId: _id });
  return { id: String(_id) };
}

export async function updateProduct(ctx: Ctx, id: string, input: ProductInput) {
  const product = await ProductModel.findOne({ _id: oid(id), orgId: ctx.orgId }).lean();
  if (!product) throw notFound('Product');
  if (product.billing !== input.billing) throw invalid('billing', 'The billing type cannot change. Add a new product instead.');
  try {
    // Past orders and running subscriptions keep the price they were made with.
    await ProductModel.updateOne({ _id: product._id, orgId: ctx.orgId }, { $set: clean(input) });
  } catch (error) {
    throw duplicateSku(error);
  }
  await audit(ctx, { action: 'product.updated', summary: `Edited the product ${input.name}`, targetType: 'product', targetId: id });
}

export async function archiveProduct(ctx: Ctx, id: string, archived: boolean) {
  const product = await ProductModel.findOneAndUpdate({ _id: oid(id), orgId: ctx.orgId }, { $set: { status: archived ? 'archived' : 'active' } }).lean();
  if (!product) throw notFound('Product');
  if (product.status === (archived ? 'archived' : 'active')) throw conflict('Nothing to change.');
  await audit(ctx, { action: archived ? 'product.archived' : 'product.restored', summary: `${archived ? 'Archived' : 'Restored'} the product ${product.name}`, targetType: 'product', targetId: id });
}
