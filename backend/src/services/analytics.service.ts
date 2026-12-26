import { CustomerModel, MrrEventModel, SaleModel, TransactionModel } from '../models/index.js';
import { addDays, addMonths, firstOfMonth } from '../utils/dates.js';
import type { OrgContext } from '../utils/endpoint.js';
import type { Id } from '../utils/ids.js';
import { divideMoney, growth, ratio } from '../utils/money.js';
import type { RangeInput } from '../validators/common.js';
import { requireFeature } from './context.service.js';
import { forecast } from './forecast.js';
import * as m from './metrics.service.js';
import { customerNames, productNames } from './names.service.js';
import { publicRange, resolveRange, trailingMonths, type Period, type Range } from './range.service.js';

/** A figure, its value in the period before, and the relative change. Rates change in points, so they have no growth. */
const compared = (value: number | null, previous: number | null, kind: 'amount' | 'rate' = 'amount') => ({
  value,
  previous,
  change: value === null || previous === null ? null : kind === 'rate' ? value - previous : growth(value, previous),
});

async function headline(orgId: Id, p: Period, spans: Awaited<ReturnType<typeof m.spanMonths>>) {
  const [money, mrr, customers, activeSubscriptions, paying, churn, sales] = await Promise.all([
    m.moneyTotals(orgId, p),
    m.mrrAt(orgId, p.end),
    m.customerCounts(orgId, p),
    m.activeSubscriptionsAt(orgId, p.end),
    m.payingCustomersAt(orgId, p.end),
    m.churnIn(orgId, p),
    m.salesTotals(orgId, p),
  ]);
  const arpu = divideMoney(mrr, paying);
  const monthlyChurn = m.averageMonthlyChurn(spans, p.to);
  return {
    revenue: money.net,
    grossRevenue: money.gross,
    refunds: money.refunds,
    mrr,
    arr: mrr * 12,
    customers: customers.total,
    newCustomers: customers.added,
    activeSubscriptions,
    churnRate: churn.rate,
    arpu,
    clv: arpu !== null && monthlyChurn ? Math.round(arpu / monthlyChurn) : null,
    sales: sales.gross,
    averageOrder: divideMoney(sales.gross, sales.paidOrders),
  };
}

export async function headlineCompared(orgId: Id, range: Range) {
  const spans = await m.spanMonths(orgId, range.timezone);
  const [now, before] = await Promise.all([headline(orgId, range, spans), headline(orgId, range.previous, spans)]);
  const figures = Object.fromEntries(
    (Object.keys(now) as (keyof typeof now)[]).map((key) => [key, compared(now[key], before[key], key === 'churnRate' ? 'rate' : 'amount')]),
  ) as Record<keyof typeof now, ReturnType<typeof compared>>;
  return { spans, figures: { ...figures, revenueGrowth: { value: figures.revenue.change, previous: null, change: null } } };
}

export async function overview(ctx: OrgContext, input: RangeInput) {
  const { orgId, permissions } = ctx;
  const zone = ctx.settings.timezone;
  const range = resolveRange(input, zone, ctx.entitlements);
  const year = trailingMonths(range.to, 12, zone);
  const [{ spans, figures }, revenue, monthlySales, plans, products, names, countries, acquisition, subscriptions, transactions, activity] = await Promise.all([
    headlineCompared(orgId, range),
    m.moneySeries(orgId, range, zone),
    m.salesSeries(orgId, year, zone),
    m.moneyBy(orgId, range, 'productId', { source: 'subscription' }, 6),
    m.salesByItem(orgId, range, 'product', {}, 8),
    productNames(orgId),
    m.moneyBy(orgId, range, 'country', {}, 8),
    m.acquisitionSeries(orgId, range, zone),
    m.subscriptionMonths(orgId, year, zone),
    permissions.includes('transactions:read') ? recentTransactions(orgId) : null,
    permissions.includes('customers:read') ? recentActivity(orgId) : null,
  ]);
  return {
    range: publicRange(range),
    figures,
    revenue,
    monthlySales,
    revenueByPlan: plans.map((p) => ({ key: p.key, name: names.get(p.key) ?? 'Removed product', net: p.net })),
    salesByProduct: products,
    revenueByCountry: countries,
    acquisition,
    subscriptions,
    retention: m.retentionByMonth(spans, year.from, year.to),
    recentTransactions: transactions,
    recentActivity: activity,
  };
}

