import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_FEATURES } from '../src/config/entitlements.js';
import { announceRenewals, endTrials } from '../src/services/jobs.service.js';
import { Client, makeCustomer, makeMember, makeOrg, makeProduct, makeSale, makeUser, models, newId, PASSWORD, unique, useDatabase } from './helpers.js';

useDatabase();
const planId = async (key: string) => String((await models.PlanModel.findOne({ key }).lean())!._id);
let platform: Client;
beforeAll(async () => {
  platform = await new Client().signIn((await makeUser({ platformRole: 'super_admin' })).email);
});

describe('plan features', () => {
  it('opens and closes features on the server, by plan', async () => {
    const [starter, professional, none] = [await makeOrg('starter'), await makeOrg('professional'), await makeOrg(null)];
    const status = async (org: { client: Client }, path: string, query = {}) => (await org.client.get(path, query)).status;
    const table: [string, object, number, number, number][] = [
      ['/analytics/overview', {}, 200, 200, 200],
      ['/analytics/overview', { range: 'custom', from: '2026-01-01', to: '2026-01-31' }, 402, 200, 402],
      ['/analytics/revenue', {}, 402, 200, 402],
      ['/sales', { country: 'US' }, 402, 200, 402],
      ['/sales', { min: 100 }, 402, 200, 402],
      ['/customers/export', {}, 200, 200, 402],
      ['/reports/preview', { type: 'sales' }, 200, 200, 402],
      ['/reports/preview', { type: 'churn' }, 402, 200, 402],
      ['/reports/pdf', { type: 'sales' }, 402, 200, 402],
      ['/organization/activity', {}, 402, 402, 402],
    ];
    for (const [path, query, a, b, c] of table) {
      expect([await status(starter, path, query), await status(professional, path, query), await status(none, path, query)], `${path} ${JSON.stringify(query)}`).toEqual([a, b, c]);
    }
    expect((await professional.client.put('/roles/viewer', { permissions: [] })).body.error).toMatchObject({ code: 'PLAN_UPGRADE_REQUIRED', details: { feature: 'custom_permissions' } });
    expect((await none.client.post('/customers', { name: 'A', email: 'a@test.example', country: 'US' })).status).toBe(402);
  });

  it('follows changes an administrator makes to a plan at once', async () => {
    const plan = { key: unique('tiny-'), name: 'Tiny', priceMonthly: 500, priceAnnual: 5000, intervals: ['month'], features: ['basic_analytics'], limits: { teamMembers: 2, customers: 1, products: 1 } };
    expect((await platform.post('/admin/plans', plan)).status).toBe(201);
    expect((await platform.post('/admin/plans', plan)).status).toBe(422);
    const org = await makeOrg('starter');
    await models.PlatformSubscriptionModel.updateOne({ orgId: org.orgId }, { $set: { planId: await planId(plan.key) } });
    await makeCustomer(org.client);
    expect((await org.client.post('/customers', { name: 'B', email: 'b@test.example', country: 'US' })).body.error.details.feature).toBe('customers');
    expect((await org.client.get('/analytics/revenue')).status).toBe(402);
    const { key: _key, ...body } = plan;
    await platform.put(`/admin/plans/${await planId(plan.key)}`, { ...body, features: ALL_FEATURES, limits: { teamMembers: null, customers: null, products: null } });
    await makeCustomer(org.client);
    expect((await org.client.get('/analytics/revenue')).status).toBe(200);
    expect((await platform.put(`/admin/plans/${await planId(plan.key)}`, { ...body, features: ['free_beer'] })).status).toBe(422);
  });

  it('stops giving access when a trial is over, before and after the scheduled job', async () => {
    const org = await makeOrg(null);
    await models.PlatformSubscriptionModel.create({ orgId: org.orgId, planId: await planId('professional'), interval: 'month', amount: 4900, status: 'trialing', currentPeriodStart: new Date(), currentPeriodEnd: new Date(), trialEndsAt: new Date(Date.now() - 1000) });
    expect((await org.client.get('/analytics/revenue')).status).toBe(402);
    await endTrials();
    await endTrials();
    expect((await org.client.get('/billing')).body.data.subscription).toMatchObject({ status: 'canceled', running: false });
    expect(await models.NotificationModel.countDocuments({ orgId: org.orgId, title: 'Your trial has ended' })).toBe(1);
  });
});

