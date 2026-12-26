import { z } from 'zod';
import { CUSTOMER_STATUSES, PAYMENT_METHODS, SALE_STATUSES, SUBSCRIPTION_STATUSES } from '../models/index.js';
import * as customers from '../services/customer.service.js';
import * as subscriptions from '../services/customerSubscription.service.js';
import * as products from '../services/product.service.js';
import * as sales from '../services/sale.service.js';
import { importSales } from '../services/saleImport.service.js';
import * as transactions from '../services/transaction.service.js';
import { created, csvFile, endpoint, page } from '../utils/endpoint.js';
import { amount, country, email, id, idParams, instant, paging, rangeFields, search as q, sorting, text } from '../validators/common.js';

const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
const csv = 'text/csv';
const interval = z.enum(['month', 'year']);
const method = z.enum(PAYMENT_METHODS).default('card');

const customerBody = z.object({ name: text(120, 1), email, company: text(120).default(''), country, status: z.enum(CUSTOMER_STATUSES).default('active') });
const customerFilter = { q, status: z.enum(CUSTOMER_STATUSES).optional(), country: country.optional(), planId: id.optional(), archived: flag };
const productBody = z.object({
  name: text(120, 1),
  sku: text(40, 1).regex(/^[A-Za-z0-9._-]+$/, 'Use letters, numbers, dots and dashes.').toUpperCase(),
  category: text(60, 1),
  description: text(500).default(''),
  billing: z.enum(['one_time', 'recurring']),
  price: amount,
  annualPrice: amount.nullable().default(null),
});
const saleBody = z.object({
  customerId: id,
  items: z.array(z.object({ productId: id, quantity: z.number().int().min(1, 'At least 1.').max(100_000), unitPrice: amount.optional() })).min(1, 'Add at least one product.').max(50),
  discount: amount.default(0),
  status: z.enum(['completed', 'pending', 'failed']).default('completed'),
  method,
  soldAt: instant,
  notes: text(1000).default(''),
  failureReason: text(200).default(''),
});
const saleFilter = {
  ...rangeFields,
  q,
  status: z.enum(SALE_STATUSES).optional(),
  country: country.optional(),
  category: text(60).optional(),
  customerId: id.optional(),
  min: z.coerce.number().int().min(0).optional(),
  max: z.coerce.number().int().min(0).optional(),
  allTime: flag,
};
const transactionFilter = { ...rangeFields, q, type: z.enum(['charge', 'refund']).optional(), status: z.enum(['succeeded', 'pending', 'failed']).optional(), source: z.enum(['sale', 'subscription']).optional(), customerId: id.optional(), allTime: flag };
const paged = async <T>(work: Promise<{ rows: T[]; meta: Parameters<typeof page>[1] }>) => {
  const { rows, meta } = await work;
  return page(rows, meta);
};

export const customerEndpoints = [
  endpoint({ method: 'get', path: '/customers', tag: 'Customers', summary: 'Search, filter and sort customers', access: { permission: 'customers:read' }, query: z.object({ ...paging(), ...customerFilter, sort: sorting(['name', 'registeredAt', 'lastActivityAt', 'spent'], '-registeredAt') }), handler: (ctx) => paged(customers.listCustomers(ctx, ctx.query)) }),
  endpoint({ method: 'get', path: '/customers/export', tag: 'Customers', summary: 'Download customers as CSV', access: { permission: 'customers:read', feature: 'csv_export' }, limiter: 'export', produces: csv, query: z.object(customerFilter), handler: async (ctx) => csvFile('customers', await customers.exportCustomers(ctx, ctx.query)) }),
  endpoint({ method: 'post', path: '/customers', tag: 'Customers', summary: 'Add a customer', access: { permission: 'customers:write' }, body: customerBody, handler: async (ctx) => created(await customers.createCustomer(ctx, ctx.body)) }),
  endpoint({ method: 'get', path: '/customers/:id', tag: 'Customers', summary: 'One customer with notes and recent activity', access: { permission: 'customers:read' }, params: idParams, handler: (ctx) => customers.getCustomer(ctx, ctx.params.id) }),
  endpoint({ method: 'patch', path: '/customers/:id', tag: 'Customers', summary: 'Edit a customer', access: { permission: 'customers:write' }, params: idParams, body: z.object({ name: text(120, 1), email, company: text(120), country, status: z.enum(CUSTOMER_STATUSES) }).partial(), handler: (ctx) => customers.updateCustomer(ctx, ctx.params.id, ctx.body) }),
  endpoint({ method: 'post', path: '/customers/:id/archive', tag: 'Customers', summary: 'Archive or restore a customer. Sales stay on record', access: { permission: 'customers:write' }, params: idParams, body: z.object({ archived: z.boolean() }), handler: (ctx) => customers.archiveCustomer(ctx, ctx.params.id, ctx.body.archived) }),
  endpoint({ method: 'post', path: '/customers/:id/notes', tag: 'Customers', summary: 'Add an internal note', access: { permission: 'customers:write' }, params: idParams, body: z.object({ body: text(2000, 1) }), handler: async (ctx) => created(await customers.addNote(ctx, ctx.params.id, ctx.body.body)) }),
  endpoint({ method: 'delete', path: '/customers/:id/notes/:noteId', tag: 'Customers', summary: 'Delete an internal note', access: { permission: 'customers:write' }, params: z.object({ id, noteId: id }), handler: (ctx) => customers.deleteNote(ctx, ctx.params.id, ctx.params.noteId) }),
];

