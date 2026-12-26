import { beforeAll, describe, expect, it } from 'vitest';
import { Client, makeCustomer, makeOrg, makeProduct, makeSale, models, oid, useDatabase } from './helpers.js';

useDatabase();
let client: Client;
let orgId: Awaited<ReturnType<typeof makeOrg>>['orgId'];
beforeAll(async () => ({ client, orgId } = await makeOrg('enterprise')));

describe('customers', () => {
  it('can be added, found, edited, annotated and archived', async () => {
    const id = await makeCustomer(client, { name: 'Freya Olsen', email: 'Freya@Test.example', company: 'Olsen (Oslo) + Co', country: 'NO' });
    expect((await client.get('/customers', { q: 'oslo) +' })).body.data.map((c: { id: string }) => c.id)).toEqual([id]);
    expect((await client.patch(`/customers/${id}`, { status: 'suspended' })).status).toBe(200);
    await client.post(`/customers/${id}/notes`, { body: 'Call back in May' });
    const profile = (await client.get(`/customers/${id}`)).body.data;
    expect(profile).toMatchObject({ email: 'freya@test.example', status: 'suspended', spent: 0, plan: null, notes: [{ body: 'Call back in May' }] });
    await client.del(`/customers/${id}/notes/${profile.notes[0].id}`);
    await client.post(`/customers/${id}/archive`, { archived: true });
    expect((await client.get('/customers', { q: 'Freya' })).body.meta.total).toBe(0);
    expect((await client.get('/customers', { q: 'Freya', archived: 'true' })).body.meta.total).toBe(1);
  });
  it('refuses a second customer with the same address, and invalid input', async () => {
    await makeCustomer(client, { email: 'twice@test.example' });
    const again = await client.post('/customers', { name: 'Again', email: 'TWICE@test.example', country: 'US' });
    expect(again.body.error).toMatchObject({ code: 'VALIDATION_ERROR', details: [{ path: 'email' }] });
    const bad = await client.post('/customers', { name: '', email: 'nope', country: 'XX' });
    expect(bad.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['country', 'email', 'name']);
  });
  it('pages without repeating or skipping, and sorts by what people spent', async () => {
    const org = await makeOrg('enterprise');
    const ids = [];
    for (let i = 0; i < 7; i++) ids.push(await makeCustomer(org.client, { name: 'Same name' }));
    const product = await makeProduct(org.client);
    await makeSale(org.client, ids[3]!, product);
    const pages = await Promise.all([1, 2, 3].map((page) => org.client.get('/customers', { page, pageSize: 3, sort: 'name' })));
    expect(new Set(pages.flatMap((p) => p.body.data.map((c: { id: string }) => c.id))).size).toBe(7);
    expect(pages[0]!.body.meta).toEqual({ page: 1, pageSize: 3, total: 7, pages: 3 });
    expect((await org.client.get('/customers', { sort: '-spent' })).body.data[0]).toMatchObject({ id: ids[3], spent: 10_000 });
    expect((await org.client.get('/customers', { sort: 'passwordHash' })).status).toBe(422);
  });
});

