import type { ClientSession } from 'mongoose';
import { inTransaction } from '../../config/db.js';
import {
  InvoiceModel,
  OrganizationModel,
  PaymentModel,
  PlanModel,
  PlatformSubscriptionModel,
  WebhookEventModel,
  type Invoice,
  type Organization,
  type PlatformSubscription,
} from '../../models/index.js';
import { isDuplicateKey } from '../../utils/errors.js';
import { newId, oid } from '../../utils/ids.js';
import { logger } from '../../utils/logger.js';
import { formatMoney } from '../../utils/money.js';
import { auditSystem } from '../audit.service.js';
import { notifyOrg, notifyPlatform } from '../notify.service.js';
import { idOf, type BillingEvent, type InvoiceObject, type SubscriptionObject } from './events.js';

const date = (seconds: number) => new Date(seconds * 1000);
/** Things to tell people once the database changes are really stored. */
type After = (() => Promise<unknown>)[];

async function organizationOf(customer: string | null, session: ClientSession, orgId?: string): Promise<Organization | null> {
  const found = customer ? await OrganizationModel.findOne({ stripeCustomerId: customer }).session(session).lean() : null;
  return found ?? (orgId && /^[a-f\d]{24}$/.test(orgId) ? OrganizationModel.findById(oid(orgId)).session(session).lean() : null);
}

/** Stripe knows more states than Tessaly needs. Null means: not a subscription yet, because the first payment is open. */
function statusOf(status: string): PlatformSubscription['status'] | null {
  if (status === 'trialing' || status === 'active' || status === 'past_due' || status === 'canceled') return status;
  if (status === 'unpaid' || status === 'paused' || status === 'incomplete_expired') return 'canceled';
  return null;
}

async function syncSubscription(event: BillingEvent, session: ClientSession, after: After): Promise<boolean> {
  const object = event.data.object as SubscriptionObject;
  const status = event.type === 'customer.subscription.deleted' ? 'canceled' : statusOf(object.status);
  const org = await organizationOf(idOf(object.customer), session, object.metadata.orgId);
  const item = object.items.data[0];
  if (!org || !status || !item) return false;

  const existing = await PlatformSubscriptionModel.findOne({ stripeSubscriptionId: object.id }).session(session).lean();
  const at = date(event.created);
  // Stripe does not promise the order of events, and a canceled subscription never comes back.
  if (existing && (existing.status === 'canceled' || (existing.syncedAt && existing.syncedAt > at))) return false;

  const plan =
    (await PlanModel.findOne({ $or: [{ 'stripePrices.month': item.price.id }, { 'stripePrices.year': item.price.id }] }).session(session).lean()) ??
    // The plan was repriced since; the price remembers which plan it belonged to.
    (/^[a-f\d]{24}$/.test(item.price.metadata.planId ?? '') ? await PlanModel.findById(oid(item.price.metadata.planId!)).session(session).lean() : null);
  if (!plan) throw new Error(`The Stripe price ${item.price.id} does not belong to a plan.`);

  const canceled = status === 'canceled';
  const endedAt = object.ended_at ?? object.canceled_at;
  const values = {
    planId: plan._id,
    interval: item.price.recurring?.interval === 'year' ? ('year' as const) : ('month' as const),
    amount: (item.price.unit_amount ?? 0) * (item.quantity ?? 1),
    status,
    currentPeriodStart: date(item.current_period_start),
    currentPeriodEnd: date(item.current_period_end),
    trialEndsAt: object.trial_end ? date(object.trial_end) : null,
    cancelAtPeriodEnd: !canceled && (object.cancel_at_period_end || Boolean(object.cancel_at)),
    canceledAt: canceled ? (endedAt ? date(endedAt) : at) : null,
    syncedAt: at,
  };
  if (existing) await PlatformSubscriptionModel.updateOne({ _id: existing._id }, { $set: values }, { session });
  else {
    // The first paid subscription replaces the trial that started with registration.
    if (!canceled) await PlatformSubscriptionModel.updateMany({ orgId: org._id, stripeSubscriptionId: null, status: { $ne: 'canceled' } }, { $set: { status: 'canceled', canceledAt: at } }, { session });
    await PlatformSubscriptionModel.create([{ orgId: org._id, stripeSubscriptionId: object.id, ...values }], { session });
  }
  const customerId = idOf(object.customer);
  if (!org.stripeCustomerId && customerId) await OrganizationModel.updateOne({ _id: org._id }, { $set: { stripeCustomerId: customerId } }, { session });

  const became = (s: PlatformSubscription['status']) => status === s && existing?.status !== s;
  const movedPlan = existing && String(existing.planId) !== String(plan._id);
  if (!existing && !canceled) {
    after.push(
      () => notifyOrg(org._id, 'billing:manage', { type: 'subscription_new', title: `Welcome to ${plan.name}`, body: 'Your Tessaly subscription is running.', link: '/app/billing' }),
      () => notifyPlatform({ type: 'subscription_new', title: 'New subscription', body: `${org.name} subscribed to ${plan.name}.`, link: '/admin/subscriptions' }),
      () => auditSystem(org._id, 'Billing', { action: 'billing.subscribed', summary: `Subscribed to ${plan.name}`, targetType: 'subscription', targetId: object.id }),
    );
  }
  if (movedPlan) after.push(() => auditSystem(org._id, 'Billing', { action: 'billing.plan_changed', summary: `Moved to the plan ${plan.name}`, targetType: 'subscription', targetId: object.id }));
  if (existing && became('canceled')) {
    after.push(
      () => notifyOrg(org._id, 'billing:manage', { type: 'subscription_canceled', title: 'Your subscription has ended', body: 'Choose a plan to keep using all features.', link: '/app/billing' }),
      () => notifyPlatform({ type: 'subscription_canceled', title: 'Subscription canceled', body: `${org.name} left ${plan.name}.`, link: '/admin/subscriptions' }),
      () => auditSystem(org._id, 'Billing', { action: 'billing.canceled', summary: `The ${plan.name} subscription ended`, targetType: 'subscription', targetId: object.id }),
    );
  }
  return true;
}