export const productEndpoints = [
  endpoint({ method: 'get', path: '/products', tag: 'Products', summary: 'Products with their sales and subscribers', access: { permission: 'products:read' }, query: z.object({ ...paging(), q, billing: z.enum(['one_time', 'recurring']).optional(), category: text(60).optional(), status: z.enum(['active', 'archived']).default('active'), sort: sorting(['name', 'price', 'createdAt', 'category'], 'name') }), handler: (ctx) => paged(products.listProducts(ctx, ctx.query)) }),
  endpoint({ method: 'get', path: '/products/categories', tag: 'Products', summary: 'Categories in use', access: { permission: 'products:read' }, handler: (ctx) => products.listCategories(ctx.orgId) }),
  endpoint({ method: 'post', path: '/products', tag: 'Products', summary: 'Add a product', access: { permission: 'products:write' }, body: productBody, handler: async (ctx) => created(await products.createProduct(ctx, ctx.body)) }),
  endpoint({ method: 'put', path: '/products/:id', tag: 'Products', summary: 'Edit a product. Past sales keep their price', access: { permission: 'products:write' }, params: idParams, body: productBody, handler: (ctx) => products.updateProduct(ctx, ctx.params.id, ctx.body) }),
  endpoint({ method: 'post', path: '/products/:id/archive', tag: 'Products', summary: 'Archive or restore a product', access: { permission: 'products:write' }, params: idParams, body: z.object({ archived: z.boolean() }), handler: (ctx) => products.archiveProduct(ctx, ctx.params.id, ctx.body.archived) }),
];

export const saleEndpoints = [
  endpoint({ method: 'get', path: '/sales', tag: 'Sales', summary: 'Search, filter and sort sales', access: { permission: 'sales:read' }, query: z.object({ ...paging(), ...saleFilter, sort: sorting(['soldAt', 'total', 'number'], '-soldAt') }), handler: (ctx) => paged(sales.listSales(ctx, ctx.query)) }),
  endpoint({ method: 'get', path: '/sales/export', tag: 'Sales', summary: 'Download sales as CSV', access: { permission: 'sales:read', feature: 'csv_export' }, limiter: 'export', produces: csv, query: z.object(saleFilter), handler: async (ctx) => csvFile('sales', await sales.exportSales(ctx, ctx.query)) }),
  endpoint({ method: 'post', path: '/sales', tag: 'Sales', summary: 'Record a sale and its payment', access: { permission: 'sales:write' }, body: saleBody, handler: async (ctx) => created(await sales.createSale(ctx, ctx.body)) }),
  endpoint({ method: 'post', path: '/sales/import', tag: 'Sales', summary: 'Check a CSV file, or import it with commit=true', access: { permission: 'sales:write' }, limiter: 'export', body: z.object({ csv: z.string().min(1, 'Choose a file.').max(2_000_000, 'The file is too large.'), commit: z.boolean().default(false) }), handler: (ctx) => importSales(ctx, ctx.body.csv, ctx.body.commit) }),
  endpoint({ method: 'get', path: '/sales/:id', tag: 'Sales', summary: 'One sale with its transactions', access: { permission: 'sales:read' }, params: idParams, handler: (ctx) => sales.getSale(ctx, ctx.params.id) }),
  endpoint({ method: 'put', path: '/sales/:id', tag: 'Sales', summary: 'Edit a sale that has no refunds', access: { permission: 'sales:write' }, params: idParams, body: saleBody, handler: (ctx) => sales.updateSale(ctx, ctx.params.id, ctx.body) }),
  endpoint({ method: 'post', path: '/sales/:id/refund', tag: 'Sales', summary: 'Record a full or partial refund', access: { permission: 'sales:write' }, params: idParams, body: z.object({ amount: amount.min(1, 'Enter an amount.'), reason: text(200).default('') }), handler: (ctx) => sales.refundSale(ctx, ctx.params.id, ctx.body.amount, ctx.body.reason) }),
];

