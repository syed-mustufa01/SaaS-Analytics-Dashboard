import type { Feature } from '../config/entitlements.js';
import type { Permission } from '../config/permissions.js';
import { addDays, addMonths, daysBetween, startOfDay } from '../utils/dates.js';
import { countryName } from '../utils/countries.js';
import { toCsv } from '../utils/csv.js';
import type { OrgContext, RequestMeta } from '../utils/endpoint.js';
import { forbidden, invalid } from '../utils/errors.js';
import { divideMoney, growth, ratio, toDecimal } from '../utils/money.js';
import type { RangeInput } from '../validators/common.js';
import { foldPeriods, headlineCompared } from './analytics.service.js';
import { audit } from './audit.service.js';
import { requireFeature } from './context.service.js';
import * as m from './metrics.service.js';
import { customerNames, productNames } from './names.service.js';
import { publicRange, resolveRange, type Period, type Range } from './range.service.js';

export type Format = 'money' | 'number' | 'percent' | 'text' | 'date' | 'month';
export type Cell = string | number | null;
export interface Section {
  title: string;
  note?: string;
  chart?: { kind: 'bar' | 'line'; x: string; y: string[] };
  columns: { key: string; label: string; format: Format }[];
  rows: Record<string, Cell>[];
}
export interface Figure {
  label: string;
  value: number | null;
  format: Format;
  change?: number | null;
}
export interface Report {
  type: ReportType;
  title: string;
  organization: string;
  currency: string;
  range: ReturnType<typeof publicRange>;
  filters: string[];
  generatedAt: Date;
  figures: Figure[];
  sections: Section[];
}

/** What each report needs. Reading a report never shows more than its pages would. */
export const REPORTS = {
  sales: { title: 'Sales performance', feature: 'standard_reports', needs: ['sales:read'] },
  products: { title: 'Product performance', feature: 'standard_reports', needs: ['sales:read', 'products:read'] },
  acquisition: { title: 'Customer acquisition', feature: 'standard_reports', needs: ['customers:read'] },
  monthly: { title: 'Monthly business summary', feature: 'standard_reports', needs: ['analytics:read'] },
  revenue: { title: 'Revenue', feature: 'custom_reports', needs: ['revenue:read'] },
  retention: { title: 'Customer retention', feature: 'custom_reports', needs: ['customers:read', 'subscriptions:read'] },
  subscriptions: { title: 'Subscription performance', feature: 'custom_reports', needs: ['subscriptions:read', 'revenue:read'] },
  churn: { title: 'Churn analysis', feature: 'custom_reports', needs: ['subscriptions:read', 'revenue:read'] },
  annual: { title: 'Annual business summary', feature: 'custom_reports', needs: ['analytics:read', 'revenue:read'] },
  custom: { title: 'Custom date range', feature: 'custom_reports', needs: ['analytics:read'] },
} satisfies Record<string, { title: string; feature: Feature; needs: Permission[] }>;
export type ReportType = keyof typeof REPORTS;
export const REPORT_TYPES = Object.keys(REPORTS) as ReportType[];

export interface ReportInput extends RangeInput {
  type: ReportType;
  month?: string;
  year?: number;
  country?: string;
  category?: string;
}

const col = (key: string, label: string, format: Format) => ({ key, label, format });
const DATE_LABEL = { day: 'Day', week: 'Week from', month: 'Month' } as const;
const dateCol = (range: Range) => col('date', DATE_LABEL[range.granularity], range.granularity === 'month' ? 'month' : 'date');
const figure = (label: string, value: number | null, format: Format, change?: number | null): Figure => ({ label, value, format, ...(change === undefined ? {} : { change }) });

function reportRange(ctx: OrgContext, input: ReportInput): Range {
  const zone = ctx.settings.timezone;
  const whole = (from: string, to: string, previousFrom: string, previousTo: string): Range => {
    const period = (a: string, b: string): Period => ({ from: a, to: b, start: startOfDay(a, zone), end: startOfDay(addDays(b, 1), zone), days: daysBetween(a, b) + 1 });
    return { ...period(from, to), previous: period(previousFrom, previousTo), granularity: input.type === 'annual' ? 'month' : 'day', timezone: zone };
  };
  if (input.type === 'monthly') {
    if (!input.month) throw invalid('month', 'Choose a month.');
    const from = `${input.month}-01`;
    return whole(from, addDays(addMonths(from, 1), -1), addMonths(from, -1), addDays(from, -1));
  }
  if (input.type === 'annual') {
    if (!input.year) throw invalid('year', 'Choose a year.');
    return whole(`${input.year}-01-01`, `${input.year}-12-31`, `${input.year - 1}-01-01`, `${input.year - 1}-12-31`);
  }
  return resolveRange(input, zone, ctx.entitlements);
}