describe('billing in the local sandbox', () => {
  it('goes through checkout, upgrade, failed renewal, cancellation and back', async () => {
    const org = await makeOrg(null);
    const c = org.client;
    const now = async () => (await c.get('/billing')).body.data.subscription;
    const { url } = (await c.post('/billing/checkout', { planId: await planId('professional'), interval: 'month' })).body.data;
    const checkout = `/billing/sandbox/${url.split('/').at(-1)}`;
    expect((await c.get(checkout)).body.data).toMatchObject({ plan: 'Professional', amount: 4900 });
    expect((await (await makeOrg(null)).client.get(checkout)).status).toBe(404);
    expect((await c.post(checkout)).status).toBe(200);
    expect((await c.post(checkout)).status).toBe(404);
    expect(await now()).toMatchObject({ status: 'active', amount: 4900, paid: true, plan: { key: 'professional' } });
    expect((await c.post('/billing/checkout', { planId: await planId('starter'), interval: 'month' })).body.error.code).toBe('ALREADY_SUBSCRIBED');

    await c.post('/billing/change-plan', { planId: await planId('enterprise'), interval: 'year' });
    expect(await now()).toMatchObject({ amount: 99_000, interval: 'year', plan: { key: 'enterprise' } });
    await c.post('/billing/sandbox-renewal', { succeeds: false });
    expect((await now()).status).toBe('past_due');
    await c.post('/billing/sandbox-renewal', { succeeds: true });
    expect((await now()).status).toBe('active');
    await c.post('/billing/cancel');
    expect(await now()).toMatchObject({ status: 'active', cancelAtPeriodEnd: true });
    await c.post('/billing/resume');
    expect((await now()).cancelAtPeriodEnd).toBe(false);

    const invoices = (await c.get('/billing/invoices')).body.data;
    expect(invoices.map((i: { status: string }) => i.status).sort()).toEqual(['open', 'paid', 'paid']);
    const pdf = await c.get(`/billing/invoices/${invoices[0].id}/pdf`);
    expect(pdf.headers['content-type']).toBe('application/pdf');
  });

  it('refuses a plan that is too small for the team', async () => {
    const org = await makeOrg('professional');
    await makeMember(org.orgId, 'viewer');
    const res = await org.client.post('/billing/change-plan', { planId: await planId('starter'), interval: 'month' });
    expect(res.body.error).toMatchObject({ code: 'PLAN_TOO_SMALL' });
  });
});

describe('team', () => {
  const tokenOf = (link: string) => new URL(link).searchParams.get('token')!;
  it('invites, resends, accepts and withdraws', async () => {
    const org = await makeOrg('professional');
    const email = `${unique('guest')}@test.example`;
    const first = tokenOf((await org.client.post('/invitations', { email, role: 'analyst' })).body.data.devLink);
    expect((await org.client.post('/invitations', { email, role: 'viewer' })).status).toBe(422);
    const [invitation] = (await org.client.get('/invitations')).body.data;
    const second = tokenOf((await org.client.post(`/invitations/${invitation.id}/resend`)).body.data.devLink);
    const guest = new Client();
    expect((await guest.post('/auth/invitations/describe', { token: first })).status).toBe(400);
    expect((await guest.post('/auth/invitations/describe', { token: second })).body.data).toMatchObject({ email, role: 'Analyst', hasAccount: false });
    expect((await guest.post('/auth/invitations/accept', { token: second, name: 'Guest', password: 'weak' })).status).toBe(422);
    expect((await guest.post('/auth/invitations/accept', { token: second, name: 'Guest', password: PASSWORD })).status).toBe(200);
    expect((await guest.get('/auth/me')).body.data.organization.role).toBe('analyst');
    expect((await new Client().post('/auth/invitations/accept', { token: second, name: 'Other', password: PASSWORD })).status).toBe(400);

    await org.client.post('/invitations', { email: 'later@test.example', role: 'viewer' });
    const pending = (await org.client.get('/invitations')).body.data[0].id;
    expect((await org.client.del(`/invitations/${pending}`)).status).toBe(200);
    expect((await org.client.get('/invitations')).body.data).toEqual([]);
  });

  it('asks somebody with an account for their own password', async () => {
    const org = await makeOrg('professional');
    const user = await makeUser();
    const token = tokenOf((await org.client.post('/invitations', { email: user.email, role: 'viewer' })).body.data.devLink);
    expect((await new Client().post('/auth/invitations/accept', { token, password: 'not-my-password-1' })).status).toBe(422);
    expect((await new Client().post('/auth/invitations/accept', { token, password: PASSWORD })).status).toBe(200);
  });

  it('counts invitations as seats and protects the last administrator', async () => {
    const org = await makeOrg('starter');
    expect((await org.client.post('/invitations', { email: 'x@test.example', role: 'viewer' })).body.error).toMatchObject({ code: 'PLAN_UPGRADE_REQUIRED', details: { feature: 'teamMembers' } });
    expect((await org.client.patch(`/team/${org.admin.membershipId}`, { role: 'viewer' })).body.error.code).toBe('OWN_MEMBERSHIP');
    const second = await makeMember(org.orgId, 'org_admin');
    expect((await org.client.patch(`/team/${second.membershipId}`, { role: 'viewer' })).status).toBe(200);
    expect((await org.client.del(`/team/${second.membershipId}`)).status).toBe(200);
    expect((await second.client.get('/analytics/overview')).status).toBe(403);
  });
});