async function recentTransactions(orgId: Id) {
  const rows = await TransactionModel.find({ orgId }).sort({ occurredAt: -1, _id: -1 }).limit(7).lean();
  const names = await customerNames(orgId, rows.map((r) => r.customerId));
  return rows.map((r) => ({
    id: String(r._id),
    reference: r.reference,
    type: r.type,
    source: r.source,
    amount: r.amount,
    status: r.status,
    occurredAt: r.occurredAt,
    customerId: String(r.customerId),
    customer: names.get(String(r.customerId))?.name ?? 'Unknown',
  }));
}

/** The latest sign-ups, orders and subscription changes, merged by time. */
export async function recentActivity(orgId: Id, customerId?: Id, limit = 7) {
  const own = customerId ? { orgId, customerId } : { orgId };
  const [customers, sales, events] = await Promise.all([
    customerId ? [] : CustomerModel.find({ orgId, archivedAt: null }).sort({ registeredAt: -1, _id: -1 }).limit(limit).lean(),
    SaleModel.find(own).sort({ soldAt: -1, _id: -1 }).limit(limit).lean(),
    MrrEventModel.find(own).sort({ at: -1, _id: -1 }).limit(limit).lean(),
  ]);
  const merged = [
    ...customers.map((c) => ({ at: c.registeredAt, kind: 'registered' as const, customerId: String(c._id), amount: null as number | null, detail: '' })),
    ...sales.map((s) => ({ at: s.soldAt, kind: 'order' as const, customerId: String(s.customerId), amount: s.total as number | null, detail: s.number })),
    ...events.map((e) => ({ at: e.at, kind: e.type, customerId: String(e.customerId), amount: e.delta as number | null, detail: '' })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit);
  const names = await customerNames(orgId, merged.map((r) => r.customerId));
  return merged.map((r) => ({ ...r, customer: names.get(r.customerId)?.name ?? 'Unknown' }));
}

export async function salesAnalytics(ctx: OrgContext, input: RangeInput & { country?: string; category?: string }) {
  if (input.country || input.category) requireFeature(ctx.entitlements, 'advanced_filtering');
  const { orgId } = ctx;
  const zone = ctx.settings.timezone;
  const range = resolveRange(input, zone, ctx.entitlements);
  const match = { ...(input.country ? { country: input.country } : {}), ...(input.category ? { 'items.category': input.category } : {}) };
  const [now, before, series, products, categories, countries, customers] = await Promise.all([
    m.salesTotals(orgId, range, match),
    m.salesTotals(orgId, range.previous, match),
    m.salesSeries(orgId, range, zone, match),
    m.salesByItem(orgId, range, 'product', match, 8),
    m.salesByItem(orgId, range, 'category', match, 8),
    m.salesBy(orgId, range, 'country', match, 10),
    ctx.permissions.includes('customers:read') ? m.salesBy(orgId, range, 'customerId', match, 8) : [],
  ]);
  const names = await customerNames(orgId, customers.map((c) => c.key));
  const both = (key: keyof m.SalesTotals) => compared(now[key], before[key]);
  return {
    range: publicRange(range),
    figures: {
      gross: both('gross'),
      net: both('net'),
      refunds: both('refunds'),
      orders: both('orders'),
      paidOrders: both('paidOrders'),
      completed: both('completed'),
      pending: both('pending'),
      refundedOrders: both('refundedOrders'),
      failed: both('failed'),
      averageOrder: compared(divideMoney(now.gross, now.paidOrders), divideMoney(before.gross, before.paidOrders)),
      growth: { value: growth(now.gross, before.gross), previous: null, change: null },
    },
    series,
    byProduct: products,
    byCategory: categories,
    byCountry: countries,
    byCustomer: customers.map((c) => ({ ...c, name: names.get(c.key)?.name ?? 'Unknown' })),
  };
}

/** Monthly rows added up into quarters or years. MRR is the value at the end of the period, not a sum. */
export function foldPeriods<T extends { date: string; gross: number; refunds: number; net: number; mrr: number }>(months: T[], size: 'month' | 'quarter' | 'year') {
  const label = (date: string) => (size === 'month' ? date.slice(0, 7) : size === 'year' ? date.slice(0, 4) : `${date.slice(0, 4)}-Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`);
  const rows = new Map<string, { period: string; gross: number; refunds: number; net: number; mrr: number }>();
  for (const month of months) {
    const period = label(month.date);
    const row = rows.get(period) ?? { period, gross: 0, refunds: 0, net: 0, mrr: 0 };
    rows.set(period, { period, gross: row.gross + month.gross, refunds: row.refunds + month.refunds, net: row.net + month.net, mrr: month.mrr });
  }
  const list = [...rows.values()];
  return list.map((row, i) => ({ ...row, growth: i ? growth(row.net, list[i - 1]!.net) : null }));
}

export async function revenueAnalytics(ctx: OrgContext, input: RangeInput) {
  const { orgId } = ctx;
  const zone = ctx.settings.timezone;
  const range = resolveRange(input, zone, ctx.entitlements);
  const months = trailingMonths(range.to, 24, zone);
  const complete = { from: addMonths(firstOfMonth(range.to), -12), to: addDays(firstOfMonth(range.to), -1) };
  const [now, before, mrrNow, mrrBefore, movement, monthMoney, monthMrr, planMoney, planMrr, names, customers, statuses, refundCount, sources] = await Promise.all([
    m.moneyTotals(orgId, range),
    m.moneyTotals(orgId, range.previous),
    m.mrrAt(orgId, range.end),
    m.mrrAt(orgId, range.start),
    m.mrrMovement(orgId, range),
    m.moneySeries(orgId, months, zone),
    m.mrrSeries(orgId, months, zone),
    m.moneyBy(orgId, range, 'productId', { source: 'subscription' }, 10),
    m.mrrByPlan(orgId),
    productNames(orgId),
    m.moneyBy(orgId, range, 'customerId', {}, 8),
    m.chargesByStatus(orgId, range),
    TransactionModel.countDocuments({ orgId, type: 'refund', status: 'succeeded', occurredAt: { $gte: range.start, $lt: range.end } }),
    m.moneyBy(orgId, range, 'source'),
  ]);
  const people = await customerNames(orgId, customers.map((c) => c.key));
  const history = monthMoney.map((row, i) => ({ ...row, mrr: monthMrr[i]!.mrr }));
  const planIds = [...new Set([...planMrr.map((p) => p.productId), ...planMoney.map((p) => p.key)])];
  return {
    range: publicRange(range),
    figures: {
      mrr: compared(mrrNow, mrrBefore),
      arr: compared(mrrNow * 12, mrrBefore * 12),
      gross: compared(now.gross, before.gross),
      net: compared(now.net, before.net),
      refunds: compared(now.refunds, before.refunds),
      refundRate: compared(ratio(now.refunds, now.gross), ratio(before.refunds, before.gross), 'rate'),
      growth: { value: growth(now.net, before.net), previous: null, change: null },
    },
    refundCount,
    movement,
    mrrSeries: monthMrr.slice(-12),
    history: history.slice(-12),
    periods: { month: foldPeriods(history.slice(-13), 'month').slice(-12), quarter: foldPeriods(history, 'quarter').slice(-8), year: foldPeriods(history, 'year') },
    /** The last twelve months next to the twelve before them. */
    yearOverYear: history.slice(-12).map((row, i) => ({ date: row.date, current: row.net, previous: history[i]!.net })),
    byPlan: planIds.map((id) => {
      const mrr = planMrr.find((p) => p.productId === id);
      return { key: id, name: names.get(id) ?? 'Removed product', mrr: mrr?.mrr ?? 0, subscriptions: mrr?.count ?? 0, net: planMoney.find((p) => p.key === id)?.net ?? 0 };
    }),
    bySource: sources,
    byCustomer: customers.map((c) => ({ key: c.key, name: people.get(c.key)?.name ?? 'Unknown', net: c.net })),
    byStatus: statuses,
    forecast: forecast(monthMoney.filter((r) => r.date >= complete.from && r.date <= complete.to)),
  };
}

export async function customerAnalytics(ctx: OrgContext, input: RangeInput) {
  const { orgId } = ctx;
  const zone = ctx.settings.timezone;
  const range = resolveRange(input, zone, ctx.entitlements);
  const year = trailingMonths(range.to, 12, zone);
  const [spans, acquisition, byStatus, byCountry, now, before, churn, churnBefore] = await Promise.all([
    m.spanMonths(orgId, zone),
    m.acquisitionSeries(orgId, range, zone),
    m.customersBy(orgId, 'status'),
    m.customersBy(orgId, 'country'),
    m.customerCounts(orgId, range),
    m.customerCounts(orgId, range.previous),
    m.churnIn(orgId, range),
    m.churnIn(orgId, range.previous),
  ]);
  return {
    range: publicRange(range),
    figures: {
      customers: compared(now.total, before.total),
      newCustomers: compared(now.added, before.added),
      churnRate: compared(churn.rate, churnBefore.rate, 'rate'),
      lost: compared(churn.lost, churnBefore.lost),
    },
    acquisition,
    byStatus,
    byCountry: byCountry.slice(0, 10),
    retention: m.retentionByMonth(spans, year.from, year.to),
    // Which customers stay is advanced analytics; how many there are is not.
    cohorts: ctx.entitlements.features.includes('advanced_analytics') ? m.cohortTable(spans, range.to, 12) : null,
  };
}