// ------------------------------------------------------------- sections

const salesMatch = (input: ReportInput) => ({ ...(input.country ? { country: input.country } : {}), ...(input.category ? { 'items.category': input.category } : {}) });

async function salesParts(ctx: OrgContext, range: Range, match: object) {
  const [now, before, series] = await Promise.all([m.salesTotals(ctx.orgId, range, match), m.salesTotals(ctx.orgId, range.previous, match), m.salesSeries(ctx.orgId, range, range.timezone, match)]);
  const figures = [
    figure('Gross sales', now.gross, 'money', growth(now.gross, before.gross)),
    figure('Net sales', now.net, 'money', growth(now.net, before.net)),
    figure('Orders', now.orders, 'number', growth(now.orders, before.orders)),
    figure('Average order value', divideMoney(now.gross, now.paidOrders), 'money'),
  ];
  const overTime: Section = {
    title: 'Sales over time',
    chart: { kind: 'bar', x: 'date', y: ['gross'] },
    columns: [dateCol(range), col('orders', 'Paid orders', 'number'), col('gross', 'Gross', 'money'), col('refunds', 'Refunded', 'money'), col('net', 'Net', 'money')],
    rows: series.map((r) => ({ date: r.date, orders: r.orders, gross: r.gross, refunds: r.refunds, net: r.net })),
  };
  const status: Section = {
    title: 'Orders by status',
    columns: [col('status', 'Status', 'text'), col('count', 'Orders', 'number')],
    rows: [
      { status: 'Completed', count: now.completed },
      { status: 'Pending', count: now.pending },
      { status: 'Refunded, fully or partly', count: now.refundedOrders },
      { status: 'Failed', count: now.failed },
    ],
  };
  return { figures, overTime, status, now };
}

async function itemSection(ctx: OrgContext, range: Range, by: 'product' | 'category', match: object, limit = 25): Promise<Section> {
  const rows = await m.salesByItem(ctx.orgId, range, by, match, limit);
  const total = rows.reduce((n, r) => n + r.amount, 0);
  return {
    title: by === 'product' ? 'Sales by product' : 'Sales by category',
    chart: { kind: 'bar', x: 'name', y: ['amount'] },
    columns: [col('name', by === 'product' ? 'Product' : 'Category', 'text'), col('quantity', 'Units', 'number'), col('orders', 'Orders', 'number'), col('amount', 'Sales', 'money'), col('share', 'Share', 'percent')],
    rows: rows.map((r) => ({ name: r.name, quantity: r.quantity, orders: r.orders, amount: r.amount, share: ratio(r.amount, total) })),
  };
}

async function countrySection(ctx: OrgContext, range: Range, match: object): Promise<Section> {
  const rows = await m.salesBy(ctx.orgId, range, 'country', match, 25);
  return { title: 'Sales by country', columns: [col('country', 'Country', 'text'), col('orders', 'Orders', 'number'), col('amount', 'Sales', 'money')], rows: rows.map((r) => ({ country: countryName(r.key), orders: r.orders, amount: r.amount })) };
}

async function customerSalesSection(ctx: OrgContext, range: Range, match: object): Promise<Section[]> {
  if (!ctx.permissions.includes('customers:read')) return [];
  const rows = await m.salesBy(ctx.orgId, range, 'customerId', match, 15);
  const names = await customerNames(ctx.orgId, rows.map((r) => r.key));
  return [{ title: 'Largest customers', columns: [col('customer', 'Customer', 'text'), col('orders', 'Orders', 'number'), col('amount', 'Sales', 'money')], rows: rows.map((r) => ({ customer: names.get(r.key)?.name ?? 'Unknown', orders: r.orders, amount: r.amount })) }];
}

async function revenueSection(ctx: OrgContext, range: Range): Promise<Section> {
  const [money, mrr] = await Promise.all([m.moneySeries(ctx.orgId, range, range.timezone), m.mrrSeries(ctx.orgId, range, range.timezone)]);
  return {
    title: 'Revenue over time',
    note: 'Refunds are counted on the day they were paid out. MRR is the value at the end of each row.',
    chart: { kind: 'line', x: 'date', y: ['net'] },
    columns: [dateCol(range), col('gross', 'Gross', 'money'), col('refunds', 'Refunds', 'money'), col('net', 'Net', 'money'), col('mrr', 'MRR', 'money')],
    rows: money.map((r, i) => ({ date: r.date, gross: r.gross, refunds: r.refunds, net: r.net, mrr: mrr[i]!.mrr })),
  };
}