describe('notifications', () => {
  it('come from real events, follow roles and can be muted and read', async () => {
    const org = await makeOrg('enterprise');
    const [analyst, viewer] = [await makeMember(org.orgId, 'analyst'), await makeMember(org.orgId, 'viewer')];
    await analyst.client.patch('/account/preferences', { mutedNotifications: ['customer_new'] });
    const customer = await makeCustomer(org.client);
    await makeSale(org.client, customer, await makeProduct(org.client), { status: 'failed' });
    const types = async (c: Client) => (await c.get('/notifications')).body.data.map((n: { type: string }) => n.type).sort();
    expect(await types(org.client)).toEqual(['customer_new', 'payment_failed']);
    expect(await types(analyst.client)).toEqual(['payment_failed']);
    expect(await types(viewer.client)).toEqual([]);

    const [one] = (await org.client.get('/notifications')).body.data;
    expect((await analyst.client.patch(`/notifications/${one.id}`, { read: true })).status).toBe(404);
    await org.client.patch(`/notifications/${one.id}`, { read: true });
    expect((await org.client.get('/notifications/summary')).body.data.unread).toBe(1);
    await org.client.post('/notifications/read-all');
    expect((await org.client.get('/notifications', { filter: 'unread' })).body.meta.total).toBe(0);
  });

  it('announce milestones and renewals once', async () => {
    const org = await makeOrg('enterprise');
    const [customer, product] = [await makeCustomer(org.client), await makeProduct(org.client, { price: 1_000_000 })];
    await makeSale(org.client, customer, product);
    await makeSale(org.client, customer, product);
    expect(await models.NotificationModel.countDocuments({ orgId: org.orgId, type: 'milestone' })).toBe(1);
    await models.PlatformSubscriptionModel.updateOne({ orgId: org.orgId }, { $set: { currentPeriodEnd: new Date(Date.now() + 3 * 86_400_000) } });
    await announceRenewals();
    await announceRenewals();
    expect(await models.NotificationModel.countDocuments({ orgId: org.orgId, type: 'renewal_upcoming' })).toBe(1);
  });
});

