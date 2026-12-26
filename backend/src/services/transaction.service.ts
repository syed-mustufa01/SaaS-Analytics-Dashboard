import { CustomerModel, ProductModel, SaleModel, TransactionModel } from '../models/index.js';
import { countryName } from '../utils/countries.js';
import { toCsv } from '../utils/csv.js';
import { dayIn } from '../utils/dates.js';
import type { OrgContext, RequestMeta } from '../utils/endpoint.js';
import { notFound } from '../utils/errors.js';
import { oid } from '../utils/ids.js';
import { contains, pageMeta, skipOf, sortOf, type Page } from '../utils/list.js';
import { toDecimal } from '../utils/money.js';
import type { RangeInput } from '../validators/common.js';
import { audit } from './audit.service.js';
import { customerNames } from './names.service.js';
import { resolveRange } from './range.service.js';

export interface TransactionFilter extends RangeInput {
  q: string;
  type?: 'charge' | 'refund';
  status?: 'succeeded' | 'pending' | 'failed';
  source?: 'sale' | 'subscription';
  customerId?: string;
  allTime: boolean;
}

async function filterOf(ctx: OrgContext, f: TransactionFilter) {
  const range = f.allTime ? null : resolveRange(f, ctx.settings.timezone, ctx.entitlements);
  const people = f.q ? await CustomerModel.find({ orgId: ctx.orgId, $or: [{ name: contains(f.q) }, { email: contains(f.q) }] }, { _id: 1 }).limit(500).lean() : [];
  return {
    orgId: ctx.orgId,
    ...(range ? { occurredAt: { $gte: range.start, $lt: range.end } } : {}),
    ...(f.type ? { type: f.type } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.source ? { source: f.source } : {}),
    ...(f.customerId ? { customerId: oid(f.customerId) } : {}),
    ...(f.q ? { $or: [{ reference: contains(f.q) }, { customerId: { $in: people.map((p) => p._id) } }] } : {}),
  };
}

export async function listTransactions(ctx: OrgContext, query: TransactionFilter & Page & { sort: string }) {
  const filter = await filterOf(ctx, query);
  const [rows, total] = await Promise.all([TransactionModel.find(filter).sort(sortOf(query.sort)).skip(skipOf(query)).limit(query.pageSize).lean(), TransactionModel.countDocuments(filter)]);
  const names = await customerNames(ctx.orgId, rows.map((r) => r.customerId));
  return {
    rows: rows.map((t) => ({
      id: String(t._id),
      reference: t.reference,
      type: t.type,
      source: t.source,
      amount: t.amount,
      status: t.status,
      method: t.method,
      occurredAt: t.occurredAt,
      customerId: String(t.customerId),
      customer: names.get(String(t.customerId))?.name ?? 'Unknown',
    })),
    meta: pageMeta(query, total),
  };
}

export async function getTransaction(ctx: OrgContext, id: string) {
  const t = await TransactionModel.findOne({ _id: oid(id), orgId: ctx.orgId }).lean();
  if (!t) throw notFound('Transaction');
  const [names, sale, product] = await Promise.all([
    customerNames(ctx.orgId, [t.customerId]),
    t.saleId ? SaleModel.findOne({ _id: t.saleId, orgId: ctx.orgId }, { number: 1 }).lean() : null,
    t.productId ? ProductModel.findOne({ _id: t.productId, orgId: ctx.orgId }, { name: 1 }).lean() : null,
  ]);
  const who = names.get(String(t.customerId));
  return {
    id: String(t._id),
    reference: t.reference,
    type: t.type,
    source: t.source,
    amount: t.amount,
    status: t.status,
    method: t.method,
    failureReason: t.failureReason,
    country: t.country,
    occurredAt: t.occurredAt,
    recordedAt: t.createdAt,
    customer: { id: String(t.customerId), name: who?.name ?? 'Unknown', email: who?.email ?? '' },
    sale: sale ? { id: String(sale._id), number: sale.number } : null,
    plan: product?.name ?? null,
  };
}

export async function exportTransactions(ctx: OrgContext & { meta: RequestMeta }, filter: TransactionFilter) {
  const rows = await TransactionModel.find(await filterOf(ctx, filter)).sort({ occurredAt: -1, _id: -1 }).limit(50_000).lean();
  const names = await customerNames(ctx.orgId, rows.map((r) => r.customerId));
  await audit(ctx, { action: 'export.transactions', summary: `Exported ${rows.length} transactions` });
  return toCsv([
    ['Reference', 'Date', 'Type', 'Source', 'Status', 'Customer', 'Country', 'Payment method', `Amount (${ctx.settings.currency})`, 'Note'],
    ...rows.map((t) => [t.reference, dayIn(ctx.settings.timezone, t.occurredAt), t.type, t.source, t.status, names.get(String(t.customerId))?.name, countryName(t.country), t.method, toDecimal(t.type === 'refund' ? -t.amount : t.amount), t.failureReason]),
  ]);
}
