import { inTransaction } from '../config/db.js';
import { CustomerModel, PAYMENT_METHODS, ProductModel, SaleModel, TransactionModel, type PaymentMethod } from '../models/index.js';
import { COUNTRY_CODES } from '../utils/countries.js';
import { parseCsv } from '../utils/csvParse.js';
import { startOfDay } from '../utils/dates.js';
import type { OrgContext, RequestMeta } from '../utils/endpoint.js';
import { conflict, invalid } from '../utils/errors.js';
import { newId, type Id } from '../utils/ids.js';
import { parseDecimal } from '../utils/money.js';
import { day, email } from '../validators/common.js';
import { audit } from './audit.service.js';
import { nextNumber } from './counter.service.js';
import { requireCustomerRoom } from './customer.service.js';
import { checkMilestones } from './domainEvents.js';
import { notifyOrg } from './notify.service.js';
import { chargeFor, priceOrder, type NewSaleStatus } from './sale.service.js';

export const IMPORT_COLUMNS = ['order_ref', 'date', 'customer_email', 'customer_name', 'country', 'sku', 'quantity', 'unit_price', 'status', 'payment_method'] as const;
const REQUIRED = ['order_ref', 'date', 'customer_email', 'sku', 'quantity'] as const;
const MAX_ROWS = 2000;

type Cells = Record<(typeof IMPORT_COLUMNS)[number], string>;
type Ctx = OrgContext & { meta: RequestMeta };

function readRows(csv: string): Cells[] {
  const [head, ...rows] = parseCsv(csv);
  if (!head) throw invalid('csv', 'The file is empty.');
  const columns = head.map((c) => c.trim().toLowerCase().replace(/\s+/g, '_'));
  const missing = REQUIRED.filter((c) => !columns.includes(c));
  if (missing.length) throw invalid('csv', `These columns are missing: ${missing.join(', ')}.`);
  if (!rows.length) throw invalid('csv', 'The file has no rows below the header.');
  if (rows.length > MAX_ROWS) throw invalid('csv', `Import at most ${MAX_ROWS} rows at a time.`);
  return rows.map((row) => Object.fromEntries(IMPORT_COLUMNS.map((c) => [c, (row[columns.indexOf(c)] ?? '').trim()])) as Cells);
}