describe('sales', () => {
  it('writes the matching transaction and follows edits and refunds', async () => {
    const [customer, product] = [await makeCustomer(client), await makeProduct(client, { price: 5000 })];
    const id = await makeSale(client, customer, product, { status: 'pending', items: [{ productId: product, quantity: 2 }], discount: 1000 });
    const ledger = async () => (await client.get(`/sales/${id}`)).body.data;
    expect(await ledger()).toMatchObject({ total: 9000, transactions: [{ type: 'charge', amount: 9000, status: 'pending' }] });

    const edit = { customerId: customer, items: [{ productId: product, quantity: 1 }], soldAt: new Date().toISOString(), status: 'completed' };
    expect((await client.put(`/sales/${id}`, edit)).status).toBe(200);
    expect(await ledger()).toMatchObject({ total: 5000, transactions: [{ amount: 5000, status: 'succeeded' }] });
    expect((await client.put(`/sales/${id}`, { ...edit, status: 'pending' })).body.error.code).toBe('SALE_SETTLED');

    expect((await client.post(`/sales/${id}/refund`, { amount: 2000 })).status).toBe(200);
    expect(await ledger()).toMatchObject({ status: 'partially_refunded', refunded: 2000 });
    expect((await client.post(`/sales/${id}/refund`, { amount: 3001 })).status).toBe(422);
    expect((await client.put(`/sales/${id}`, edit)).body.error.code).toBe('SALE_SETTLED');
    await client.post(`/sales/${id}/refund`, { amount: 3000 });
    expect((await ledger()).status).toBe('refunded');
    expect((await client.get(`/customers/${customer}`)).body.data.spent).toBe(0);
  });
  it('never refunds more than was paid, even at the same moment', async () => {
    const id = await makeSale(client, await makeCustomer(client), await makeProduct(client));
    const results = await Promise.all(Array.from({ length: 5 }, () => client.post(`/sales/${id}/refund`, { amount: 6000 })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await models.TransactionModel.find({ saleId: oid(id), type: 'refund' }).lean()).reduce((n, t) => n + t.amount, 0)).toBe(6000);
  });
  it('refuses refunds of unpaid orders, subscriptions as orders and silly input', async () => {
    const [customer, product, plan] = [await makeCustomer(client), await makeProduct(client), await makeProduct(client, { billing: 'recurring', annualPrice: 1000 })];
    const failed = await makeSale(client, customer, product, { status: 'failed' });
    expect((await client.post(`/sales/${failed}/refund`, { amount: 100 })).body.error.code).toBe('NOT_PAID');
    const sale = (over: object) => client.post('/sales', { customerId: customer, items: [{ productId: product, quantity: 1 }], soldAt: new Date().toISOString(), ...over });
    for (const over of [{ items: [] }, { items: [{ productId: plan, quantity: 1 }] }, { items: [{ productId: product, quantity: 0 }] }, { items: [{ productId: product, quantity: 1.5 }] }, { discount: 10_001 }, { discount: -1 }, { soldAt: 'yesterday' }, { soldAt: '2999-01-01T00:00:00Z' }]) {
      expect((await sale(over)).status, JSON.stringify(over)).toBe(422);
    }
  });
  it('numbers orders without gaps or repeats when many arrive at once', async () => {
    const org = await makeOrg('enterprise');
    const [customer, product] = [await makeCustomer(org.client), await makeProduct(org.client)];
    await Promise.all(Array.from({ length: 12 }, () => makeSale(org.client, customer, product)));
    const numbers = (await org.client.get('/sales', { pageSize: 50, sort: 'number' })).body.data.map((s: { number: string }) => s.number);
    expect(numbers).toEqual(Array.from({ length: 12 }, (_, i) => `SO-${1001 + i}`));
  });
});

