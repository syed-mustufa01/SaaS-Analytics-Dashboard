import type { ClientSession } from 'mongoose';
import { inTransaction } from '../config/db.js';
import { CustomerModel, ProductModel, SaleModel, TransactionModel, PAID_STATUSES, type Customer, type PaymentMethod, type Product, type Sale, type SaleItem, type SaleStatus } from '../models/index.js';
import { countryName } from '../utils/countries.js';
import { toCsv } from '../utils/csv.js';
import { dayIn } from '../utils/dates.js';
import type { OrgContext, RequestMeta } from '../utils/endpoint.js';
import { conflict, invalid, notFound } from '../utils/errors.js';
import { newId, oid, type Id } from '../utils/ids.js';
import { contains, pageMeta, skipOf, sortOf, type Page } from '../utils/list.js';
import { formatMoney, toDecimal } from '../utils/money.js';
import type { RangeInput } from '../validators/common.js';
import { audit } from './audit.service.js';
import { requireFeature } from './context.service.js';
import { nextNumber } from './counter.service.js';
import { checkMilestones, paymentFailed, paymentSucceeded } from './domainEvents.js';
import { customerNames } from './names.service.js';
import { resolveRange } from './range.service.js';

type Ctx = OrgContext & { meta: RequestMeta };
export type NewSaleStatus = 'completed' | 'pending' | 'failed';
export interface SaleInput {
  customerId: string;
  items: { productId: string; quantity: number; unitPrice?: number }[];
  discount: number;
  status: NewSaleStatus;
  method: PaymentMethod;
  soldAt: Date;
  notes: string;
  failureReason: string;
}

/**
 * Prices the lines and spreads the order discount over them. The last line takes
 * the rounding difference, so the lines always add up to the order total exactly.
 */
export function priceOrder(lines: { product: Pick<Product, '_id' | 'name' | 'category' | 'price'>; quantity: number; unitPrice?: number }[], discount: number) {
  const gross = lines.map((l) => (l.unitPrice ?? l.product.price) * l.quantity);
  const subtotal = gross.reduce((a, b) => a + b, 0);
  if (discount > subtotal) throw invalid('discount', 'The discount is larger than the order.');
  let left = discount;
  const items: SaleItem[] = lines.map((l, i) => {
    const share = i === lines.length - 1 ? left : Math.min(left, subtotal ? Math.floor((discount * gross[i]!) / subtotal) : 0);
    left -= share;
    return { productId: l.product._id, name: l.product.name, category: l.product.category, quantity: l.quantity, unitPrice: l.unitPrice ?? l.product.price, total: gross[i]! - share };
  });
  // A small last line cannot absorb more than it is worth; the rest goes to the largest lines.
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    if (item.total >= 0) continue;
    let missing = -item.total;
    item.total = 0;
    for (const other of items) {
      const take = Math.min(missing, other.total);
      other.total -= take;
      missing -= take;
    }
  }
  return { items, subtotal, total: subtotal - discount };
}

const chargeStatus = { completed: 'succeeded', pending: 'pending', failed: 'failed' } as const;

export function chargeFor(sale: Pick<Sale, '_id' | 'orgId' | 'customerId' | 'country' | 'total' | 'method' | 'failureReason' | 'soldAt'>, status: NewSaleStatus, reference: string) {
  return {
    orgId: sale.orgId,
    reference,
    type: 'charge' as const,
    source: 'sale' as const,
    saleId: sale._id,
    customerId: sale.customerId,
    country: sale.country,
    amount: sale.total,
    status: chargeStatus[status],
    method: sale.method,
    failureReason: status === 'failed' ? sale.failureReason : '',
    occurredAt: sale.soldAt,
  };
}

async function prepare(orgId: Id, input: SaleInput): Promise<{ customer: Customer; priced: ReturnType<typeof priceOrder> }> {
  const [customer, products] = await Promise.all([
    CustomerModel.findOne({ _id: oid(input.customerId), orgId }).lean(),
    ProductModel.find({ orgId, _id: { $in: input.items.map((i) => oid(i.productId)) } }).lean(),
  ]);
  if (!customer) throw invalid('customerId', 'Choose one of your customers.');
  const lines = input.items.map((item, i) => {
    const product = products.find((p) => String(p._id) === item.productId);
    if (!product) throw invalid(`items.${i}.productId`, 'Choose one of your products.');
    if (product.billing !== 'one_time') throw invalid(`items.${i}.productId`, 'Recurring products are sold as a subscription.');
    return { product, quantity: item.quantity, unitPrice: item.unitPrice };
  });
  if (input.soldAt.getTime() > Date.now() + 86_400_000) throw invalid('soldAt', 'The date is in the future.');
  return { customer, priced: priceOrder(lines, input.discount) };
}

export const touchCustomer = (orgId: Id, customerId: Id, at: Date, session?: ClientSession) =>
  CustomerModel.updateOne({ _id: customerId, orgId, lastActivityAt: { $lt: at } }, { $set: { lastActivityAt: at } }, { session });

