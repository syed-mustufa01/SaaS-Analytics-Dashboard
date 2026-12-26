import type { Organization } from '../models/index.js';
import { CustomerModel, TransactionModel } from '../models/index.js';
import type { Id } from '../utils/ids.js';
import { formatMoney } from '../utils/money.js';
import { notifyOrg } from './notify.service.js';

const REVENUE_STEPS = [10_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 5_000_000].map((n) => n * 100);
const CUSTOMER_STEPS = [10, 50, 100, 250, 500, 1000, 5000, 10_000];

/** Announces the highest milestone reached. The key makes sure each one is announced once. */
export async function checkMilestones(orgId: Organization['_id'], currency: string) {
  const [[row], customers] = await Promise.all([
    TransactionModel.aggregate<{ gross: number }>([{ $match: { orgId, type: 'charge', status: 'succeeded' } }, { $group: { _id: null, gross: { $sum: '$amount' } } }]),
    CustomerModel.countDocuments({ orgId, archivedAt: null }),
  ]);
  const revenue = REVENUE_STEPS.filter((s) => s <= (row?.gross ?? 0)).at(-1);
  const people = CUSTOMER_STEPS.filter((s) => s <= customers).at(-1);
  if (revenue) {
    const amount = formatMoney(revenue, currency).replace(/\.00$/, '');
    await notifyOrg(orgId, 'analytics:read', { type: 'milestone', title: `${amount} in revenue`, body: `Your total gross revenue has passed ${amount}.`, link: '/app', dedupeKey: `revenue:${String(orgId)}:${revenue}` });
  }
  if (people) {
    await notifyOrg(orgId, 'analytics:read', { type: 'milestone', title: `${people} customers`, body: `You now have at least ${people} customers.`, link: '/app/customers', dedupeKey: `customers:${String(orgId)}:${people}` });
  }
}

export const paymentFailed = (orgId: Id, amount: string, who: string, link: string) =>
  notifyOrg(orgId, 'transactions:read', { type: 'payment_failed', title: `Payment of ${amount} failed`, body: `The payment from ${who} did not go through.`, link });
export const paymentSucceeded = (orgId: Id, amount: string, who: string, link: string) =>
  notifyOrg(orgId, 'transactions:read', { type: 'payment_succeeded', title: `Payment of ${amount} received`, body: `${who} paid ${amount}.`, link });
