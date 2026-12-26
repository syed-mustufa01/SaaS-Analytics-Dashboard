/**
 * The building blocks of all analytics. Each function answers one question with
 * one aggregation pipeline that starts with the organization id and uses an
 * index. The formulas are written down for people in docs/METRICS.md.
 */
import { CustomerModel, CustomerSubscriptionModel, MrrEventModel, SaleModel, TransactionModel, PAID_STATUSES, type MrrEvent } from '../models/index.js';
import { addMonths, bucketOf, bucketsBetween, firstOfMonth, type DayString, type Granularity } from '../utils/dates.js';
import type { Id } from '../utils/ids.js';
import { ratio } from '../utils/money.js';
import type { Period } from './range.service.js';

const within = (p: Pick<Period, 'start' | 'end'>) => ({ $gte: p.start, $lt: p.end });
const dayOf = (field: string, timezone: string) => ({ $dateToString: { date: `$${field}`, format: '%Y-%m-%d', timezone } });

/** Sums daily rows into the chart's buckets and fills the quiet ones with zero. */
export function fillBuckets<T extends { day: DayString }, K extends string>(rows: T[], range: { from: DayString; to: DayString; granularity: Granularity }, keys: readonly K[]) {
  const buckets = new Map(bucketsBetween(range.from, range.to, range.granularity).map((date) => [date, { date, ...(Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>) }]));
  for (const row of rows) {
    const bucket = buckets.get(bucketOf(row.day, range.granularity)) as Record<string, number> | undefined;
    if (bucket) for (const key of keys) bucket[key]! += (row as unknown as Record<K, number>)[key];
  }
  return [...buckets.values()];
}

// ---------------------------------------------------------------- money

const succeeded = (type: 'charge' | 'refund') => ({ $cond: [{ $and: [{ $eq: ['$type', type] }, { $eq: ['$status', 'succeeded'] }] }, '$amount', 0] });
export interface MoneyTotals {
  gross: number;
  refunds: number;
  net: number;
}
const withNet = <T extends { gross: number; refunds: number }>(row: T) => ({ ...row, net: row.gross - row.refunds });

/** Gross is every successful charge, refunds are counted on the day they happened, net is the difference. */
export async function moneyTotals(orgId: Id, p: Pick<Period, 'start' | 'end'>, match: object = {}): Promise<MoneyTotals> {
  const [row] = await TransactionModel.aggregate<{ gross: number; refunds: number }>([
    { $match: { orgId, occurredAt: within(p), status: 'succeeded', ...match } },
    { $group: { _id: null, gross: { $sum: succeeded('charge') }, refunds: { $sum: succeeded('refund') } } },
  ]);
  return withNet({ gross: row?.gross ?? 0, refunds: row?.refunds ?? 0 });
}

export async function moneySeries(orgId: Id, p: Period & { granularity: Granularity }, timezone: string, match: object = {}) {
  const rows = await TransactionModel.aggregate<{ _id: DayString; gross: number; refunds: number }>([
    { $match: { orgId, occurredAt: within(p), status: 'succeeded', ...match } },
    { $group: { _id: dayOf('occurredAt', timezone), gross: { $sum: succeeded('charge') }, refunds: { $sum: succeeded('refund') } } },
  ]);
  return fillBuckets(rows.map((r) => ({ day: r._id, gross: r.gross, refunds: r.refunds })), p, ['gross', 'refunds'] as const).map(withNet);
}