export async function createSale(ctx: Ctx, input: SaleInput) {
  const { orgId } = ctx;
  const { customer, priced } = await prepare(orgId, input);
  const [number, charge] = await Promise.all([nextNumber(orgId, 'sale'), nextNumber(orgId, 'charge')]);
  const sale = {
    _id: newId(),
    orgId,
    number: `SO-${number}`,
    customerId: customer._id,
    country: customer.country,
    ...priced,
    discount: input.discount,
    status: input.status as SaleStatus,
    method: input.method,
    failureReason: input.status === 'failed' ? input.failureReason : '',
    soldAt: input.soldAt,
    notes: input.notes,
    createdBy: ctx.user._id,
  };
  await inTransaction(async (session) => {
    await SaleModel.create([sale], { session });
    await TransactionModel.create([chargeFor(sale, input.status, `CH-${charge}`)], { session });
    await touchCustomer(orgId, customer._id, input.soldAt, session);
  });
  const amount = formatMoney(sale.total, ctx.settings.currency);
  await audit(ctx, { action: 'sale.created', summary: `Recorded the order ${sale.number} over ${amount}`, targetType: 'sale', targetId: sale._id });
  await announce(ctx, sale, customer.name);
  return { id: String(sale._id), number: sale.number };
}

async function announce(ctx: Ctx, sale: { _id: Id; total: number; status: SaleStatus }, who: string) {
  const amount = formatMoney(sale.total, ctx.settings.currency);
  const link = `/app/sales?sale=${String(sale._id)}`;
  if (sale.status === 'completed') {
    await paymentSucceeded(ctx.orgId, amount, who, link);
    await checkMilestones(ctx.orgId, ctx.settings.currency);
  }
  if (sale.status === 'failed') await paymentFailed(ctx.orgId, amount, who, link);
}

/** Orders with a refund are settled: their amounts and dates can no longer change. */
export async function updateSale(ctx: Ctx, id: string, input: SaleInput) {
  const { orgId } = ctx;
  const sale = await SaleModel.findOne({ _id: oid(id), orgId }).lean();
  if (!sale) throw notFound('Sale');
  if (sale.refunded > 0) throw conflict('An order with a refund can no longer be edited.', 'SALE_SETTLED');
  if (sale.status === 'completed' && input.status !== 'completed') throw conflict('A paid order cannot become unpaid. Refund it instead.', 'SALE_SETTLED');
  const { customer, priced } = await prepare(orgId, input);
  const next = {
    customerId: customer._id,
    country: customer.country,
    ...priced,
    discount: input.discount,
    status: input.status as SaleStatus,
    method: input.method,
    failureReason: input.status === 'failed' ? input.failureReason : '',
    soldAt: input.soldAt,
    notes: input.notes,
  };
  await inTransaction(async (session) => {
    // The status is part of the filter, so a refund made in the meantime wins.
    const result = await SaleModel.updateOne({ _id: sale._id, orgId, refunded: 0, status: sale.status }, { $set: next }, { session });
    if (!result.matchedCount) throw conflict('Somebody else just changed this order. Reload and try again.', 'STALE');
    const { orgId: _org, reference: _ref, ...charge } = chargeFor({ ...sale, ...next }, input.status, '');
    await TransactionModel.updateOne({ orgId, saleId: sale._id, type: 'charge' }, { $set: charge }, { session });
    await touchCustomer(orgId, customer._id, input.soldAt, session);
  });
  await audit(ctx, { action: 'sale.updated', summary: `Edited the order ${sale.number}`, targetType: 'sale', targetId: id });
  if (sale.status !== input.status) await announce(ctx, { ...next, _id: sale._id }, customer.name);
}

export async function refundSale(ctx: Ctx, id: string, amount: number, reason: string) {
  const { orgId } = ctx;
  const sale = await SaleModel.findOne({ _id: oid(id), orgId }).lean();
  if (!sale) throw notFound('Sale');
  if (!PAID_STATUSES.includes(sale.status)) throw conflict('Only paid orders can be refunded.', 'NOT_PAID');
  if (amount > sale.total - sale.refunded) throw invalid('amount', `At most ${formatMoney(sale.total - sale.refunded, ctx.settings.currency)} can be refunded.`);
  const reference = `RF-${await nextNumber(orgId, 'refund')}`;
  const refunded = sale.refunded + amount;
  await inTransaction(async (session) => {
    // Two refunds at the same moment cannot both pass, because the amount refunded so far must still match.
    const result = await SaleModel.updateOne({ _id: sale._id, orgId, refunded: sale.refunded }, { $set: { refunded, status: refunded === sale.total ? 'refunded' : 'partially_refunded' } }, { session });
    if (!result.matchedCount) throw conflict('Somebody else just changed this order. Reload and try again.', 'STALE');
    await TransactionModel.create(
      [{ orgId, reference, type: 'refund', source: 'sale', saleId: sale._id, customerId: sale.customerId, country: sale.country, amount, status: 'succeeded', method: sale.method, failureReason: reason, occurredAt: new Date() }],
      { session },
    );
  });
  await audit(ctx, { action: 'sale.refunded', summary: `Refunded ${formatMoney(amount, ctx.settings.currency)} of ${sale.number}`, targetType: 'sale', targetId: id });
}

