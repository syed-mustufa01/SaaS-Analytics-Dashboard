import { beforeAll, describe, expect, it } from 'vitest';
import { endpoints } from '../src/routes/index.js';
import { ALL_PERMISSIONS } from '../src/config/permissions.js';
import { Client, makeCustomer, makeMember, makeOrg, makeProduct, makeSale, makeUser, models, newId, PASSWORD, useDatabase } from './helpers.js';

useDatabase();
type Org = Awaited<ReturnType<typeof makeOrg>>;
let mine: Org;
let theirs: Org;
let foreign: { customer: string; product: string; plan: string; sale: string; subscription: string; member: string; invitation: string };

beforeAll(async () => {
  mine = await makeOrg();
  theirs = await makeOrg();
  const c = theirs.client;
  const customer = await makeCustomer(c, { name: 'Secret Customer' });
  const product = await makeProduct(c);
  const plan = await makeProduct(c, { billing: 'recurring', annualPrice: 100_000 });
  const sale = await makeSale(c, customer, product);
  const subscription = (await c.post('/subscriptions', { customerId: customer, productId: plan, interval: 'month' })).body.data.id;
  const member = (await makeMember(theirs.orgId, 'viewer')).membershipId;
  await c.post('/invitations', { email: 'guest@test.example', role: 'viewer' });
  const invitation = (await c.get('/invitations')).body.data[0].id;
  foreign = { customer, product, plan, sale, subscription, member, invitation };
});

describe('tenant isolation', () => {
  it('answers 404 for every record of another organization, by id', async () => {
    const c = mine.client;
    const transaction = (await theirs.client.get('/transactions')).body.data[0].id;
    const saleBody = { customerId: foreign.customer, items: [{ productId: foreign.product, quantity: 1 }], soldAt: new Date().toISOString() };
    const attempts = await Promise.all([
      c.get(`/customers/${foreign.customer}`),
      c.patch(`/customers/${foreign.customer}`, { name: 'Hacked' }),
      c.post(`/customers/${foreign.customer}/archive`, { archived: true }),
      c.post(`/customers/${foreign.customer}/notes`, { body: 'hi' }),
      c.put(`/products/${foreign.product}`, { name: 'x', sku: 'X', category: 'x', billing: 'one_time', price: 1 }),
      c.post(`/products/${foreign.product}/archive`, { archived: true }),
      c.get(`/sales/${foreign.sale}`),
      c.put(`/sales/${foreign.sale}`, saleBody),
      c.post(`/sales/${foreign.sale}/refund`, { amount: 100 }),
      c.get(`/transactions/${transaction}`),
      c.patch(`/subscriptions/${foreign.subscription}`, { productId: foreign.plan, interval: 'year' }),
      c.post(`/subscriptions/${foreign.subscription}/cancel`),
      c.post(`/subscriptions/${foreign.subscription}/payments`, { succeeded: true }),
      c.patch(`/team/${foreign.member}`, { role: 'org_admin' }),
      c.del(`/team/${foreign.member}`),
      c.post(`/invitations/${foreign.invitation}/resend`),
      c.del(`/invitations/${foreign.invitation}`),
    ]);
    expect(attempts.map((r) => r.status)).toEqual(attempts.map(() => 404));
    const customer = await models.CustomerModel.findById(foreign.customer).lean();
    expect(customer).toMatchObject({ name: 'Secret Customer', archivedAt: null });
  });

  it('refuses foreign ids inside a request body', async () => {
    const own = { customer: await makeCustomer(mine.client), product: await makeProduct(mine.client) };
    const sale = (customerId: string, productId: string) => mine.client.post('/sales', { customerId, items: [{ productId, quantity: 1 }], soldAt: new Date().toISOString() });
    expect((await sale(foreign.customer, own.product)).status).toBe(422);
    expect((await sale(own.customer, foreign.product)).status).toBe(422);
    expect((await mine.client.post('/subscriptions', { customerId: own.customer, productId: foreign.plan, interval: 'month' })).status).toBe(422);
  });

  it('ignores organization ids sent by the client', async () => {
    const orgId = String(theirs.orgId);
    const list = await mine.client.get('/customers', { orgId, organizationId: orgId }).set('X-Organization-Id', orgId);
    expect(JSON.stringify(list.body)).not.toContain('Secret Customer');
    const id = (await mine.client.post('/customers', { orgId, name: 'Mine', email: 'mine@test.example', country: 'US' })).body.data.id;
    expect(String((await models.CustomerModel.findById(id).lean())!.orgId)).toBe(String(mine.orgId));
  });

  it('never mixes organizations in lists, analytics, search, reports or exports', async () => {
    const empty = await makeOrg();
    const c = empty.client;
    expect((await c.get('/search', { q: 'Secret' })).body.data).toEqual([]);
    for (const path of ['/customers', '/sales', '/transactions', '/products']) expect((await c.get(path)).body.meta.total).toBe(0);
    const overview = (await c.get('/analytics/overview')).body.data;
    expect(overview.figures).toMatchObject({ revenue: { value: 0 }, mrr: { value: 0 }, customers: { value: 0 } });
    expect((await c.get('/customers/export')).text).not.toContain('Secret');
    expect((await c.get('/organization/export')).text).not.toContain('Secret');
    const report = (await c.get('/reports/preview', { type: 'sales' })).body.data;
    expect(report.figures[0].value).toBe(0);
  });

  it('only switches to organizations somebody belongs to', async () => {
    expect((await mine.client.post('/auth/switch-organization', { organizationId: String(theirs.orgId) })).status).toBe(403);
    await models.MembershipModel.create({ orgId: theirs.orgId, userId: mine.admin._id, role: 'viewer' });
    const client = await new Client().signIn(mine.admin.email);
    expect((await client.post('/auth/switch-organization', { organizationId: String(theirs.orgId) })).status).toBe(200);
    expect((await client.get('/auth/me')).body.data.organization).toMatchObject({ id: String(theirs.orgId), role: 'viewer' });
    expect((await client.get('/team')).status).toBe(403);
  });
});