async function planSection(ctx: OrgContext, range: Range): Promise<Section> {
  const [mrr, money, names] = await Promise.all([m.mrrByPlan(ctx.orgId), m.moneyBy(ctx.orgId, range, 'productId', { source: 'subscription' }), productNames(ctx.orgId)]);
  const ids = [...new Set([...mrr.map((r) => r.productId), ...money.map((r) => r.key)])];
  return {
    title: 'Subscription plans',
    note: 'Subscribers and MRR are as of now; revenue is for the period.',
    chart: { kind: 'bar', x: 'plan', y: ['mrr'] },
    columns: [col('plan', 'Plan', 'text'), col('subscribers', 'Subscribers', 'number'), col('mrr', 'MRR', 'money'), col('net', 'Net revenue', 'money')],
    rows: ids.map((id) => ({ plan: names.get(id) ?? 'Removed product', subscribers: mrr.find((r) => r.productId === id)?.count ?? 0, mrr: mrr.find((r) => r.productId === id)?.mrr ?? 0, net: money.find((r) => r.key === id)?.net ?? 0 })),
  };
}

async function movementSection(ctx: OrgContext, range: Range): Promise<Section> {
  const rows = await m.mrrSeries(ctx.orgId, range, range.timezone);
  return {
    title: 'MRR movement',
    chart: { kind: 'line', x: 'date', y: ['mrr'] },
    columns: [dateCol(range), ...m.MOVEMENT_KEYS.map((k) => col(k, k[0]!.toUpperCase() + k.slice(1), 'money')), col('net', 'Net new', 'money'), col('mrr', 'MRR', 'money')],
    rows: rows.map((r) => ({ ...r })),
  };
}

async function acquisitionSections(ctx: OrgContext, range: Range): Promise<Section[]> {
  const [series, countries] = await Promise.all([m.acquisitionSeries(ctx.orgId, range, range.timezone), m.customersBy(ctx.orgId, 'country')]);
  return [
    { title: 'New customers', chart: { kind: 'bar', x: 'date', y: ['customers'] }, columns: [dateCol(range), col('customers', 'New customers', 'number')], rows: series.map((r) => ({ ...r })) },
    { title: 'Customers by country', note: 'All customers that are not archived.', columns: [col('country', 'Country', 'text'), col('count', 'Customers', 'number')], rows: countries.slice(0, 25).map((r) => ({ country: countryName(r.key), count: r.count })) },
  ];
}

const retentionSection = (spans: Awaited<ReturnType<typeof m.spanMonths>>, range: Range): Section => ({
  title: 'Retention by month',
  note: 'Paying customers at the start of a month, and the share still paying at its end.',
  chart: { kind: 'line', x: 'date', y: ['retention'] },
  columns: [col('date', 'Month', 'month'), col('atStart', 'At start', 'number'), col('lost', 'Lost', 'number'), col('retention', 'Retention', 'percent')],
  rows: m.retentionByMonth(spans, range.from, range.to).map((r) => ({ ...r })),
});

// -------------------------------------------------------------- reports

