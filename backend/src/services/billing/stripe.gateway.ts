import Stripe from 'stripe';
import { appUrl, env } from '../../config/env.js';
import { OrganizationModel, PlanModel, type Organization, type Plan } from '../../models/index.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';
import type { BillingEvent } from './events.js';
import { priceOf, type BillingGateway, type Interval } from './gateway.js';

const base = env.STRIPE_API_BASE ? new URL(env.STRIPE_API_BASE) : null;
export const stripe = new Stripe(env.STRIPE_SECRET_KEY || 'sk_test_not_configured', {
  maxNetworkRetries: 2,
  appInfo: { name: 'Tessaly' },
  ...(base ? { host: base.hostname, port: base.port, protocol: base.protocol === 'http:' ? 'http' : 'https' } : {}),
});

/** Checks the signature over the exact bytes Stripe sent. Throws when it does not match or is too old. */
export const readStripeEvent = (payload: Buffer, signature: string) => stripe.webhooks.constructEvent(payload, signature, env.STRIPE_WEBHOOK_SECRET) as unknown as BillingEvent;

async function call<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.error({ err: error }, 'A request to Stripe failed');
    throw new AppError(502, 'BILLING_UNAVAILABLE', 'The payment provider did not accept the request. Please try again later.');
  }
}

async function customerOf(org: Organization, email?: string): Promise<string> {
  if (org.stripeCustomerId) return org.stripeCustomerId;
  // The idempotency key keeps a double click from creating two customers.
  const customer = await stripe.customers.create({ name: org.name, email, metadata: { orgId: String(org._id) } }, { idempotencyKey: `customer-${String(org._id)}` });
  await OrganizationModel.updateOne({ _id: org._id }, { $set: { stripeCustomerId: customer.id } });
  return customer.id;
}

/** Stripe prices cannot be edited, so a plan gets a new one the first time it is needed after a price change. */
async function priceIdOf(plan: Plan, interval: Interval): Promise<string> {
  const known = plan.stripePrices[interval];
  if (known) return known;
  let product = plan.stripeProductId;
  if (!product) {
    product = (await stripe.products.create({ name: `Tessaly ${plan.name}`, metadata: { planId: String(plan._id) } }, { idempotencyKey: `product-${String(plan._id)}` })).id;
    await PlanModel.updateOne({ _id: plan._id }, { $set: { stripeProductId: product } });
  }
  const amount = priceOf(plan, interval);
  const price = await stripe.prices.create(
    { product, currency: plan.currency.toLowerCase(), unit_amount: amount, recurring: { interval }, metadata: { planId: String(plan._id) } },
    { idempotencyKey: `price-${String(plan._id)}-${interval}-${amount}` },
  );
  await PlanModel.updateOne({ _id: plan._id }, { $set: { [`stripePrices.${interval}`]: price.id } });
  return price.id;
}

export const stripeGateway: BillingGateway = {
  checkout: ({ org, email, plan, interval, trialEnd }) =>
    call(async () => {
      const metadata = { orgId: String(org._id), planId: String(plan._id) };
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: await customerOf(org, email),
        client_reference_id: String(org._id),
        line_items: [{ price: await priceIdOf(plan, interval), quantity: 1 }],
        subscription_data: { metadata, ...(trialEnd ? { trial_end: Math.floor(trialEnd.getTime() / 1000) } : {}) },
        success_url: `${appUrl}/app/billing?checkout=success`,
        cancel_url: `${appUrl}/app/billing?checkout=canceled`,
      });
      if (!session.url) throw new Error('Stripe returned no checkout address.');
      return session.url;
    }),
  changePlan: ({ subscription, plan, interval }) =>
    call(async () => {
      const current = await stripe.subscriptions.retrieve(subscription.stripeSubscriptionId!);
      await stripe.subscriptions.update(current.id, {
        items: [{ id: current.items.data[0]!.id, price: await priceIdOf(plan, interval) }],
        proration_behavior: 'create_prorations',
        metadata: { ...current.metadata, planId: String(plan._id) },
      });
    }),
  setCancelAtPeriodEnd: ({ subscription, cancel }) => call(async () => void (await stripe.subscriptions.update(subscription.stripeSubscriptionId!, { cancel_at_period_end: cancel }))),
  cancelNow: ({ subscription }) => call(async () => void (await stripe.subscriptions.cancel(subscription.stripeSubscriptionId!))),
  portal: (org) => call(async () => (await stripe.billingPortal.sessions.create({ customer: await customerOf(org), return_url: `${appUrl}/app/billing` })).url),
};
