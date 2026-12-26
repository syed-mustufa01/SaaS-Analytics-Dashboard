import type { ClientSession } from 'mongoose';
import { inTransaction } from '../config/db.js';
import {
  CustomerModel,
  CustomerSubscriptionModel,
  MrrEventModel,
  ProductModel,
  TransactionModel,
  type CustomerSubscription,
  type MrrEvent,
  type PaymentMethod,
  type SubscriptionStatus,
} from '../models/index.js';
import { addPeriod } from '../utils/dates.js';
import type { OrgContext, RequestMeta } from '../utils/endpoint.js';
import { conflict, invalid, notFound } from '../utils/errors.js';
import { newId, oid, type Id } from '../utils/ids.js';
import { contains, pageMeta, skipOf, sortOf, type Page } from '../utils/list.js';
import { formatMoney, monthlyAmount } from '../utils/money.js';
import { audit } from './audit.service.js';
import { nextNumber } from './counter.service.js';
import { checkMilestones, paymentFailed, paymentSucceeded } from './domainEvents.js';
import { customerNames } from './names.service.js';
import { notifyOrg } from './notify.service.js';
import { touchCustomer } from './sale.service.js';

type Ctx = OrgContext & { meta: RequestMeta };
type Interval = 'month' | 'year';

export async function listSubscriptions(ctx: OrgContext, query: Page & { q: string; sort: string; status?: SubscriptionStatus; productId?: string; customerId?: string }) {
  const people = query.q ? await CustomerModel.find({ orgId: ctx.orgId, $or: [{ name: contains(query.q) }, { email: contains(query.q) }] }, { _id: 1 }).limit(500).lean() : null;
  const filter = {
    orgId: ctx.orgId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.productId ? { productId: oid(query.productId) } : {}),
    ...(query.customerId ? { customerId: oid(query.customerId) } : {}),
    ...(people ? { $or: [{ planName: contains(query.q) }, { customerId: { $in: people.map((p) => p._id) } }] } : {}),
  };
  const [rows, total, summary] = await Promise.all([
    CustomerSubscriptionModel.find(filter).sort(sortOf(query.sort)).skip(skipOf(query)).limit(query.pageSize).lean(),
    CustomerSubscriptionModel.countDocuments(filter),
    CustomerSubscriptionModel.aggregate<{ _id: SubscriptionStatus; count: number; mrr: number }>([{ $match: { orgId: ctx.orgId } }, { $group: { _id: '$status', count: { $sum: 1 }, mrr: { $sum: '$mrr' } } }]),
  ]);
  const names = await customerNames(ctx.orgId, rows.map((r) => r.customerId));
  const now = new Date();
  return {
    rows: rows.map((s) => ({
      id: String(s._id),
      customerId: String(s.customerId),
      customer: names.get(String(s.customerId))?.name ?? 'Unknown',
      productId: String(s.productId),
      plan: s.planName,
      interval: s.interval,
      amount: s.amount,
      mrr: s.mrr,
      status: s.status,
      startedAt: s.startedAt,
      trialEndsAt: s.trialEndsAt,
      currentPeriodEnd: s.currentPeriodEnd,
      paymentDue: s.status !== 'canceled' && s.currentPeriodEnd <= now,
      canceledAt: s.canceledAt,
      cancelReason: s.cancelReason,
    })),
    summary: Object.fromEntries((['trialing', 'active', 'past_due', 'canceled'] as const).map((k) => [k, summary.find((r) => r._id === k)?.count ?? 0])),
    mrr: summary.reduce((n, r) => n + r.mrr, 0),
    meta: pageMeta(query, total),
  };
}

async function own(orgId: Id, id: string) {
  const subscription = await CustomerSubscriptionModel.findOne({ _id: oid(id), orgId }).lean();
  if (!subscription) throw notFound('Subscription');
  return subscription;
}
async function plan(orgId: Id, productId: string, interval: Interval) {
  const product = await ProductModel.findOne({ _id: oid(productId), orgId, billing: 'recurring', status: 'active' }).lean();
  if (!product) throw invalid('productId', 'Choose one of your recurring products.');
  const amount = interval === 'year' ? product.annualPrice : product.price;
  if (amount === null) throw invalid('interval', 'This product has no price per year.');
  return { product, amount, mrr: monthlyAmount(amount, interval) };
}