describe('roles', () => {
  const PATHS: Record<string, string> = { ':id': String(newId()), ':noteId': String(newId()), ':key': 'viewer', ':checkoutId': 'x'.repeat(30) };
  const call = (client: Client, method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string) => client.call(method, path.replace(/:\w+/g, (m) => PATHS[m]!));

  it('checks every endpoint against the permissions of the role, on the server', async () => {
    const org = await makeOrg();
    const people = { analyst: await makeMember(org.orgId, 'analyst'), viewer: await makeMember(org.orgId, 'viewer') };
    const { DEFAULT_ROLE_PERMISSIONS } = await import('../src/config/permissions.js');
    for (const def of endpoints) {
      if (typeof def.access !== 'object') continue;
      for (const role of ['analyst', 'viewer'] as const) {
        const res = await call(people[role].client, def.method, def.path);
        const denied = res.status === 403 && res.body.error.code === 'MISSING_PERMISSION';
        // A few reports check a second permission by themselves; those are allowed to be stricter.
        const expected = !DEFAULT_ROLE_PERMISSIONS[role].includes(def.access.permission);
        expect(denied, `${role} ${def.method} ${def.path}`).toBe(expected);
      }
    }
  });

  it('keeps everybody out who is not signed in, and organization administrators out of the platform', async () => {
    const { client } = await makeOrg();
    for (const def of endpoints) {
      if (def.access !== 'public') expect((await call(new Client(), def.method, def.path)).status, def.path).toBe(401);
      if (def.access === 'platform') expect((await call(client, def.method, def.path)).status, def.path).toBe(403);
    }
  });

  it('applies custom permissions, without ever giving administrator rights away', async () => {
    const org = await makeOrg('enterprise');
    const viewer = await makeMember(org.orgId, 'viewer');
    expect((await viewer.client.get('/customers')).status).toBe(403);
    expect((await org.client.put('/roles/viewer', { permissions: ['analytics:read', 'customers:read'] })).status).toBe(200);
    expect((await viewer.client.get('/customers')).status).toBe(200);
    expect((await viewer.client.get('/sales')).status).toBe(403);
    expect((await org.client.put('/roles/viewer', { permissions: ['billing:manage'] })).status).toBe(422);
    expect((await org.client.put('/roles/org_admin', { permissions: [] })).status).toBe(409);
    expect((await org.client.put('/roles/viewer', { permissions: ['everything'] })).status).toBe(422);
    expect(ALL_PERMISSIONS).toContain('billing:manage');
  });

  it('leaves out of the dashboard what a viewer may not see', async () => {
    const org = await makeOrg();
    await makeSale(org.client, await makeCustomer(org.client), await makeProduct(org.client));
    const viewer = await makeMember(org.orgId, 'viewer');
    const data = (await viewer.client.get('/analytics/overview')).body.data;
    expect(data).toMatchObject({ recentTransactions: null, recentActivity: null });
    expect(data.figures.sales.value).toBe(10_000);
    expect((await viewer.client.get('/analytics/sales')).body.data.byCustomer).toEqual([]);
  });
});

describe('suspension', () => {
  it('takes effect on the next request', async () => {
    const org = await makeOrg();
    const analyst = await makeMember(org.orgId, 'analyst');
    expect((await org.client.patch(`/team/${analyst.membershipId}`, { status: 'suspended' })).status).toBe(200);
    expect((await analyst.client.get('/customers')).body.error.code).toBe('MEMBERSHIP_SUSPENDED');
    expect((await analyst.client.get('/auth/me')).body.data.organizationIssue).toBe('MEMBERSHIP_SUSPENDED');

    const boss = await makeUser({ platformRole: 'super_admin' });
    const platform = await new Client().signIn(boss.email);
    await platform.patch(`/admin/organizations/${String(org.orgId)}`, { status: 'suspended', reason: 'Test' });
    expect((await org.client.get('/customers')).body.error.code).toBe('ORGANIZATION_SUSPENDED');
    await platform.patch(`/admin/organizations/${String(org.orgId)}`, { status: 'active' });
    expect((await org.client.get('/customers')).status).toBe(200);

    await platform.patch(`/admin/users/${String(org.admin._id)}`, { status: 'suspended' });
    expect((await org.client.get('/customers')).status).toBe(401);
    expect((await new Client().post('/auth/login', { email: org.admin.email, password: PASSWORD })).body.error.code).toBe('ACCOUNT_SUSPENDED');
  });
});