/** Net revenue grouped by a field of the ledger, largest first. */
export async function moneyBy(orgId: Id, p: Pick<Period, 'start' | 'end'>, field: 'country' | 'customerId' | 'productId' | 'source', match: object = {}, limit = 50) {
  const rows = await TransactionModel.aggregate<{ _id: string | Id | null; gross: number; refunds: number; count: number }>([
    { $match: { orgId, occurredAt: within(p), status: 'succeeded', ...match } },
    { $group: { _id: `$${field}`, gross: { $sum: succeeded('charge') }, refunds: { $sum: succeeded('refund') }, count: { $sum: { $cond: [{ $eq: ['$type', 'charge'] }, 1, 0] } } } },
    { $addFields: { net: { $subtract: ['$gross', '$refunds'] } } },
    { $sort: { net: -1, _id: 1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => withNet({ key: r._id ? String(r._id) : '', gross: r.gross, refunds: r.refunds, count: r.count }));
}

export async function chargesByStatus(orgId: Id, p: Pick<Period, 'start' | 'end'>) {
  const rows = await TransactionModel.aggregate<{ _id: string; amount: number; count: number }>([
    { $match: { orgId, occurredAt: within(p), type: 'charge' } },
    { $group: { _id: '$status', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);
  return (['succeeded', 'pending', 'failed'] as const).map((status) => {
    const row = rows.find((r) => r._id === status);
    return { status, amount: row?.amount ?? 0, count: row?.count ?? 0 };
  });
}

// ------------------------------------------------------------ recurring

export const MOVEMENT_KEYS = ['new', 'expansion', 'reactivation', 'contraction', 'churn'] as const;
export type Movement = Record<(typeof MOVEMENT_KEYS)[number], number>;

export async function mrrAt(orgId: Id, at: Date): Promise<number> {
  const [row] = await MrrEventModel.aggregate<{ mrr: number }>([{ $match: { orgId, at: { $lt: at } } }, { $group: { _id: null, mrr: { $sum: '$delta' } } }]);
  return row?.mrr ?? 0;
}

const deltaOf = (type: MrrEvent['type']) => ({ $sum: { $cond: [{ $eq: ['$type', type] }, '$delta', 0] } });
const movementGroup = Object.fromEntries(MOVEMENT_KEYS.map((k) => [k, deltaOf(k)]));

export async function mrrMovement(orgId: Id, p: Pick<Period, 'start' | 'end'>): Promise<Movement & { net: number }> {
  const [row] = await MrrEventModel.aggregate<Movement>([{ $match: { orgId, at: within(p) } }, { $group: { _id: null, ...movementGroup } }]);
  const movement = Object.fromEntries(MOVEMENT_KEYS.map((k) => [k, row?.[k] ?? 0])) as Movement;
  return { ...movement, net: MOVEMENT_KEYS.reduce((sum, k) => sum + movement[k], 0) };
}

/** MRR at the end of each bucket, with the movement that led there. */
export async function mrrSeries(orgId: Id, p: Period & { granularity: Granularity }, timezone: string) {
  const [opening, rows] = await Promise.all([
    mrrAt(orgId, p.start),
    MrrEventModel.aggregate<{ _id: DayString } & Movement>([{ $match: { orgId, at: within(p) } }, { $group: { _id: dayOf('at', timezone), ...movementGroup } }]),
  ]);
  let mrr = opening;
  return fillBuckets(rows.map(({ _id, ...rest }) => ({ day: _id, ...rest })), p, MOVEMENT_KEYS).map((bucket) => {
    const net = MOVEMENT_KEYS.reduce((sum, k) => sum + bucket[k], 0);
    mrr += net;
    return { ...bucket, net, mrr };
  });
}

export async function mrrByPlan(orgId: Id) {
  const rows = await CustomerSubscriptionModel.aggregate<{ _id: Id; mrr: number; count: number }>([
    { $match: { orgId, status: { $in: ['active', 'past_due'] } } },
    { $group: { _id: '$productId', mrr: { $sum: '$mrr' }, count: { $sum: 1 } } },
    { $sort: { mrr: -1 } },
  ]);
  return rows.map((r) => ({ productId: String(r._id), mrr: r.mrr, count: r.count }));
}

/** Subscriptions paying at a moment: already activated and not canceled yet. */
export const activeSubscriptionsAt = (orgId: Id, at: Date) =>
  CustomerSubscriptionModel.countDocuments({ orgId, activatedAt: { $ne: null, $lt: at }, $or: [{ canceledAt: null }, { canceledAt: { $gte: at } }] });

/** Paying subscriptions at the end of each month, and how many were canceled in it. */
export async function subscriptionMonths(orgId: Id, months: Period & { granularity: Granularity }, timezone: string) {
  const rows = await CustomerSubscriptionModel.aggregate<{ _id: { start: string; end: string | null }; count: number }>([
    { $match: { orgId, activatedAt: { $ne: null } } },
    { $group: { _id: { start: monthOf('activatedAt', timezone), end: { $cond: [{ $eq: ['$canceledAt', null] }, null, monthOf('canceledAt', timezone)] } }, count: { $sum: 1 } } },
  ]);
  return bucketsBetween(months.from, months.to, 'month').map((date) => {
    const month = date.slice(0, 7);
    const sum = (test: (r: { start: string; end: string | null }) => boolean) => rows.reduce((n, r) => n + (test(r._id) ? r.count : 0), 0);
    return { date, active: sum((r) => r.start <= month && (!r.end || r.end > month)), started: sum((r) => r.start === month), canceled: sum((r) => r.end === month) };
  });
}
const monthOf = (field: string, timezone: string) => ({ $dateToString: { date: `$${field}`, format: '%Y-%m', timezone } });

// ------------------------------------------------------------ customers

/**
 * One row per paying customer: from the first activation to the last
 * cancellation, or open. Somebody who changes plans, or leaves and returns, is
 * one customer here and not a lost and a new one.
 */
const customerSpans = (orgId: Id) => [
  { $match: { orgId, activatedAt: { $ne: null } } },
  { $group: { _id: '$customerId', start: { $min: '$activatedAt' }, lastEnd: { $max: '$canceledAt' }, open: { $sum: { $cond: [{ $eq: ['$canceledAt', null] }, 1, 0] } } } },
  { $project: { start: 1, end: { $cond: [{ $gt: ['$open', 0] }, null, '$lastEnd'] } } },
];

export async function payingCustomersAt(orgId: Id, at: Date): Promise<number> {
  const [row] = await CustomerSubscriptionModel.aggregate<{ n: number }>([
    ...customerSpans(orgId),
    { $match: { start: { $lt: at }, $or: [{ end: null }, { end: { $gte: at } }] } },
    { $count: 'n' },
  ]);
  return row?.n ?? 0;
}

/** Customers paying when the period began, and how many of them had left by its end. */
export async function churnIn(orgId: Id, p: Pick<Period, 'start' | 'end'>): Promise<{ atStart: number; lost: number; rate: number | null }> {
  const [row] = await CustomerSubscriptionModel.aggregate<{ atStart: number; lost: number }>([
    ...customerSpans(orgId),
    { $match: { start: { $lt: p.start }, $or: [{ end: null }, { end: { $gte: p.start } }] } },
    { $group: { _id: null, atStart: { $sum: 1 }, lost: { $sum: { $cond: [{ $and: [{ $ne: ['$end', null] }, { $lt: ['$end', p.end] }] }, 1, 0] } } } },
  ]);
  const { atStart = 0, lost = 0 } = row ?? {};
  return { atStart, lost, rate: ratio(lost, atStart) };
}

type SpanMonths = { start: string; end: string | null; count: number }[];
export async function spanMonths(orgId: Id, timezone: string): Promise<SpanMonths> {
  const rows = await CustomerSubscriptionModel.aggregate<{ _id: { start: string; end: string | null }; count: number }>([
    ...customerSpans(orgId),
    { $group: { _id: { start: monthOf('start', timezone), end: { $cond: [{ $eq: ['$end', null] }, null, monthOf('end', timezone)] } }, count: { $sum: 1 } } },
  ]);
  return rows.map((r) => ({ start: r._id.start, end: r._id.end ?? null, count: r.count }));
}

/** Per month: customers paying when it began, how many left during it, and the share that stayed. */
export function retentionByMonth(spans: SpanMonths, from: DayString, to: DayString) {
  return bucketsBetween(from, to, 'month').map((date) => {
    const month = date.slice(0, 7);
    let atStart = 0;
    let lost = 0;
    for (const s of spans) {
      if (s.start >= month || (s.end && s.end < month)) continue;
      atStart += s.count;
      if (s.end === month) lost += s.count;
    }
    const churn = ratio(lost, atStart);
    return { date, atStart, lost, retention: churn === null ? null : 1 - churn };
  });
}

/** Average monthly churn of the last six complete months, weighted by customers. */
export function averageMonthlyChurn(spans: SpanMonths, to: DayString): number | null {
  const months = retentionByMonth(spans, addMonths(firstOfMonth(to), -6), addMonths(firstOfMonth(to), -1));
  return ratio(
    months.reduce((n, m) => n + m.lost, 0),
    months.reduce((n, m) => n + m.atStart, 0),
  );
}

/** Customers grouped by the month they first paid, and the share still paying after each following month. */
export function cohortTable(spans: SpanMonths, to: DayString, count = 12) {
  const last = firstOfMonth(to);
  return bucketsBetween(addMonths(last, 1 - count), last, 'month').map((date) => {
    const members = spans.filter((s) => s.start === date.slice(0, 7));
    const size = members.reduce((n, m) => n + m.count, 0);
    const retained = bucketsBetween(date, last, 'month').map((month) =>
      ratio(
        members.reduce((n, m) => n + (!m.end || m.end > month.slice(0, 7) ? m.count : 0), 0),
        size,
      ),
    );
    return { cohort: date, size, retained };
  });
}

export async function customerCounts(orgId: Id, p: Pick<Period, 'start' | 'end'>) {
  const [total, added] = await Promise.all([
    CustomerModel.countDocuments({ orgId, archivedAt: null, registeredAt: { $lt: p.end } }),
    CustomerModel.countDocuments({ orgId, archivedAt: null, registeredAt: within(p) }),
  ]);
  return { total, added };
}

export async function acquisitionSeries(orgId: Id, p: Period & { granularity: Granularity }, timezone: string) {
  const rows = await CustomerModel.aggregate<{ _id: DayString; customers: number }>([
    { $match: { orgId, archivedAt: null, registeredAt: within(p) } },
    { $group: { _id: dayOf('registeredAt', timezone), customers: { $sum: 1 } } },
  ]);
  return fillBuckets(rows.map((r) => ({ day: r._id, customers: r.customers })), p, ['customers'] as const);
}

export async function customersBy(orgId: Id, field: 'status' | 'country') {
  const rows = await CustomerModel.aggregate<{ _id: string; count: number }>([
    { $match: { orgId, archivedAt: null } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  return rows.map((r) => ({ key: r._id, count: r.count }));
}

// ---------------------------------------------------------------- sales

const paid = { $in: ['$status', PAID_STATUSES] };
const paidOnly = (value: unknown) => ({ $sum: { $cond: [paid, value, 0] } });
const statusCount = (...statuses: string[]) => ({ $sum: { $cond: [{ $in: ['$status', statuses] }, 1, 0] } });

export interface SalesTotals {
  gross: number;
  refunds: number;
  net: number;
  orders: number;
  paidOrders: number;
  completed: number;
  pending: number;
  refundedOrders: number;
  failed: number;
}

/** Orders by the day they were placed. Refunds belong to their order here, whenever they were paid out. */
export async function salesTotals(orgId: Id, p: Pick<Period, 'start' | 'end'>, match: object = {}): Promise<SalesTotals> {
  const [row] = await SaleModel.aggregate<Omit<SalesTotals, 'net'>>([
    { $match: { orgId, soldAt: within(p), ...match } },
    {
      $group: {
        _id: null,
        gross: paidOnly('$total'),
        refunds: paidOnly('$refunded'),
        orders: { $sum: 1 },
        paidOrders: paidOnly(1),
        completed: statusCount('completed'),
        pending: statusCount('pending'),
        refundedOrders: statusCount('refunded', 'partially_refunded'),
        failed: statusCount('failed'),
      },
    },
  ]);
  const zero = { gross: 0, refunds: 0, orders: 0, paidOrders: 0, completed: 0, pending: 0, refundedOrders: 0, failed: 0 };
  const { gross, refunds, orders, paidOrders, completed, pending, refundedOrders, failed } = row ?? zero;
  return { gross, refunds, net: gross - refunds, orders, paidOrders, completed, pending, refundedOrders, failed };
}

export async function salesSeries(orgId: Id, p: Period & { granularity: Granularity }, timezone: string, match: object = {}) {
  const rows = await SaleModel.aggregate<{ _id: DayString; gross: number; refunds: number; orders: number }>([
    { $match: { orgId, soldAt: within(p), status: { $in: PAID_STATUSES }, ...match } },
    { $group: { _id: dayOf('soldAt', timezone), gross: { $sum: '$total' }, refunds: { $sum: '$refunded' }, orders: { $sum: 1 } } },
  ]);
  return fillBuckets(rows.map(({ _id, ...r }) => ({ day: _id, ...r })), p, ['gross', 'refunds', 'orders'] as const).map(withNet);
}

/** Paid order lines by product or category. Line totals add up to the order totals. */
export async function salesByItem(orgId: Id, p: Pick<Period, 'start' | 'end'>, by: 'product' | 'category', match: object = {}, limit = 50) {
  const rows = await SaleModel.aggregate<{ _id: string | Id; name: string; category: string; amount: number; quantity: number; orders: number }>([
    { $match: { orgId, soldAt: within(p), status: { $in: PAID_STATUSES }, ...match } },
    { $unwind: '$items' },
    {
      $group: {
        _id: by === 'product' ? '$items.productId' : '$items.category',
        name: { $last: '$items.name' },
        category: { $last: '$items.category' },
        amount: { $sum: '$items.total' },
        quantity: { $sum: '$items.quantity' },
        orders: { $sum: 1 },
      },
    },
    { $sort: { amount: -1, _id: 1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => ({ key: String(r._id), name: by === 'product' ? r.name : String(r._id), category: r.category, amount: r.amount, quantity: r.quantity, orders: r.orders }));
}

export async function salesBy(orgId: Id, p: Pick<Period, 'start' | 'end'>, field: 'country' | 'customerId', match: object = {}, limit = 50) {
  const rows = await SaleModel.aggregate<{ _id: string | Id; amount: number; orders: number }>([
    { $match: { orgId, soldAt: within(p), status: { $in: PAID_STATUSES }, ...match } },
    { $group: { _id: `$${field}`, amount: { $sum: '$total' }, orders: { $sum: 1 } } },
    { $sort: { amount: -1, _id: 1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => ({ key: String(r._id), amount: r.amount, orders: r.orders }));
}
