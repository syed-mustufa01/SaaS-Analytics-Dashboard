/**
 * Stands in for Stripe during local development. It takes no payment details and
 * moves no money: it only creates events in Stripe's format and hands them to the
 * same processing that real webhooks use. The server refuses to start with it in
 * production.
 */
import { appUrl } from '../../config/env.js';
import { OrganizationModel, PlanModel, PlatformSubscriptionModel, type Organization, type Plan, type PlatformSubscription } from '../../models/index.js';
import { randomToken } from '../../utils/crypto.js';
import { addPeriod } from '../../utils/dates.js';
import { conflict, notFound } from '../../utils/errors.js';
import { sameId, type Id } from '../../utils/ids.js';
import type { InvoiceObject, SubscriptionObject } from './events.js';
import { priceOf, type BillingGateway, type Interval } from './gateway.js';
import { processBillingEvent } from './webhook.service.js';

const sandboxId = (prefix: string) => `${prefix}_sandbox_${randomToken().replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}`;
const seconds = (at: Date) => Math.floor(at.getTime() / 1000);
const emit = (type: string, object: SubscriptionObject | InvoiceObject) => processBillingEvent({ id: sandboxId('evt'), type, created: seconds(new Date()), data: { object } });

interface Checkout {
  orgId: Id;
  planId: Id;
  interval: Interval;
  trialEnd: Date | null;
  expires: number;
}
/** Only lives as long as the development server. */
const checkouts = new Map<string, Checkout>();

async function customerOf(org: Organization) {
  if (org.stripeCustomerId) return org.stripeCustomerId;
  const id = sandboxId('cus');
  await OrganizationModel.updateOne({ _id: org._id }, { $set: { stripeCustomerId: id } });
  return id;
}

/** A plan is found again through its price, exactly as with Stripe. */
async function priceIdOf(plan: Plan, interval: Interval) {
  const known = plan.stripePrices[interval];
  if (known) return known;
  const id = sandboxId('price');
  await PlanModel.updateOne({ _id: plan._id }, { $set: { [`stripePrices.${interval}`]: id } });
  return id;
}

async function subscriptionObject(org: Organization, s: Pick<PlatformSubscription, 'interval' | 'amount' | 'status' | 'currentPeriodStart' | 'currentPeriodEnd' | 'trialEndsAt' | 'cancelAtPeriodEnd'> & { stripeSubscriptionId: string }, plan: Plan): Promise<SubscriptionObject> {
  return {
    id: s.stripeSubscriptionId,
    customer: await customerOf(org),
    status: s.status,
    cancel_at_period_end: s.cancelAtPeriodEnd,
    canceled_at: s.status === 'canceled' ? seconds(new Date()) : null,
    trial_end: s.trialEndsAt ? seconds(s.trialEndsAt) : null,
    metadata: { orgId: String(org._id) },
    items: {
      data: [
        {
          current_period_start: seconds(s.currentPeriodStart),
          current_period_end: seconds(s.currentPeriodEnd),
          quantity: 1,
          price: { id: await priceIdOf(plan, s.interval), unit_amount: s.amount, recurring: { interval: s.interval }, metadata: { planId: String(plan._id) } },
        },
      ],
    },
  };
}

async function invoiceObject(org: Organization, plan: Plan, s: { interval: Interval; amount: number; currentPeriodStart: Date; currentPeriodEnd: Date }, paid: boolean): Promise<InvoiceObject> {
  const now = seconds(new Date());
  const period = { start: seconds(s.currentPeriodStart), end: seconds(s.currentPeriodEnd) };
  return {
    id: sandboxId('in'),
    number: `SBX-${String(now).slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`,
    customer: await customerOf(org),
    status: paid ? 'paid' : 'open',
    currency: plan.currency.toLowerCase(),
    amount_due: s.amount,
    amount_paid: paid ? s.amount : 0,
    attempt_count: 1,
    created: now,
    period_start: period.start,
    period_end: period.end,
    status_transitions: { paid_at: paid ? now : null },
    lines: { data: [{ description: `Tessaly ${plan.name}, ${s.interval === 'year' ? 'annual' : 'monthly'} (sandbox)`, period }] },
    failure_reason: paid ? undefined : 'Card declined (simulated)',
  };
}

function openCheckout(id: string, orgId: Id) {
  const checkout = checkouts.get(id);
  if (!checkout || !sameId(checkout.orgId, orgId) || checkout.expires < Date.now()) throw notFound('Checkout');
  return checkout;
}