async function syncInvoice(event: BillingEvent, session: ClientSession, after: After): Promise<boolean> {
  const object = event.data.object as InvoiceObject;
  const org = await organizationOf(idOf(object.customer), session);
  if (!org || !object.id || !object.status || object.status === 'draft') return false;
  const line = object.lines.data.at(-1);
  const paid = object.status === 'paid';
  const values = {
    orgId: org._id,
    number: object.number ?? object.id,
    description: line?.description ?? 'Tessaly subscription',
    currency: object.currency.toUpperCase(),
    amountDue: object.amount_due,
    amountPaid: object.amount_paid,
    status: object.status as Invoice['status'],
    periodStart: date(line?.period.start ?? object.period_start),
    periodEnd: date(line?.period.end ?? object.period_end),
    issuedAt: date(object.created),
    paidAt: paid ? date(object.status_transitions.paid_at ?? event.created) : null,
    hostedUrl: object.hosted_invoice_url ?? null,
    pdfUrl: object.invoice_pdf ?? null,
  };
  const existing = await InvoiceModel.findOne({ stripeInvoiceId: object.id }).session(session).lean();
  // Paid is final. A late "finalized" or "failed" event must not reopen the invoice.
  const settled = existing?.status === 'paid' && !paid;
  const invoiceId = existing?._id ?? newId();
  if (!existing) await InvoiceModel.create([{ _id: invoiceId, stripeInvoiceId: object.id, ...values }], { session });
  else if (!settled) await InvoiceModel.updateOne({ _id: invoiceId }, { $set: values }, { session });

  const failed = event.type === 'invoice.payment_failed';
  if (!failed && event.type !== 'invoice.paid') return true;
  // Trials produce invoices over zero. Those are paid, but no money moved.
  const amount = failed ? object.amount_due : object.amount_paid;
  if (!amount) return true;
  const attemptKey = failed ? `${object.id}:failed:${object.attempt_count}` : `${object.id}:paid`;
  await PaymentModel.updateOne(
    { attemptKey },
    { $setOnInsert: { orgId: org._id, invoiceId, amount, currency: values.currency, status: failed ? 'failed' : 'succeeded', failureReason: failed ? (object.failure_reason ?? 'The payment was declined') : '', attemptKey, occurredAt: date(event.created) } },
    { upsert: true, session },
  );
  const money = formatMoney(amount, values.currency);
  if (failed && !settled) {
    after.push(
      () => notifyOrg(org._id, 'billing:manage', { type: 'payment_failed', title: 'Your Tessaly payment failed', body: `We could not collect ${money}. Please update your payment method.`, link: '/app/billing' }),
      () => notifyPlatform({ type: 'payment_failed', title: 'Payment failed', body: `${money} from ${org.name} could not be collected.`, link: '/admin/payments' }),
      () => auditSystem(org._id, 'Billing', { action: 'billing.payment_failed', summary: `A payment of ${money} failed`, targetType: 'invoice', targetId: invoiceId }),
    );
  }
  if (!failed) {
    after.push(
      () => notifyOrg(org._id, 'billing:manage', { type: 'payment_succeeded', title: 'Payment received', body: `Thank you. We received ${money} for your subscription.`, link: '/app/billing' }),
      () => auditSystem(org._id, 'Billing', { action: 'billing.paid', summary: `Paid the invoice ${values.number} over ${money}`, targetType: 'invoice', targetId: invoiceId }),
    );
  }
  return true;
}