describe('CSV import and export', () => {
  const head = 'order_ref,date,customer_email,customer_name,country,sku,quantity,unit_price,status,payment_method';
  it('checks first, imports once and skips what is already there', async () => {
    const org = await makeOrg('enterprise');
    await makeProduct(org.client, { sku: 'LAMP', price: 2500 });
    const csv = [head, 'A-1,2026-01-05,ana@test.example,"Rossi, Ana",IT,LAMP,2,,completed,card', 'A-2,2026-01-06,ana@test.example,,,lamp,1,19.99,failed,cash'].join('\n');
    const check = (await org.client.post('/sales/import', { csv })).body.data;
    expect(check).toMatchObject({ valid: 2, newCustomers: 1, total: 6999, errors: [], imported: 0 });
    expect(await models.SaleModel.countDocuments({ orgId: org.orgId })).toBe(0);

    expect((await org.client.post('/sales/import', { csv, commit: true })).body.data.imported).toBe(2);
    const again = await org.client.post('/sales/import', { csv, commit: true });
    expect(again.status).toBe(409);
    expect((await org.client.post('/sales/import', { csv })).body.data).toMatchObject({ valid: 0, duplicates: [2, 3] });
    expect(await models.TransactionModel.countDocuments({ orgId: org.orgId })).toBe(2);
    const exported = (await org.client.get('/sales/export', { allTime: 'true' })).text;
    expect(exported).toContain('"Rossi, Ana"');
    expect(exported.trim().split('\r\n')).toHaveLength(3);
  });
  it('names every bad row and then imports nothing', async () => {
    const org = await makeOrg('enterprise');
    await makeProduct(org.client, { sku: 'LAMP' });
    const row = (over: Record<string, string>) => {
      const base: Record<string, string> = { order_ref: `R-${Math.random()}`, date: '2026-01-05', customer_email: 'a@test.example', customer_name: 'A', country: 'US', sku: 'LAMP', quantity: '1', unit_price: '1.00', status: 'completed', payment_method: 'card' };
      return head.split(',').map((k) => ({ ...base, ...over })[k]).join(',');
    };
    const csv = [head, row({}), row({ date: '2026-02-30' }), row({ sku: 'NOPE' }), row({ quantity: '-1' }), row({ unit_price: '1.234' }), row({ customer_email: 'x' }), row({ customer_email: 'new@test.example', country: '' }), row({ status: 'paid' })].join('\n');
    expect((await org.client.post('/sales/import', { csv })).body.data.errors.map((e: { row: number }) => e.row)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect((await org.client.post('/sales/import', { csv, commit: true })).status).toBe(422);
    expect(await models.CustomerModel.countDocuments({ orgId: org.orgId })).toBe(0);
    expect((await org.client.post('/sales/import', { csv: 'a,b\n1,2' })).body.error.message).toContain('order_ref');
  });
});

describe('customer subscriptions', () => {
  it('keeps MRR equal to the sum of its events through a whole life', async () => {
    const org = await makeOrg('enterprise');
    const c = org.client;
    const customer = await makeCustomer(c);
    const [basic, plus] = [await makeProduct(c, { billing: 'recurring', price: 2000, annualPrice: 20_000 }), await makeProduct(c, { billing: 'recurring', price: 5000, annualPrice: 50_000 })];
    const sum = async () => (await models.MrrEventModel.find({ orgId: org.orgId }).lean()).reduce((n, e) => n + e.delta, 0);
    const row = async () => (await c.get('/subscriptions')).body.data.items[0];

    const id = (await c.post('/subscriptions', { customerId: customer, productId: basic, interval: 'month', trialDays: 14 })).body.data.id;
    expect(await row()).toMatchObject({ status: 'trialing', mrr: 0 });
    expect((await c.get(`/customers/${customer}`)).body.data.status).toBe('trial');
    expect((await c.post('/subscriptions', { customerId: customer, productId: basic, interval: 'month' })).body.error.code).toBe('ALREADY_SUBSCRIBED');

    await c.post(`/subscriptions/${id}/payments`, { succeeded: true });
    expect(await row()).toMatchObject({ status: 'active', mrr: 2000 });
    await c.patch(`/subscriptions/${id}`, { productId: plus, interval: 'month' });
    await c.patch(`/subscriptions/${id}`, { productId: plus, interval: 'year' });
    expect(await row()).toMatchObject({ mrr: 4167, amount: 50_000 });
    expect(await sum()).toBe(4167);

    const before = (await row()).currentPeriodEnd;
    await c.post(`/subscriptions/${id}/payments`, { succeeded: false, reason: 'Card expired' });
    expect(await row()).toMatchObject({ status: 'past_due', mrr: 4167, currentPeriodEnd: before });
    await c.post(`/subscriptions/${id}/payments`, { succeeded: true });
    expect((await row()).currentPeriodEnd > before).toBe(true);

    await c.post(`/subscriptions/${id}/cancel`, { reason: 'Test' });
    expect(await sum()).toBe(0);
    expect((await c.get(`/customers/${customer}`)).body.data.status).toBe('churned');
    expect((await c.post(`/subscriptions/${id}/cancel`)).status).toBe(409);
    await c.post('/subscriptions', { customerId: customer, productId: basic, interval: 'month' });
    const types = (await models.MrrEventModel.find({ orgId: org.orgId }).sort({ _id: 1 }).lean()).map((e) => e.type);
    expect(types).toEqual(['new', 'expansion', 'contraction', 'churn', 'reactivation']);
  });
});

describe('products', () => {
  it('keeps the price of past orders and refuses a used SKU', async () => {
    const [customer, product] = [await makeCustomer(client), await makeProduct(client, { sku: 'KEEP-1', price: 1000 })];
    const sale = await makeSale(client, customer, product);
    const body = { name: 'Renamed', sku: 'KEEP-1', category: 'Things', billing: 'one_time', price: 9999 };
    expect((await client.put(`/products/${product}`, body)).status).toBe(200);
    expect((await client.get(`/sales/${sale}`)).body.data.total).toBe(1000);
    expect((await client.post('/products', { ...body, name: 'Other', sku: 'keep-1' })).status).toBe(422);
    expect((await client.put(`/products/${product}`, { ...body, billing: 'recurring', annualPrice: 1 })).status).toBe(422);
    expect((await client.patch('/organization', { currency: 'EUR' })).body.error.code).toBe('CURRENCY_LOCKED');
    expect(await models.ProductModel.countDocuments({ orgId, sku: 'KEEP-1' })).toBe(1);
  });
});