/** Checks every row first and says what is wrong with it. Nothing is stored unless `commit` is set. */
export async function importSales(ctx: Ctx, csv: string, commit: boolean) {
  const { orgId } = ctx;
  const rows = readRows(csv);
  const [products, customers, existing] = await Promise.all([
    ProductModel.find({ orgId, billing: 'one_time' }).lean(),
    CustomerModel.find({ orgId, email: { $in: rows.map((r) => r.customer_email.toLowerCase()) } }, { email: 1, name: 1, country: 1 }).lean(),
    SaleModel.find({ orgId, externalRef: { $in: rows.map((r) => r.order_ref) } }, { externalRef: 1 }).lean(),
  ]);
  const bySku = new Map(products.map((p) => [p.sku.toUpperCase(), p]));
  const people = new Map<string, { _id: Id; country: string; name: string; isNew: boolean }>(customers.map((c) => [c.email, { _id: c._id, country: c.country, name: c.name, isNew: false }]));
  const taken = new Set(existing.map((s) => s.externalRef));
  const errors: { row: number; message: string }[] = [];
  const duplicates: number[] = [];
  const ready: { cells: Cells; customer: { _id: Id; country: string }; priced: ReturnType<typeof priceOrder>; status: NewSaleStatus; method: PaymentMethod; soldAt: Date }[] = [];

  rows.forEach((cells, index) => {
    const row = index + 2; // As a spreadsheet shows it, below the header.
    const fail = (message: string) => void errors.push({ row, message });
    if (!cells.order_ref || cells.order_ref.length > 80) return fail('order_ref is missing or too long.');
    if (taken.has(cells.order_ref)) return void duplicates.push(row);
    const address = email.safeParse(cells.customer_email);
    if (!address.success) return fail(`"${cells.customer_email}" is not an email address.`);
    if (!day.safeParse(cells.date).success) return fail(`"${cells.date}" is not a date like 2026-01-31.`);
    const soldAt = new Date(startOfDay(cells.date, ctx.settings.timezone).getTime() + 12 * 3_600_000);
    if (soldAt.getTime() > Date.now() + 86_400_000) return fail('The date is in the future.');
    const product = bySku.get(cells.sku.toUpperCase());
    if (!product) return fail(`There is no one-time product with the SKU "${cells.sku}".`);
    const quantity = /^\d{1,6}$/.test(cells.quantity) ? Number(cells.quantity) : 0;
    if (!quantity) return fail('quantity must be a whole number above zero.');
    const unitPrice = cells.unit_price ? parseDecimal(cells.unit_price) : product.price;
    if (unitPrice === null) return fail(`"${cells.unit_price}" is not an amount like 49.90.`);
    const status = (cells.status.toLowerCase() || 'completed') as NewSaleStatus;
    if (!['completed', 'pending', 'failed'].includes(status)) return fail('status must be completed, pending or failed.');
    const method = (cells.payment_method.toLowerCase().replace(/\s+/g, '_') || 'card') as PaymentMethod;
    if (!PAYMENT_METHODS.includes(method)) return fail(`payment_method must be one of ${PAYMENT_METHODS.join(', ')}.`);
    let customer = people.get(address.data);
    if (!customer) {
      const code = cells.country.toUpperCase();
      if (!cells.customer_name || !COUNTRY_CODES.includes(code)) return fail('This customer is new, so customer_name and a two-letter country are needed.');
      customer = { _id: newId(), country: code, name: cells.customer_name.slice(0, 120), isNew: true };
      people.set(address.data, customer);
    }
    taken.add(cells.order_ref);
    ready.push({ cells, customer, priced: priceOrder([{ product, quantity, unitPrice }], 0), status, method, soldAt });
  });

  const usedIds = new Set(ready.map((r) => String(r.customer._id)));
  const newCustomers = [...people].filter(([, c]) => c.isNew && usedIds.has(String(c._id)));
  const result = { rows: rows.length, valid: ready.length, duplicates, errors, newCustomers: newCustomers.length, total: ready.reduce((s, r) => s + r.priced.total, 0), imported: 0 };
  if (!commit) return result;
  if (errors.length) throw invalid('csv', 'Fix the marked rows first. Nothing was imported.');
  if (!ready.length) throw conflict('There is nothing new to import.');
  if (newCustomers.length) await requireCustomerRoom(ctx, newCustomers.length);

  const [saleNumber, chargeNumber] = await Promise.all([nextNumber(orgId, 'sale', ready.length), nextNumber(orgId, 'charge', ready.length)]);
  const sales = ready.map((r, i) => ({
    _id: newId(),
    orgId,
    number: `SO-${saleNumber + i}`,
    customerId: r.customer._id,
    country: r.customer.country,
    ...r.priced,
    discount: 0,
    status: r.status,
    method: r.method,
    failureReason: '',
    soldAt: r.soldAt,
    source: 'import' as const,
    externalRef: r.cells.order_ref,
    createdBy: ctx.user._id,
  }));
  const seen = (id: Id) => sales.filter((s) => String(s.customerId) === String(id)).map((s) => s.soldAt.getTime());
  await inTransaction(async (session) => {
    await CustomerModel.insertMany(
      newCustomers.map(([address, c]) => ({ _id: c._id, orgId, name: c.name, email: address, country: c.country, status: 'active', registeredAt: new Date(Math.min(...seen(c._id))), lastActivityAt: new Date(Math.max(...seen(c._id))) })),
      { session },
    );
    await SaleModel.insertMany(sales, { session });
    await TransactionModel.insertMany(sales.map((s, i) => chargeFor(s, s.status, `CH-${chargeNumber + i}`)), { session });
    for (const [, c] of people) if (!c.isNew && usedIds.has(String(c._id))) await CustomerModel.updateOne({ _id: c._id, orgId }, { $max: { lastActivityAt: new Date(Math.max(...seen(c._id))) } }, { session });
  });
  await audit(ctx, { action: 'sale.imported', summary: `Imported ${sales.length} sales from a CSV file`, targetType: 'sale' });
  await notifyOrg(orgId, 'sales:read', { type: 'payment_succeeded', title: `${sales.length} sales imported`, body: `${ctx.user.name} imported a CSV file.`, link: '/app/sales' });
  await checkMilestones(orgId, ctx.settings.currency);
  return { ...result, imported: sales.length };
}
