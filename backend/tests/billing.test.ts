import Stripe from 'stripe';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { BillingEvent, InvoiceObject, SubscriptionObject } from '../src/services/billing/events.js';

/** This file runs the server the way it runs with Stripe. No request leaves the computer. */
vi.hoisted(() => {
  process.env.BILLING_DRIVER = 'stripe';
  process.env.STRIPE_SECRET_KEY = 'sk_test_123';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
});
import { app, makeOrg, models, newId, unique, useDatabase } from './helpers.js';
import { processBillingEvent } from '../src/services/billing/webhook.service.js';
import { parseEnv } from '../src/config/env.js';

useDatabase();
const stripe = new Stripe('sk_test_123');
const seconds = (days = 0) => Math.floor(Date.now() / 1000) + days * 86_400;

async function setup(plan: 'starter' | 'professional' = 'professional') {
  const org = await makeOrg(null);
  const customer = unique('cus_');
  await models.OrganizationModel.updateOne({ _id: org.orgId }, { $set: { stripeCustomerId: customer } });
  const price = unique('price_');
  const row = (await models.PlanModel.findOneAndUpdate({ key: plan }, { $set: { 'stripePrices.month': price } }, { returnDocument: 'after' }).lean())!;
  return { ...org, customer, price, plan: row, sub: unique('sub_') };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const event = (type: string, object: unknown, created = seconds()): BillingEvent => ({ id: unique('evt_'), type, created, data: { object } });
const subscription = (s: Setup, over: Partial<SubscriptionObject> = {}): SubscriptionObject => ({
  id: s.sub, customer: s.customer, status: 'active', cancel_at_period_end: false, canceled_at: null, trial_end: null, metadata: {},
  items: { data: [{ current_period_start: seconds(), current_period_end: seconds(30), quantity: 1, price: { id: s.price, unit_amount: s.plan.priceMonthly, recurring: { interval: 'month' }, metadata: {} } }] },
  ...over,
});
const invoice = (s: Setup, over: Partial<InvoiceObject> = {}): InvoiceObject => ({
  id: unique('in_'), number: unique('T-'), customer: s.customer, status: 'paid', currency: 'usd', amount_due: 4900, amount_paid: 4900, attempt_count: 1, created: seconds(), period_start: seconds(), period_end: seconds(30),
  status_transitions: { paid_at: seconds() }, lines: { data: [{ description: 'Professional', period: { start: seconds(), end: seconds(30) } }] }, ...over,
});
function deliver(body: BillingEvent & { livemode?: boolean }, secret = 'whsec_test', timestamp?: number) {
  const payload = JSON.stringify(body);
  return request(app).post('/api/v1/webhooks/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', stripe.webhooks.generateTestHeaderString({ payload, secret, ...(timestamp ? { timestamp } : {}) })).send(payload);
}
const current = (s: Setup) => models.PlatformSubscriptionModel.findOne({ stripeSubscriptionId: s.sub }).lean();

describe('Stripe webhooks', () => {
  it('accepts only correctly signed, recent test-mode events', async () => {
    const s = await setup();
    const body = event('customer.subscription.created', subscription(s));
    expect((await deliver(body, 'whsec_wrong')).body.error.code).toBe('INVALID_SIGNATURE');
    expect((await deliver(body, 'whsec_test', seconds() - 3600)).status).toBe(400);
    expect((await request(app).post('/api/v1/webhooks/stripe').set('Content-Type', 'application/json').send(JSON.stringify(body))).status).toBe(400);
    expect((await deliver({ ...body, livemode: true })).body.error.code).toBe('LIVE_MODE');
    expect(await current(s)).toBeNull();
    expect((await deliver(body)).body).toEqual({ received: true, result: 'processed' });
    expect(await current(s)).toMatchObject({ status: 'active', amount: 4900 });
  });

  it('applies an event once, also when it arrives many times at the same moment', async () => {
    const s = await setup();
    await processBillingEvent(event('customer.subscription.created', subscription(s)));
    const paid = event('invoice.paid', invoice(s));
    const results = await Promise.all(Array.from({ length: 6 }, () => deliver(paid)));
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(results.filter((r) => r.body.result === 'processed')).toHaveLength(1);
    expect(await models.PaymentModel.countDocuments({ orgId: s.orgId })).toBe(1);
    expect(await models.InvoiceModel.countDocuments({ orgId: s.orgId })).toBe(1);
    expect(await models.NotificationModel.countDocuments({ orgId: s.orgId, type: 'payment_succeeded' })).toBe(1);
    // The same payment under another event id is not a second payment either.
    await processBillingEvent({ ...paid, id: unique('evt_') });
    expect(await models.PaymentModel.countDocuments({ orgId: s.orgId })).toBe(1);
  });

  it('leaves nothing behind when processing fails, so Stripe can try again', async () => {
    const s = await setup();
    const body = event('customer.subscription.created', subscription({ ...s, price: 'price_unknown' }));
    expect((await deliver(body)).status).toBe(500);
    expect(await current(s)).toBeNull();
    expect(await models.WebhookEventModel.findById(body.id).lean()).toMatchObject({ status: 'failed' });
    await models.PlanModel.updateOne({ _id: s.plan._id }, { $set: { 'stripePrices.month': 'price_unknown' } });
    expect((await deliver(body)).body.result).toBe('processed');
    expect(await current(s)).toMatchObject({ status: 'active' });
  });

  it('ignores late events and never revives a canceled subscription', async () => {
    const s = await setup();
    const now = seconds();
    await processBillingEvent(event('customer.subscription.created', subscription(s), now - 100));
    await processBillingEvent(event('customer.subscription.updated', subscription(s, { status: 'past_due' }), now - 10));
    expect(await processBillingEvent(event('customer.subscription.updated', subscription(s), now - 50))).toBe('ignored');
    expect((await current(s))!.status).toBe('past_due');
    await processBillingEvent(event('customer.subscription.deleted', subscription(s, { status: 'canceled', canceled_at: now }), now));
    await processBillingEvent(event('customer.subscription.updated', subscription(s), now + 5));
    expect((await current(s))!.status).toBe('canceled');
  });

  it('ignores unknown customers and unknown kinds of events', async () => {
    const s = await setup();
    expect(await processBillingEvent(event('customer.subscription.created', subscription({ ...s, customer: 'cus_nobody' })))).toBe('ignored');
    expect(await processBillingEvent(event('product.created', {}))).toBe('ignored');
  });

  it('records a failed payment, warns the organization and settles it later', async () => {
    const s = await setup();
    await processBillingEvent(event('customer.subscription.created', subscription(s)));
    const id = unique('in_');
    await processBillingEvent(event('invoice.payment_failed', invoice(s, { id, status: 'open', amount_paid: 0, status_transitions: { paid_at: null } })));
    expect(await models.InvoiceModel.findOne({ stripeInvoiceId: id }).lean()).toMatchObject({ status: 'open', amountPaid: 0 });
    expect(await models.NotificationModel.countDocuments({ orgId: s.orgId, type: 'payment_failed' })).toBe(1);
    await processBillingEvent(event('invoice.paid', invoice(s, { id, attempt_count: 2 })));
    await processBillingEvent(event('invoice.payment_failed', invoice(s, { id, status: 'open', amount_paid: 0, status_transitions: { paid_at: null } })));
    expect(await models.InvoiceModel.findOne({ stripeInvoiceId: id }).lean()).toMatchObject({ status: 'paid', amountPaid: 4900 });
    const payments = (await s.client.get('/billing/payments')).body.data.map((p: { status: string }) => p.status).sort();
    expect(payments).toEqual(['failed', 'succeeded']);
  });

  it('does not count invoices over zero as payments, and applies refunds', async () => {
    const s = await setup();
    await processBillingEvent(event('invoice.paid', invoice(s, { amount_due: 0, amount_paid: 0 })));
    expect(await models.PaymentModel.countDocuments({ orgId: s.orgId })).toBe(0);
    await processBillingEvent(event('invoice.paid', invoice(s)));
    const refund = event('charge.refunded', { id: 'ch_1', customer: s.customer, amount: 4900, amount_refunded: 1900 });
    await processBillingEvent(refund);
    await processBillingEvent(refund);
    expect(await models.PaymentModel.findOne({ orgId: s.orgId }).lean()).toMatchObject({ amount: 4900, refunded: 1900 });
  });

  it('replaces the trial of the registration, and keeps one running subscription', async () => {
    const s = await setup();
    await models.PlatformSubscriptionModel.create({ orgId: s.orgId, planId: s.plan._id, interval: 'month', amount: 4900, status: 'trialing', currentPeriodStart: new Date(), currentPeriodEnd: new Date(), trialEndsAt: new Date(Date.now() + 1e9) });
    await processBillingEvent(event('customer.subscription.created', subscription(s)));
    const rows = await models.PlatformSubscriptionModel.find({ orgId: s.orgId }).sort({ createdAt: 1 }).lean();
    expect(rows.map((r) => r.status)).toEqual(['canceled', 'active']);
    await expect(models.PlatformSubscriptionModel.create({ orgId: s.orgId, planId: s.plan._id, interval: 'month', amount: 1, status: 'active', currentPeriodStart: new Date(), currentPeriodEnd: new Date() })).rejects.toThrow(/duplicate/);
  });

  it('keeps what organizations pay out of what organizations earn', async () => {
    const s = await setup();
    await processBillingEvent(event('customer.subscription.created', subscription(s)));
    await processBillingEvent(event('invoice.paid', invoice(s)));
    const { figures } = (await s.client.get('/analytics/overview')).body.data;
    expect([figures.revenue.value, figures.mrr.value]).toEqual([0, 0]);
    expect(await models.TransactionModel.countDocuments({ orgId: s.orgId })).toBe(0);
  });
});

describe('configuration', () => {
  const base = { MONGODB_URI: 'mongodb://x', JWT_ACCESS_SECRET: 'x'.repeat(32) };
  it('refuses live Stripe keys everywhere and development switches in production', () => {
    expect(() => parseEnv({ ...base, STRIPE_SECRET_KEY: 'sk_live_abc' })).toThrow(/test-mode/);
    expect(() => parseEnv({ ...base, NODE_ENV: 'production', BILLING_DRIVER: 'sandbox' })).toThrow(/production/);
    expect(() => parseEnv({ ...base, NODE_ENV: 'production', SHOW_EMAIL_LINKS: 'true' })).toThrow(/production/);
    expect(() => parseEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(/32/);
    expect(parseEnv({ ...base, STRIPE_SECRET_KEY: 'sk_test_abc' }).BILLING_DRIVER).toBe('stripe');
  });
  it('mentions no organization for ids that do not exist', async () => {
    const s = await setup();
    expect((await s.client.get(`/billing/invoices/${String(newId())}/pdf`)).status).toBe(404);
  });
});