/**
 * Refunds are made in the Stripe dashboard. Current Stripe charges do not name their
 * invoice, so the charge is matched to the latest payment of the same customer and amount.
 */
async function syncRefund(event: BillingEvent, session: ClientSession): Promise<boolean> {
  const object = event.data.object as { id: string; amount_refunded: number; metadata?: Record<string, string>; customer: string | { id: string } | null; amount: number };
  const org = await organizationOf(idOf(object.customer), session);
  if (!org) return false;
  const match = { orgId: org._id, status: 'succeeded' as const, amount: object.amount };
  const payment =
    (await PaymentModel.findOne({ ...match, stripeChargeId: object.id }).session(session).lean()) ??
    (await PaymentModel.findOne({ ...match, stripeChargeId: null }).sort({ occurredAt: -1 }).session(session).lean());
  if (!payment) return false;
  await PaymentModel.updateOne({ _id: payment._id }, { $set: { stripeChargeId: object.id }, $max: { refunded: Math.min(object.amount_refunded, payment.amount) } }, { session });
  return true;
}

type Handler = (event: BillingEvent, session: ClientSession, after: After) => Promise<boolean>;
const HANDLERS: Record<string, Handler> = {
  'customer.subscription.created': syncSubscription,
  'customer.subscription.updated': syncSubscription,
  'customer.subscription.deleted': syncSubscription,
  'invoice.finalized': syncInvoice,
  'invoice.paid': syncInvoice,
  'invoice.payment_failed': syncInvoice,
  'invoice.voided': syncInvoice,
  'invoice.marked_uncollectible': syncInvoice,
  'charge.refunded': syncRefund,
};
export const HANDLED_EVENTS = Object.keys(HANDLERS);

/**
 * Applies an event exactly once. Recording the event id and changing the data
 * happen in one transaction: a repeated delivery finds the id and does nothing,
 * and a failed one leaves nothing behind, so Stripe can safely send it again.
 */
export async function processBillingEvent(event: BillingEvent): Promise<'processed' | 'ignored' | 'duplicate'> {
  let after: After = [];
  let outcome: 'processed' | 'ignored' | 'duplicate';
  try {
    outcome = await inTransaction(async (session) => {
      after = [];
      const known = await WebhookEventModel.findById(event.id).session(session).lean();
      if (known && known.status !== 'failed') return 'duplicate' as const;
      const handler = HANDLERS[event.type];
      const applied = handler ? await handler(event, session, after) : false;
      const status = applied ? ('processed' as const) : ('ignored' as const);
      const row = { type: event.type, status, error: '', receivedAt: new Date() };
      if (known) await WebhookEventModel.updateOne({ _id: event.id }, { $set: row }, { session });
      else await WebhookEventModel.create([{ _id: event.id, ...row }], { session });
      return status;
    });
  } catch (error) {
    // The same event was being processed twice at once and the other one won.
    if (isDuplicateKey(error) && (await WebhookEventModel.exists({ _id: event.id, status: { $ne: 'failed' } }))) return 'duplicate';
    const message = error instanceof Error ? error.message.slice(0, 300) : 'Unknown error';
    await WebhookEventModel.updateOne({ _id: event.id }, { $set: { type: event.type, status: 'failed', error: message, receivedAt: new Date() } }, { upsert: true });
    logger.error({ err: error, event: event.id, type: event.type }, 'A billing event could not be processed');
    throw error;
  }
  if (outcome === 'processed') for (const tell of after) await tell();
  return outcome;
}