// -------------------------------------------------------------- reading

export interface SaleFilter extends RangeInput {
  q: string;
  status?: SaleStatus;
  country?: string;
  category?: string;
  customerId?: string;
  min?: number;
  max?: number;
  allTime: boolean;
}

async function filterOf(ctx: OrgContext, f: SaleFilter) {
  if (f.country || f.category || f.min !== undefined || f.max !== undefined) requireFeature(ctx.entitlements, 'advanced_filtering');
  const range = f.allTime ? null : resolveRange(f, ctx.settings.timezone, ctx.entitlements);
  let search = {};
  if (f.q) {
    const people = await CustomerModel.find({ orgId: ctx.orgId, $or: [{ name: contains(f.q) }, { email: contains(f.q) }] }, { _id: 1 }).limit(500).lean();
    search = { $or: [{ number: contains(f.q) }, { externalRef: contains(f.q) }, { 'items.name': contains(f.q) }, { customerId: { $in: people.map((p) => p._id) } }] };
  }
  return {
    orgId: ctx.orgId,
    ...(range ? { soldAt: { $gte: range.start, $lt: range.end } } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.country ? { country: f.country } : {}),
    ...(f.category ? { 'items.category': f.category } : {}),
    ...(f.customerId ? { customerId: oid(f.customerId) } : {}),
    ...(f.min !== undefined || f.max !== undefined ? { total: { ...(f.min !== undefined ? { $gte: f.min } : {}), ...(f.max !== undefined ? { $lte: f.max } : {}) } } : {}),
    ...search,
  };
}

const view = (s: Sale, names: Awaited<ReturnType<typeof customerNames>>) => ({
  id: String(s._id),
  number: s.number,
  customerId: String(s.customerId),
  customer: names.get(String(s.customerId))?.name ?? 'Unknown',
  country: s.country,
  items: s.items.map((i) => ({ productId: String(i.productId), name: i.name, category: i.category, quantity: i.quantity, unitPrice: i.unitPrice, total: i.total })),
  subtotal: s.subtotal,
  discount: s.discount,
  total: s.total,
  refunded: s.refunded,
  status: s.status,
  method: s.method,
  soldAt: s.soldAt,
  source: s.source,
  externalRef: s.externalRef,
  notes: s.notes,
  failureReason: s.failureReason,
});

export async function listSales(ctx: OrgContext, query: SaleFilter & Page & { sort: string }) {
  const filter = await filterOf(ctx, query);
  const [rows, total] = await Promise.all([SaleModel.find(filter).sort(sortOf(query.sort)).skip(skipOf(query)).limit(query.pageSize).lean(), SaleModel.countDocuments(filter)]);
  const names = await customerNames(ctx.orgId, rows.map((r) => r.customerId));
  return { rows: rows.map((r) => view(r, names)), meta: pageMeta(query, total) };
}

export async function getSale(ctx: OrgContext, id: string) {
  const sale = await SaleModel.findOne({ _id: oid(id), orgId: ctx.orgId }).lean();
  if (!sale) throw notFound('Sale');
  const [names, transactions] = await Promise.all([customerNames(ctx.orgId, [sale.customerId]), TransactionModel.find({ orgId: ctx.orgId, saleId: sale._id }).sort({ occurredAt: 1 }).lean()]);
  return {
    ...view(sale, names),
    transactions: transactions.map((t) => ({ id: String(t._id), reference: t.reference, type: t.type, amount: t.amount, status: t.status, occurredAt: t.occurredAt, failureReason: t.failureReason })),
  };
}

const EXPORT_LIMIT = 50_000;
export async function exportSales(ctx: Ctx, filter: SaleFilter) {
  const rows = await SaleModel.find(await filterOf(ctx, filter)).sort({ soldAt: -1, _id: -1 }).limit(EXPORT_LIMIT).lean();
  const names = await customerNames(ctx.orgId, rows.map((r) => r.customerId));
  await audit(ctx, { action: 'export.sales', summary: `Exported ${rows.length} sales` });
  return toCsv([
    ['Order', 'Date', 'Customer', 'Customer email', 'Country', 'Products', 'Status', 'Payment method', `Subtotal (${ctx.settings.currency})`, 'Discount', 'Total', 'Refunded', 'Net', 'External reference'],
    ...rows.map((s) => {
      const who = names.get(String(s.customerId));
      const net = PAID_STATUSES.includes(s.status) ? s.total - s.refunded : 0;
      return [s.number, dayIn(ctx.settings.timezone, s.soldAt), who?.name, who?.email, countryName(s.country), s.items.map((i) => `${i.quantity} x ${i.name}`).join('; '), s.status, s.method, toDecimal(s.subtotal), toDecimal(s.discount), toDecimal(s.total), toDecimal(s.refunded), toDecimal(net), s.externalRef];
    }),
  ]);
}