type Content = Pick<Report, 'figures' | 'sections'>;
const BUILD: Record<ReportType, (ctx: OrgContext, range: Range, input: ReportInput) => Promise<Content>> = {
  async sales(ctx, range, input) {
    const match = salesMatch(input);
    const parts = await salesParts(ctx, range, match);
    const [category, country, customers] = await Promise.all([itemSection(ctx, range, 'category', match), countrySection(ctx, range, match), customerSalesSection(ctx, range, match)]);
    return { figures: parts.figures, sections: [parts.overTime, parts.status, category, country, ...customers] };
  },
  async products(ctx, range, input) {
    const match = salesMatch(input);
    const [parts, product, category] = await Promise.all([salesParts(ctx, range, match), itemSection(ctx, range, 'product', match), itemSection(ctx, range, 'category', match)]);
    const best = product.rows[0];
    return { figures: [parts.figures[0]!, figure('Products sold', product.rows.length, 'number'), figure('Units sold', product.rows.reduce((n, r) => n + Number(r.quantity), 0), 'number'), figure('Share of the best seller', (best?.share as number) ?? null, 'percent')], sections: [product, category] };
  },
  async acquisition(ctx, range) {
    const [now, before, sections] = await Promise.all([m.customerCounts(ctx.orgId, range), m.customerCounts(ctx.orgId, range.previous), acquisitionSections(ctx, range)]);
    return { figures: [figure('New customers', now.added, 'number', growth(now.added, before.added)), figure('Customers in total', now.total, 'number', growth(now.total, before.total)), figure('New per day', now.added / range.days, 'number')], sections };
  },
  async revenue(ctx, range) {
    const [now, before, mrr, overTime, plans, statuses] = await Promise.all([m.moneyTotals(ctx.orgId, range), m.moneyTotals(ctx.orgId, range.previous), m.mrrAt(ctx.orgId, range.end), revenueSection(ctx, range), planSection(ctx, range), m.chargesByStatus(ctx.orgId, range)]);
    return {
      figures: [figure('Net revenue', now.net, 'money', growth(now.net, before.net)), figure('Gross revenue', now.gross, 'money', growth(now.gross, before.gross)), figure('Refunds', now.refunds, 'money'), figure('MRR at the end', mrr, 'money')],
      sections: [overTime, plans, { title: 'Payments by status', columns: [col('status', 'Status', 'text'), col('count', 'Payments', 'number'), col('amount', 'Amount', 'money')], rows: statuses.map((s) => ({ status: s.status[0]!.toUpperCase() + s.status.slice(1), count: s.count, amount: s.amount })) }],
    };
  },
  async retention(ctx, range) {
    const [spans, churn] = await Promise.all([m.spanMonths(ctx.orgId, range.timezone), m.churnIn(ctx.orgId, range)]);
    const cohorts = m.cohortTable(spans, range.to, 12);
    return {
      figures: [figure('Paying at the start', churn.atStart, 'number'), figure('Lost in the period', churn.lost, 'number'), figure('Retention', churn.rate === null ? null : 1 - churn.rate, 'percent'), figure('Average monthly churn', m.averageMonthlyChurn(spans, range.to), 'percent')],
      sections: [
        retentionSection(spans, range),
        {
          title: 'Cohorts',
          note: 'Customers by the month they first paid, and the share still paying after that many months.',
          columns: [col('cohort', 'First paid', 'month'), col('size', 'Customers', 'number'), ...[1, 3, 6, 9, 11].map((n) => col(`m${n}`, `${n} mo`, 'percent'))],
          rows: cohorts.map((c) => ({ cohort: c.cohort, size: c.size, ...Object.fromEntries([1, 3, 6, 9, 11].map((n) => [`m${n}`, c.retained[n] ?? null])) })),
        },
      ],
    };
  },
  async subscriptions(ctx, range) {
    const [mrr, before, active, movement, plans, months] = await Promise.all([m.mrrAt(ctx.orgId, range.end), m.mrrAt(ctx.orgId, range.start), m.activeSubscriptionsAt(ctx.orgId, range.end), movementSection(ctx, range), planSection(ctx, range), m.mrrMovement(ctx.orgId, range)]);
    return { figures: [figure('MRR', mrr, 'money', growth(mrr, before)), figure('ARR', mrr * 12, 'money'), figure('Active subscriptions', active, 'number'), figure('Net new MRR', months.net, 'money')], sections: [plans, movement] };
  },
  async churn(ctx, range) {
    const [spans, churn, movement, before, series] = await Promise.all([m.spanMonths(ctx.orgId, range.timezone), m.churnIn(ctx.orgId, range), m.mrrMovement(ctx.orgId, range), m.mrrAt(ctx.orgId, range.start), m.mrrSeries(ctx.orgId, range, range.timezone)]);
    const lost = -movement.churn;
    return {
      figures: [figure('Customer churn', churn.rate, 'percent'), figure('Customers lost', churn.lost, 'number'), figure('Churned MRR', lost, 'money'), figure('Gross MRR churn', ratio(lost - movement.contraction, before), 'percent')],
      sections: [
        { title: 'Lost recurring revenue', chart: { kind: 'bar', x: 'date', y: ['churn'] }, columns: [dateCol(range), col('churn', 'Churned MRR', 'money'), col('contraction', 'Contraction', 'money')], rows: series.map((r) => ({ date: r.date, churn: Math.abs(r.churn), contraction: Math.abs(r.contraction) })) },
        retentionSection(spans, range),
      ],
    };
  },
  monthly: (ctx, range, input) => summary(ctx, range, input),
  custom: (ctx, range, input) => summary(ctx, range, input),
  async annual(ctx, range, input) {
    const content = await summary(ctx, range, input);
    const [money, mrr] = await Promise.all([m.moneySeries(ctx.orgId, range, range.timezone), m.mrrSeries(ctx.orgId, range, range.timezone)]);
    const quarters = foldPeriods(money.map((r, i) => ({ ...r, mrr: mrr[i]!.mrr })), 'quarter');
    content.sections.unshift({ title: 'Quarters', columns: [col('period', 'Quarter', 'text'), col('gross', 'Gross', 'money'), col('refunds', 'Refunds', 'money'), col('net', 'Net', 'money'), col('growth', 'Growth', 'percent'), col('mrr', 'MRR at the end', 'money')], rows: quarters });
    return content;
  },
};