export async function describeCheckout(id: string, orgId: Id) {
  const checkout = openCheckout(id, orgId);
  const plan = await PlanModel.findById(checkout.planId).lean();
  if (!plan) throw notFound('Plan');
  return { plan: plan.name, description: plan.description, interval: checkout.interval, amount: priceOf(plan, checkout.interval), currency: plan.currency, trialEnd: checkout.trialEnd };
}

export async function completeCheckout(id: string, org: Organization) {
  const checkout = openCheckout(id, org._id);
  const plan = await PlanModel.findById(checkout.planId).lean();
  if (!plan) throw notFound('Plan');
  checkouts.delete(id);
  const now = new Date();
  const trial = checkout.trialEnd && checkout.trialEnd > now ? checkout.trialEnd : null;
  const subscription = {
    stripeSubscriptionId: sandboxId('sub'),
    interval: checkout.interval,
    amount: priceOf(plan, checkout.interval),
    status: trial ? ('trialing' as const) : ('active' as const),
    currentPeriodStart: now,
    currentPeriodEnd: trial ?? addPeriod(now, checkout.interval),
    trialEndsAt: trial,
    cancelAtPeriodEnd: false,
  };
  await emit('customer.subscription.created', await subscriptionObject(org, subscription, plan));
  if (!trial) await emit('invoice.paid', await invoiceObject((await OrganizationModel.findById(org._id).lean())!, plan, subscription, true));
}

async function planOf(subscription: PlatformSubscription) {
  const plan = await PlanModel.findById(subscription.planId).lean();
  if (!plan || !subscription.stripeSubscriptionId) throw conflict('Subscribe to a plan first.', 'NO_SUBSCRIPTION');
  return { plan, current: { ...subscription, stripeSubscriptionId: subscription.stripeSubscriptionId } };
}

/** Lets a developer see what happens at the end of a period without waiting for a month. */
export async function simulateRenewal(org: Organization, subscription: PlatformSubscription, succeeds: boolean) {
  const { plan, current } = await planOf(subscription);
  const start = current.status === 'trialing' ? new Date() : current.currentPeriodEnd;
  const next = { ...current, currentPeriodStart: start, currentPeriodEnd: addPeriod(start, current.interval) };
  await emit(succeeds ? 'invoice.paid' : 'invoice.payment_failed', await invoiceObject(org, plan, next, succeeds));
  await emit('customer.subscription.updated', await subscriptionObject(org, succeeds ? { ...next, status: 'active', trialEndsAt: null } : { ...current, status: 'past_due' }, plan));
}

export const sandboxGateway: BillingGateway = {
  async checkout({ org, plan, interval, trialEnd }) {
    const id = randomToken();
    checkouts.set(id, { orgId: org._id, planId: plan._id, interval, trialEnd, expires: Date.now() + 3_600_000 });
    return `${appUrl}/app/billing/sandbox/${id}`;
  },
  async changePlan({ org, subscription, plan, interval }) {
    const { current } = await planOf(subscription);
    const switched = interval !== current.interval;
    const now = new Date();
    const next = { ...current, interval, amount: priceOf(plan, interval), ...(switched && current.status !== 'trialing' ? { currentPeriodStart: now, currentPeriodEnd: addPeriod(now, interval) } : {}) };
    await emit('customer.subscription.updated', await subscriptionObject(org, next, plan));
  },
  async setCancelAtPeriodEnd({ org, subscription, cancel }) {
    const { plan, current } = await planOf(subscription);
    await emit('customer.subscription.updated', await subscriptionObject(org, { ...current, cancelAtPeriodEnd: cancel }, plan));
  },
  async cancelNow({ org, subscription }) {
    const { plan, current } = await planOf(subscription);
    await emit('customer.subscription.deleted', await subscriptionObject(org, { ...current, status: 'canceled' }, plan));
  },
  portal: () => Promise.reject(conflict('The customer portal is hosted by Stripe, so it needs Stripe test keys. In the sandbox, use the buttons on this page.', 'SANDBOX')),
};

/** For the scheduler: what Stripe would do by itself when a period ends. */
export async function endDueSubscriptions(now = new Date()) {
  const due = await PlatformSubscriptionModel.find({ stripeSubscriptionId: { $regex: '^sub_sandbox_' }, cancelAtPeriodEnd: true, status: { $ne: 'canceled' }, currentPeriodEnd: { $lte: now } }).lean();
  for (const subscription of due) {
    const org = await OrganizationModel.findById(subscription.orgId).lean();
    if (org) await sandboxGateway.cancelNow({ org, subscription });
  }
}
