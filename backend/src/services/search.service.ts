import { CustomerModel, ProductModel, SaleModel, TransactionModel } from '../models/index.js';
import type { OrgContext } from '../utils/endpoint.js';
import { contains } from '../utils/list.js';
import { customerNames } from './names.service.js';

/** Searches only the kinds of records this person may open. */
export async function search(ctx: OrgContext, q: string) {
  const { orgId, permissions } = ctx;
  const text = contains(q);
  const can = (p: (typeof permissions)[number]) => permissions.includes(p);
  const [customers, products, sales, transactions] = await Promise.all([
    can('customers:read') ? CustomerModel.find({ orgId, archivedAt: null, $or: [{ name: text }, { email: text }, { company: text }] }).sort({ lastActivityAt: -1 }).limit(5).lean() : [],
    can('products:read') ? ProductModel.find({ orgId, status: 'active', $or: [{ name: text }, { sku: text }] }).sort({ name: 1 }).limit(4).lean() : [],
    can('sales:read') ? SaleModel.find({ orgId, $or: [{ number: text }, { externalRef: text }] }).sort({ soldAt: -1 }).limit(4).lean() : [],
    can('transactions:read') ? TransactionModel.find({ orgId, reference: text }).sort({ occurredAt: -1 }).limit(4).lean() : [],
  ]);
  const names = await customerNames(orgId, [...sales, ...transactions].map((r) => r.customerId));
  const who = (id: unknown) => names.get(String(id))?.name ?? '';
  return [
    ...customers.map((c) => ({ kind: 'customer', id: String(c._id), title: c.name, detail: c.company || c.email, link: `/app/customers/${String(c._id)}` })),
    ...products.map((p) => ({ kind: 'product', id: String(p._id), title: p.name, detail: p.sku, link: `/app/products?q=${encodeURIComponent(p.sku)}` })),
    ...sales.map((s) => ({ kind: 'sale', id: String(s._id), title: s.number, detail: who(s.customerId), link: `/app/sales?sale=${String(s._id)}` })),
    ...transactions.map((t) => ({ kind: 'transaction', id: String(t._id), title: t.reference, detail: who(t.customerId), link: `/app/transactions?transaction=${String(t._id)}` })),
  ];
}
