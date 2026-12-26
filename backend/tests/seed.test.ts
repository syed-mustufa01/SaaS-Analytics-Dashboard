import { beforeAll, describe, expect, it } from 'vitest';
import { ORGANIZATIONS, SUPER_ADMIN } from '../src/seed/fixtures.js';
import { seedDemo, type DemoSummary } from '../src/seed/demo.js';
import * as m from '../src/services/metrics.service.js';
import { trailingMonths } from '../src/services/range.service.js';
import { dayIn } from '../src/utils/dates.js';
import { Client, models, PASSWORD, useDatabase } from './helpers.js';

useDatabase();
let summary: DemoSummary;
beforeAll(async () => {
  summary = await seedDemo({ password: PASSWORD });
});
const everything = { start: new Date(0), end: new Date(Date.now() + 1e9) };

describe('demo data', () => {
  it('has the promised size', () => {
    expect(summary).toMatchObject({ organizations: 5, members: 25, customers: 200, products: 20, sales: 500 });
  });

  it('agrees with itself: ledger, orders, subscriptions and MRR', async () => {
    for (const org of await models.OrganizationModel.find({}).lean()) {
      const orgId = org._id;
      const [sales, ledger, subscriptions, mrr] = await Promise.all([
        m.salesTotals(orgId, everything),
        m.moneyTotals(orgId, everything, { source: 'sale' }),
        models.CustomerSubscriptionModel.find({ orgId }).lean(),
        m.mrrAt(orgId, everything.end),
      ]);
      expect({ gross: ledger.gross, refunds: ledger.refunds }, org.name).toEqual({ gross: sales.gross, refunds: sales.refunds });
      expect(mrr).toBe(subscriptions.reduce((n, s) => n + s.mrr, 0));
      const items = await m.salesByItem(orgId, everything, 'product');
      expect(items.reduce((n, i) => n + i.amount, 0)).toBe(sales.gross);
      const year = trailingMonths(dayIn('UTC', new Date()), 14, 'UTC');
      const months = await m.moneySeries(orgId, year, 'UTC');
      const all = await m.moneyTotals(orgId, everything);
      expect(months.reduce((n, r) => n + r.net, 0)).toBe(all.net);
      expect(months.filter((r) => r.gross > 0).length).toBeGreaterThanOrEqual(10);
      expect(await models.TransactionModel.countDocuments({ orgId, occurredAt: { $gt: new Date() } })).toBe(0);
    }
  });

  it('shows every state the pages can show', async () => {
    expect((await models.SaleModel.distinct('status')).sort()).toEqual(['completed', 'failed', 'partially_refunded', 'pending', 'refunded']);
    expect((await models.CustomerSubscriptionModel.distinct('status')).sort()).toEqual(['active', 'canceled', 'past_due', 'trialing']);
    expect((await models.CustomerModel.distinct('status')).sort()).toEqual(['active', 'churned', 'inactive', 'suspended', 'trial']);
    expect((await models.PlatformSubscriptionModel.distinct('status')).sort()).toEqual(['active', 'canceled', 'past_due', 'trialing']);
    expect((await models.MrrEventModel.distinct('type')).sort()).toEqual(['churn', 'contraction', 'expansion', 'new']);
  });

  it('has a working account for every role', async () => {
    const team = ORGANIZATIONS[0]!.team;
    for (const person of team.slice(0, 3)) {
      const me = (await (await new Client().signIn(person.email)).get('/auth/me')).body.data;
      expect(me.organization.role).toBe(person.role);
    }
    expect((await (await new Client().signIn(SUPER_ADMIN.email)).get('/admin/overview')).status).toBe(200);
  });
});