/** The business in one report. Parts this role may not see are left out. */
async function summary(ctx: OrgContext, range: Range, input: ReportInput): Promise<Content> {
  const can = (p: Permission) => ctx.permissions.includes(p);
  const match = salesMatch(input);
  const { figures: f } = await headlineCompared(ctx.orgId, range);
  const sections = await Promise.all([
    can('revenue:read') ? [revenueSection(ctx, range)] : [],
    can('sales:read') ? [salesParts(ctx, range, match).then((p) => p.overTime), itemSection(ctx, range, 'product', match, 10)] : [],
    can('subscriptions:read') ? [planSection(ctx, range)] : [],
  ].flat());
  return {
    figures: [
      figure('Net revenue', f.revenue.value, 'money', f.revenue.change),
      figure('MRR', f.mrr.value, 'money', f.mrr.change),
      figure('Total sales', f.sales.value, 'money', f.sales.change),
      figure('Average order value', f.averageOrder.value, 'money', f.averageOrder.change),
      figure('Customers', f.customers.value, 'number', f.customers.change),
      figure('New customers', f.newCustomers.value, 'number', f.newCustomers.change),
      figure('Active subscriptions', f.activeSubscriptions.value, 'number', f.activeSubscriptions.change),
      figure('Customer churn', f.churnRate.value, 'percent'),
    ],
    sections: [...sections, ...(can('customers:read') ? await acquisitionSections(ctx, range) : [])],
  };
}

export async function buildReport(ctx: OrgContext, input: ReportInput): Promise<Report> {
  const definition = REPORTS[input.type];
  requireFeature(ctx.entitlements, definition.feature);
  if (input.country || input.category) requireFeature(ctx.entitlements, 'advanced_filtering');
  if (!definition.needs.every((p) => ctx.permissions.includes(p))) throw forbidden('Your role does not allow this report.', 'MISSING_PERMISSION');
  const range = reportRange(ctx, input);
  const content = await BUILD[input.type](ctx, range, input);
  return {
    type: input.type,
    title: definition.title,
    organization: ctx.org.name,
    currency: ctx.settings.currency,
    range: publicRange(range),
    filters: [input.country && `Country: ${countryName(input.country)}`, input.category && `Category: ${input.category}`].filter((v): v is string => Boolean(v)),
    generatedAt: new Date(),
    ...content,
  };
}

export const availableReports = (ctx: OrgContext) =>
  REPORT_TYPES.filter((type) => REPORTS[type].needs.every((p) => ctx.permissions.includes(p))).map((type) => ({ type, title: REPORTS[type].title, included: ctx.entitlements.features.includes(REPORTS[type].feature) }));

const csvCell = (value: Cell | undefined, format: Format): Cell =>
  value === null || value === undefined ? '' : typeof value !== 'number' ? value : format === 'money' ? toDecimal(value) : format === 'percent' ? (value * 100).toFixed(1) : Math.round(value * 100) / 100;
const heading = (label: string, format: Format, currency: string) => (format === 'money' ? `${label} (${currency})` : format === 'percent' ? `${label} (%)` : label);

export function reportToCsv(r: Report): string {
  const rows: Cell[][] = [[`${r.title} report`], ['Organization', r.organization], ['Period', `${r.range.from} to ${r.range.to}`], ['Time zone', r.range.timezone], ...r.filters.map((f) => ['Filter', f]), []];
  rows.push(['Figure', 'Value', 'Change (%)'], ...r.figures.map((f) => [heading(f.label, f.format, r.currency), csvCell(f.value, f.format), csvCell(f.change, 'percent')]));
  for (const s of r.sections) rows.push([], [s.title], s.columns.map((c) => heading(c.label, c.format, r.currency)), ...s.rows.map((row) => s.columns.map((c) => csvCell(row[c.key], c.format))));
  return toCsv(rows);
}

export async function exportReport(ctx: OrgContext & { meta: RequestMeta }, input: ReportInput, format: 'pdf' | 'csv') {
  requireFeature(ctx.entitlements, format === 'pdf' ? 'pdf_export' : 'csv_export');
  const report = await buildReport(ctx, input);
  await audit(ctx, { action: 'export.report', summary: `Downloaded the report "${report.title}" as ${format.toUpperCase()}`, targetType: 'report', targetId: input.type });
  return { report, name: `${ctx.org.slug}-${input.type}-${report.range.from}-to-${report.range.to}` };
}