const event = (s: Pick<CustomerSubscription, '_id' | 'orgId' | 'customerId' | 'productId'>, type: MrrEvent['type'], delta: number, at: Date, session: ClientSession) =>
  MrrEventModel.create([{ orgId: s.orgId, subscriptionId: s._id, customerId: s.customerId, productId: s.productId, type, delta, at }], { session });

/** Changes a subscription only if nobody else did since it was read. */
async function change(before: CustomerSubscription, set: Partial<CustomerSubscription>, session: ClientSession) {
  const result = await CustomerSubscriptionModel.updateOne({ _id: before._id, orgId: before.orgId, status: before.status, mrr: before.mrr, currentPeriodEnd: before.currentPeriodEnd }, { $set: set }, { session });
  if (!result.matchedCount) throw conflict('Somebody else just changed this subscription. Reload and try again.', 'STALE');
}

/** Follows the subscriptions of a customer, unless somebody suspended the customer on purpose. */
async function syncCustomer(orgId: Id, customerId: Id, session: ClientSession) {
  const statuses = (await CustomerSubscriptionModel.find({ orgId, customerId }, { status: 1 }).session(session).lean()).map((s) => s.status);
  const status = statuses.some((s) => s === 'active' || s === 'past_due') ? 'active' : statuses.includes('trialing') ? 'trial' : 'churned';
  await CustomerModel.updateOne({ _id: customerId, orgId, status: { $ne: 'suspended' } }, { $set: { status } }, { session });
}

const nameOf = async (orgId: Id, customerId: Id) => (await customerNames(orgId, [customerId])).get(String(customerId))?.name ?? 'A customer';

async function charge(s: CustomerSubscription, country: string, status: 'succeeded' | 'failed', method: PaymentMethod, reason: string, session: ClientSession, reference: string) {
  await TransactionModel.create(
    [{ orgId: s.orgId, reference, type: 'charge', source: 'subscription', subscriptionId: s._id, productId: s.productId, customerId: s.customerId, country, amount: s.amount, status, method, failureReason: reason, occurredAt: new Date() }],
    { session },
  );
}
const chargeReference = async (orgId: Id) => `CH-${await nextNumber(orgId, 'charge')}`;

export async function createSubscription(ctx: Ctx, input: { customerId: string; productId: string; interval: Interval; trialDays: number; method: PaymentMethod }) {
  const { orgId } = ctx;
  const customer = await CustomerModel.findOne({ _id: oid(input.customerId), orgId, archivedAt: null }).lean();
  if (!customer) throw invalid('customerId', 'Choose one of your customers.');
  const { product, amount, mrr } = await plan(orgId, input.productId, input.interval);
  if (await CustomerSubscriptionModel.exists({ orgId, customerId: customer._id, productId: product._id, status: { $ne: 'canceled' } })) throw conflict('This customer already has a running subscription to this product.', 'ALREADY_SUBSCRIBED');
  const now = new Date();
  const trial = input.trialDays > 0;
  const trialEndsAt = trial ? new Date(now.getTime() + input.trialDays * 86_400_000) : null;
  const subscription = {
    _id: newId(),
    orgId,
    customerId: customer._id,
    productId: product._id,
    planName: product.name,
    interval: input.interval,
    amount,
    mrr: trial ? 0 : mrr,
    status: (trial ? 'trialing' : 'active') as SubscriptionStatus,
    startedAt: now,
    trialEndsAt,
    activatedAt: trial ? null : now,
    currentPeriodStart: now,
    currentPeriodEnd: trialEndsAt ?? addPeriod(now, input.interval),
  };
  const reference = await chargeReference(orgId);
  const returning = Boolean(await CustomerSubscriptionModel.exists({ orgId, customerId: customer._id, activatedAt: { $ne: null } }));
  await inTransaction(async (session) => {
    await CustomerSubscriptionModel.create([subscription], { session });
    if (!trial) {
      await charge(subscription as unknown as CustomerSubscription, customer.country, 'succeeded', input.method, '', session, reference);
      await event(subscription, returning ? 'reactivation' : 'new', mrr, now, session);
    }
    await syncCustomer(orgId, customer._id, session);
    await touchCustomer(orgId, customer._id, now, session);
  });
  await audit(ctx, { action: 'subscription.created', summary: `Subscribed ${customer.name} to ${product.name}`, targetType: 'subscription', targetId: subscription._id });
  await notifyOrg(orgId, 'subscriptions:read', { type: 'subscription_new', title: 'New subscription', body: `${customer.name} ${trial ? 'started a trial of' : 'subscribed to'} ${product.name}.`, link: '/app/subscriptions' });
  if (!trial) await checkMilestones(orgId, ctx.settings.currency);
  return { id: String(subscription._id) };
}