export const transactionEndpoints = [
  endpoint({ method: 'get', path: '/transactions', tag: 'Transactions', summary: 'Every charge and refund', access: { permission: 'transactions:read' }, query: z.object({ ...paging(), ...transactionFilter, sort: sorting(['occurredAt', 'amount'], '-occurredAt') }), handler: (ctx) => paged(transactions.listTransactions(ctx, ctx.query)) }),
  endpoint({ method: 'get', path: '/transactions/export', tag: 'Transactions', summary: 'Download transactions as CSV', access: { permission: 'transactions:read', feature: 'csv_export' }, limiter: 'export', produces: csv, query: z.object(transactionFilter), handler: async (ctx) => csvFile('transactions', await transactions.exportTransactions(ctx, ctx.query)) }),
  endpoint({ method: 'get', path: '/transactions/:id', tag: 'Transactions', summary: 'One transaction', access: { permission: 'transactions:read' }, params: idParams, handler: (ctx) => transactions.getTransaction(ctx, ctx.params.id) }),
];

export const subscriptionEndpoints = [
  endpoint({
    method: 'get',
    path: '/subscriptions',
    tag: 'Customer subscriptions',
    summary: 'Subscriptions of your customers',
    access: { permission: 'subscriptions:read' },
    query: z.object({ ...paging(), q, status: z.enum(SUBSCRIPTION_STATUSES).optional(), productId: id.optional(), customerId: id.optional(), sort: sorting(['startedAt', 'mrr', 'currentPeriodEnd'], '-startedAt') }),
    handler: async (ctx) => {
      const { rows, meta, summary, mrr } = await subscriptions.listSubscriptions(ctx, ctx.query);
      return page({ items: rows, summary, mrr }, meta);
    },
  }),
  endpoint({ method: 'post', path: '/subscriptions', tag: 'Customer subscriptions', summary: 'Subscribe a customer to a recurring product', access: { permission: 'subscriptions:write' }, body: z.object({ customerId: id, productId: id, interval, trialDays: z.number().int().min(0).max(90).default(0), method }), handler: async (ctx) => created(await subscriptions.createSubscription(ctx, ctx.body)) }),
  endpoint({ method: 'patch', path: '/subscriptions/:id', tag: 'Customer subscriptions', summary: 'Move to another plan or interval', access: { permission: 'subscriptions:write' }, params: idParams, body: z.object({ productId: id, interval }), handler: (ctx) => subscriptions.changePlan(ctx, ctx.params.id, ctx.body) }),
  endpoint({ method: 'post', path: '/subscriptions/:id/payments', tag: 'Customer subscriptions', summary: 'Record the payment of the next period', access: { permission: 'subscriptions:write' }, params: idParams, body: z.object({ succeeded: z.boolean(), method, reason: text(200).default('') }), handler: (ctx) => subscriptions.recordPayment(ctx, ctx.params.id, ctx.body) }),
  endpoint({ method: 'post', path: '/subscriptions/:id/cancel', tag: 'Customer subscriptions', summary: 'Cancel now', access: { permission: 'subscriptions:write' }, params: idParams, body: z.object({ reason: text(300).default('') }), handler: (ctx) => subscriptions.cancelSubscription(ctx, ctx.params.id, ctx.body.reason) }),
];