describe('reports', () => {
  it('builds every type as data, CSV and PDF, with the same figures as the dashboard', async () => {
    const org = await makeOrg('enterprise');
    const c = org.client;
    const [customer, product] = [await makeCustomer(c, { name: '=HYPERLINK("x")' }), await makeProduct(c)];
    await makeSale(c, customer, product, { items: [{ productId: product, quantity: 4 }] });
    const month = new Date().toISOString().slice(0, 7);
    const types = (await c.get('/reports/types')).body.data as { type: string }[];
    expect(types).toHaveLength(10);
    for (const { type } of types) {
      const query = { type, range: '30d', month, year: month.slice(0, 4) };
      const preview = await c.get('/reports/preview', query);
      expect(preview.status, type).toBe(200);
      expect(preview.body.data.sections.length).toBeGreaterThan(0);
      const pdf = await c.get('/reports/pdf', query).buffer(true).parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (x: Buffer) => chunks.push(x)).on('end', () => done(null, Buffer.concat(chunks)));
      });
      expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
      expect((await c.get('/reports/csv', query)).headers['content-disposition']).toContain(`${type}-`);
    }
    const sales = (await c.get('/reports/preview', { type: 'sales' })).body.data;
    const figures = (await c.get('/analytics/sales')).body.data.figures;
    expect(sales.figures[0].value).toBe(figures.gross.value);
    expect((await c.get('/reports/csv', { type: 'sales' })).text).toContain(`"'=HYPERLINK(""x"")"`);
    expect((await c.get('/reports/preview', { type: 'monthly' })).status).toBe(422);
  });

  it('keeps reports within the role', async () => {
    const org = await makeOrg('enterprise');
    const viewer = await makeMember(org.orgId, 'viewer');
    await org.client.put('/roles/viewer', { permissions: ['reports:read', 'sales:read', 'analytics:read'] });
    expect((await viewer.client.get('/reports/types')).body.data.map((t: { type: string }) => t.type)).toEqual(['sales', 'monthly', 'custom']);
    expect((await viewer.client.get('/reports/preview', { type: 'revenue' })).status).toBe(403);
    const custom = (await viewer.client.get('/reports/preview', { type: 'custom' })).body.data;
    expect(custom.sections.map((s: { title: string }) => s.title)).toEqual(['Sales over time', 'Sales by product']);
  });
});

describe('platform administration', () => {
  it('normalizes annual plans in the platform MRR and leaves trials out', async () => {
    const before = (await platform.get('/admin/overview')).body.data.figures;
    const org = await makeOrg('professional');
    await models.PlatformSubscriptionModel.updateOne({ orgId: org.orgId }, { $set: { interval: 'year', amount: 49_000 } });
    const trial = await makeOrg('professional');
    await models.PlatformSubscriptionModel.updateOne({ orgId: trial.orgId }, { $set: { status: 'trialing', trialEndsAt: new Date(Date.now() + 1e8) } });
    const after = (await platform.get('/admin/overview')).body.data.figures;
    expect(after.mrr - before.mrr).toBe(4083);
    expect(after.organizations - before.organizations).toBe(2);
  });

  it('writes an audit record for what it changes', async () => {
    const org = await makeOrg('enterprise');
    await platform.patch(`/admin/organizations/${String(org.orgId)}`, { status: 'suspended', reason: 'Unpaid' });
    const log = (await platform.get('/admin/audit-logs', { action: 'organization' })).body.data[0];
    expect(log).toMatchObject({ action: 'organization.suspended', organization: expect.any(String), summary: expect.stringContaining('Unpaid') });
    expect((await platform.patch(`/admin/organizations/${String(newId())}`, { status: 'active' })).status).toBe(404);
  });

  it('answers every page of the panel, without customer data of organizations', async () => {
    for (const path of ['/admin/overview', '/admin/health', '/admin/organizations', '/admin/users', '/admin/plans', '/admin/subscriptions', '/admin/payments', '/admin/audit-logs', '/admin/settings', '/admin/announcements']) {
      const res = await platform.get(path);
      expect(res.status, path).toBe(200);
      expect(res.text).not.toContain('passwordHash');
    }
    const org = await makeOrg('enterprise');
    await makeCustomer(org.client, { name: 'Private Person' });
    expect((await platform.get(`/admin/organizations/${String(org.orgId)}`)).text).not.toContain('private');
    expect((await platform.get('/customers')).status).toBe(403);
  });

  it('closes registration, keeps the trial plan, and sends announcements', async () => {
    const settings = { registrationOpen: false, trialPlanKey: 'professional', trialDays: 14, supportEmail: 'help@test.example', banner: 'Maintenance tonight' };
    await platform.put('/admin/settings', settings);
    const registration = await new Client().post('/auth/register', { name: 'A', email: 'closed@test.example', password: PASSWORD, organization: 'A', country: 'US' });
    expect(registration.body.error.code).toBe('REGISTRATION_CLOSED');
    await platform.put('/admin/settings', { ...settings, registrationOpen: true });
    expect((await platform.patch(`/admin/plans/${await planId('professional')}/status`, { status: 'archived' })).body.error.code).toBe('TRIAL_PLAN');

    const org = await makeOrg('starter');
    await platform.post('/admin/announcements', { title: 'Hello', body: 'New reports are here.', audience: 'admins' });
    expect((await org.client.get('/notifications')).body.data[0]).toMatchObject({ title: 'Hello', type: 'admin' });
  });
});