/** Switches plan or interval. The new price applies from the next period; nothing is prorated. */
export async function changePlan(ctx: Ctx, id: string, input: { productId: string; interval: Interval }) {
  const before = await own(ctx.orgId, id);
  if (before.status === 'canceled') throw conflict('This subscription is canceled.', 'CANCELED');
  const { product, amount, mrr } = await plan(ctx.orgId, input.productId, input.interval);
  if (String(before.productId) === input.productId && before.interval === input.interval && before.amount === amount) throw conflict('This is already the current plan.');
  const paying = before.status !== 'trialing';
  const delta = paying ? mrr - before.mrr : 0;
  await inTransaction(async (session) => {
    await change(before, { productId: product._id, planName: product.name, interval: input.interval, amount, mrr: paying ? mrr : 0 }, session);
    if (delta) await event({ ...before, productId: product._id }, delta > 0 ? 'expansion' : 'contraction', delta, new Date(), session);
  });
  await audit(ctx, { action: 'subscription.changed', summary: `Moved ${await nameOf(ctx.orgId, before.customerId)} from ${before.planName} to ${product.name}`, targetType: 'subscription', targetId: id });
}

/** Records the payment for the next period. A failed one marks the subscription as past due and keeps the period. */
export async function recordPayment(ctx: Ctx, id: string, input: { succeeded: boolean; method: PaymentMethod; reason: string }) {
  const { orgId } = ctx;
  const before = await own(orgId, id);
  if (before.status === 'canceled') throw conflict('This subscription is canceled.', 'CANCELED');
  const customer = await CustomerModel.findOne({ _id: before.customerId, orgId }).lean();
  if (!customer) throw notFound('Customer');
  const now = new Date();
  const activating = before.status === 'trialing' && input.succeeded;
  const mrr = monthlyAmount(before.amount, before.interval);
  const start = activating ? now : before.currentPeriodEnd;
  const reference = await chargeReference(orgId);
  await inTransaction(async (session) => {
    if (input.succeeded) {
      await change(before, { status: 'active', mrr, activatedAt: before.activatedAt ?? now, currentPeriodStart: start, currentPeriodEnd: addPeriod(start, before.interval) }, session);
      if (activating) await event(before, 'new', mrr, now, session);
    } else {
      // A trial that never paid stays a trial; it was not revenue, so it cannot be past due.
      await change(before, { status: before.status === 'trialing' ? 'trialing' : 'past_due' }, session);
    }
    await charge(before, customer.country, input.succeeded ? 'succeeded' : 'failed', input.method, input.reason, session, reference);
    await syncCustomer(orgId, before.customerId, session);
    await touchCustomer(orgId, before.customerId, now, session);
  });
  const amount = formatMoney(before.amount, ctx.settings.currency);
  await audit(ctx, { action: 'subscription.payment', summary: `Recorded a ${input.succeeded ? 'successful' : 'failed'} payment of ${amount} from ${customer.name}`, targetType: 'subscription', targetId: id });
  await (input.succeeded ? paymentSucceeded : paymentFailed)(orgId, amount, customer.name, '/app/subscriptions');
  if (input.succeeded) await checkMilestones(orgId, ctx.settings.currency);
}

export async function cancelSubscription(ctx: Ctx, id: string, reason: string) {
  const before = await own(ctx.orgId, id);
  if (before.status === 'canceled') throw conflict('This subscription is already canceled.', 'CANCELED');
  const now = new Date();
  await inTransaction(async (session) => {
    await change(before, { status: 'canceled', mrr: 0, canceledAt: now, cancelReason: reason }, session);
    if (before.mrr) await event(before, 'churn', -before.mrr, now, session);
    await syncCustomer(ctx.orgId, before.customerId, session);
  });
  const who = await nameOf(ctx.orgId, before.customerId);
  await audit(ctx, { action: 'subscription.canceled', summary: `Canceled ${before.planName} for ${who}`, targetType: 'subscription', targetId: id });
  await notifyOrg(ctx.orgId, 'subscriptions:read', { type: 'subscription_canceled', title: 'Subscription canceled', body: `${who} no longer subscribes to ${before.planName}.`, link: '/app/subscriptions' });
}
