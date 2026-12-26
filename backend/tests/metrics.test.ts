import { beforeAll, describe, expect, it } from 'vitest';
import { foldPeriods } from '../src/services/analytics.service.js';
import { forecast } from '../src/services/forecast.js';
import { priceOrder } from '../src/services/sale.service.js';
import * as m from '../src/services/metrics.service.js';
import { resolveRange } from '../src/services/range.service.js';
import { addMonths, addPeriod, bucketsBetween, dayIn, startOfDay } from '../src/utils/dates.js';
import { parseCsv } from '../src/utils/csvParse.js';
import { toCsv } from '../src/utils/csv.js';
import { growth, monthlyAmount, parseDecimal, ratio, toDecimal } from '../src/utils/money.js';
import { Client, daysAgo, makeCustomer, makeOrg, makeProduct, makeSale, models, newId, useDatabase } from './helpers.js';

useDatabase();
const NOW = new Date('2026-06-15T12:00:00Z');
const at = (iso: string) => new Date(iso);

describe('money and dates', () => {
  it('normalizes prices to a month', () => {
    expect(monthlyAmount(4900, 'month')).toBe(4900);
    expect(monthlyAmount(12_000, 'year')).toBe(1000);
    expect(monthlyAmount(19_000, 'year')).toBe(1583);
  });
  it('has no result where there is nothing to divide by', () => {
    expect(ratio(3, 0)).toBeNull();
    expect(growth(500, 0)).toBeNull();
    expect(growth(50, 100)).toBe(-0.5);
  });
  it('reads and writes amounts without floating point', () => {
    expect(parseDecimal('1,234.5')).toBe(123_450);
    expect(parseDecimal('19.99')).toBe(1999);
    for (const bad of ['', 'abc', '1.999', '-5', '1e5']) expect(parseDecimal(bad)).toBeNull();
    expect(toDecimal(-5)).toBe('-0.05');
  });
  it('knows time zones, daylight saving and short months', () => {
    expect(startOfDay('2026-03-08', 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z');
    expect(startOfDay('2026-03-09', 'America/New_York').toISOString()).toBe('2026-03-09T04:00:00.000Z');
    expect(dayIn('Asia/Karachi', at('2026-01-31T20:00:00Z'))).toBe('2026-02-01');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addPeriod(at('2024-02-29T10:00:00Z'), 'year').toISOString()).toBe('2025-02-28T10:00:00.000Z');
    expect(bucketsBetween('2026-01-15', '2026-03-02', 'month')).toEqual(['2026-01-01', '2026-02-01', '2026-03-01']);
  });
  it('compares a range with the right period before', () => {
    const range = (input: object) => resolveRange({ range: '30d', ...input } as never, 'UTC', undefined, NOW);
    expect(range({ range: '7d' })).toMatchObject({ from: '2026-06-09', to: '2026-06-15', days: 7, previous: { from: '2026-06-02', to: '2026-06-08' } });
    expect(range({ range: 'month' })).toMatchObject({ from: '2026-06-01', previous: { from: '2026-05-01', to: '2026-05-15' } });
    expect(range({ range: 'year' })).toMatchObject({ from: '2026-01-01', previous: { from: '2025-01-01', to: '2025-06-15' }, granularity: 'week' });
    expect(() => range({ range: 'custom', from: '2026-02-01', to: '2026-01-01' })).toThrow();
  });
  it('spreads a discount so the lines add up exactly', () => {
    const line = (price: number, quantity = 1) => ({ product: { _id: newId(), name: 'P', category: 'C', price }, quantity });
    for (const [lines, discount] of [[[line(333), line(333), line(334)], 100], [[line(1000), line(1)], 1000], [[line(1, 3)], 3], [[line(0), line(0)], 0]] as const) {
      const { items, total, subtotal } = priceOrder([...lines], discount);
      expect(total).toBe(subtotal - discount);
      expect(items.reduce((n, i) => n + i.total, 0)).toBe(total);
      expect(items.every((i) => i.total >= 0 && Number.isInteger(i.total))).toBe(true);
    }
    expect(() => priceOrder([line(100)], 101)).toThrow();
  });
  it('forecasts a straight line, and nothing from too little history', () => {
    const months = [100, 200, 300, 400].map((n, i) => ({ date: addMonths('2026-01-01', i), net: n * 100 }));
    expect(forecast(months)).toEqual([50_000, 60_000, 70_000].map((value, i) => ({ date: addMonths('2026-05-01', i), value, low: value, high: value })));
    expect(forecast(months.slice(0, 3))).toEqual([]);
    expect(forecast(months.map((x) => ({ ...x, net: 50_000 - x.net }))).at(-1)!.value).toBe(0);
  });
  it('adds months up into quarters and years, with MRR as the closing value', () => {
    const months = bucketsBetween('2026-01-01', '2026-06-01', 'month').map((date, i) => ({ date, gross: 10, refunds: 1, net: 9, mrr: i }));
    expect(foldPeriods(months, 'quarter')).toEqual([
      { period: '2026-Q1', gross: 30, refunds: 3, net: 27, mrr: 2, growth: null },
      { period: '2026-Q2', gross: 30, refunds: 3, net: 27, mrr: 5, growth: 0 },
    ]);
    expect(foldPeriods(months, 'year')).toHaveLength(1);
  });
  it('protects spreadsheets from formulas and reads quoted CSV', () => {
    expect(toCsv([['=1+1', '-5.00', 'a "b", c']])).toBe('\uFEFF\'=1+1,-5.00,"a ""b"", c"\r\n');
    expect(parseCsv('\uFEFFa,b\r\n"x\ny","say ""hi"""\n\n')).toEqual([['a', 'b'], ['x\ny', 'say "hi"']]);
  });
});

describe('recurring revenue', () => {
  const orgId = newId();
  const [basic, plus] = [newId(), newId()];
  const june = { start: at('2026-06-01T00:00:00Z'), end: at('2026-07-01T00:00:00Z') };
  const subscription = (customerId: ReturnType<typeof newId>, start: string | null, end: string | null, mrr = 1000) => ({
    orgId, customerId, productId: basic, planName: 'Basic', interval: 'month', amount: 1000, mrr: end || !start ? 0 : mrr, status: end ? 'canceled' : start ? 'active' : 'trialing',
    startedAt: at(start ?? '2026-06-10T00:00:00Z'), activatedAt: start ? at(start) : null, canceledAt: end ? at(end) : null, currentPeriodStart: at('2026-06-01T00:00:00Z'), currentPeriodEnd: at('2026-07-01T00:00:00Z'),
  });
  const returning = newId();

  beforeAll(async () => {
    const event = (type: string, delta: number, date: string) => ({ orgId, subscriptionId: newId(), customerId: newId(), productId: plus, type, delta, at: at(date) });
    await models.MrrEventModel.insertMany([
      event('new', 10_000, '2026-04-10T00:00:00Z'),
      event('new', 5000, '2026-06-02T00:00:00Z'),
      event('expansion', 2000, '2026-06-03T00:00:00Z'),
      event('contraction', -500, '2026-06-04T00:00:00Z'),
      event('churn', -3000, '2026-06-30T23:59:59Z'),
      event('new', 9999, '2026-07-01T00:00:00Z'),
    ]);
    await models.CustomerSubscriptionModel.insertMany([
      subscription(newId(), '2026-03-05T00:00:00Z', null),
      subscription(newId(), '2026-04-05T00:00:00Z', null),
      subscription(newId(), '2026-04-06T00:00:00Z', '2026-06-20T00:00:00Z'),
      subscription(newId(), '2026-06-05T00:00:00Z', null),
      subscription(newId(), null, null),
      // Left and came back: one customer who stayed, not one lost and one new.
      subscription(returning, '2026-03-01T00:00:00Z', '2026-06-10T00:00:00Z'),
      subscription(returning, '2026-06-12T00:00:00Z', null),
    ]);
  });

  it('adds up new, expansion, contraction and churned MRR', async () => {
    expect(await m.mrrMovement(orgId, june)).toEqual({ new: 5000, expansion: 2000, reactivation: 0, contraction: -500, churn: -3000, net: 3500 });
    expect(await m.mrrAt(orgId, june.start)).toBe(10_000);
    expect(await m.mrrAt(orgId, june.end)).toBe(13_500);
  });
  it('ends every point of the MRR line at the MRR of that moment', async () => {
    const range = { ...resolveRange({ range: 'custom', from: '2026-04-01', to: '2026-06-30' }, 'UTC'), granularity: 'month' as const };
    expect((await m.mrrSeries(orgId, range, 'UTC')).map((r) => [r.date, r.net, r.mrr])).toEqual([['2026-04-01', 10_000, 10_000], ['2026-05-01', 0, 10_000], ['2026-06-01', 3500, 13_500]]);
  });
  it('counts churn by customer, leaving out trials and people who came back', async () => {
    expect(await m.churnIn(orgId, june)).toEqual({ atStart: 4, lost: 1, rate: 0.25 });
    expect(await m.payingCustomersAt(orgId, june.end)).toBe(4);
    expect(await m.activeSubscriptionsAt(orgId, june.end)).toBe(4);
    expect(await m.churnIn(orgId, { start: at('2020-01-01T00:00:00Z'), end: at('2020-02-01T00:00:00Z') })).toEqual({ atStart: 0, lost: 0, rate: null });
  });
  it('works out retention, average churn and cohorts from the same customers', async () => {
    const spans = await m.spanMonths(orgId, 'UTC');
    expect(m.retentionByMonth(spans, '2026-05-01', '2026-06-01')).toEqual([{ date: '2026-05-01', atStart: 4, lost: 0, retention: 1 }, { date: '2026-06-01', atStart: 4, lost: 1, retention: 0.75 }]);
    expect(m.averageMonthlyChurn(spans, '2026-07-10')).toBeCloseTo(1 / (2 + 4 + 4));
    const april = m.cohortTable(spans, '2026-06-30', 3)[0]!;
    expect(april).toEqual({ cohort: '2026-04-01', size: 2, retained: [1, 1, 0.5] });
  });
});

describe('dashboard figures through the API', () => {
  let client: Client;
  let sale: string;
  beforeAll(async () => {
    ({ client } = await makeOrg('enterprise'));
    const [customer, product, plan] = [await makeCustomer(client), await makeProduct(client, { price: 10_000 }), await makeProduct(client, { billing: 'recurring', price: 3000, annualPrice: 30_000 })];
    sale = await makeSale(client, customer, product, { items: [{ productId: product, quantity: 3 }] });
    await makeSale(client, customer, product, { status: 'failed', failureReason: 'Declined' });
    await makeSale(client, customer, product, { status: 'pending' });
    await makeSale(client, customer, product, { soldAt: daysAgo(40).toISOString() });
    await client.post('/subscriptions', { customerId: customer, productId: plan, interval: 'year' });
    await client.post(`/sales/${sale}/refund`, { amount: 5000 });
  });

  it('keeps one-time sales out of MRR, and failed and pending payments out of revenue', async () => {
    const { figures } = (await client.get('/analytics/overview', { range: '30d' })).body.data;
    expect(figures.revenue).toEqual({ value: 30_000 - 5000 + 30_000, previous: 10_000, change: 4.5 });
    expect(figures.mrr.value).toBe(2500);
    expect(figures.arr.value).toBe(30_000);
    expect(figures.sales.value).toBe(30_000);
    expect(figures.averageOrder.value).toBe(30_000);
    expect(figures.arpu.value).toBe(2500);
    expect(figures.churnRate.value).toBeNull();
    expect(figures.clv.value).toBeNull();
  });
  it('counts orders by status', async () => {
    const { figures, byProduct } = (await client.get('/analytics/sales', { range: '7d' })).body.data;
    expect(Object.fromEntries(['gross', 'refunds', 'net', 'orders', 'paidOrders', 'completed', 'pending', 'refundedOrders', 'failed'].map((k) => [k, figures[k].value]))).toEqual({ gross: 30_000, refunds: 5000, net: 25_000, orders: 3, paidOrders: 1, completed: 0, pending: 1, refundedOrders: 1, failed: 1 });
    expect(byProduct[0]).toMatchObject({ amount: 30_000, quantity: 3 });
  });
  it('answers with zeros and gaps for an organization without data', async () => {
    const empty = await makeOrg('enterprise');
    const paths = ['/analytics/overview', '/analytics/sales', '/analytics/revenue', '/analytics/customers'];
    for (const path of paths) for (const range of ['today', '7d', '30d', '90d', 'month', 'year']) expect((await empty.client.get(path, { range })).status, `${path} ${range}`).toBe(200);
    const revenue = (await empty.client.get('/analytics/revenue')).body.data;
    expect(revenue).toMatchObject({ forecast: [], figures: { net: { value: 0, change: null }, refundRate: { value: null } } });
    expect((await empty.client.get('/analytics/overview', { range: 'custom', from: '2026-01-01', to: '2026-01-31' })).body.data.revenue).toHaveLength(31);
  });
});
