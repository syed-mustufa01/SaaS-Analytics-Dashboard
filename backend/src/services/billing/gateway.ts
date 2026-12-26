import { env } from '../../config/env.js';
import type { Organization, Plan, PlatformSubscription } from '../../models/index.js';
import { AppError } from '../../utils/errors.js';

export type Interval = 'month' | 'year';
export const priceOf = (plan: Pick<Plan, 'priceMonthly' | 'priceAnnual'>, interval: Interval) => (interval === 'year' ? plan.priceAnnual : plan.priceMonthly);

/** What the application needs from a payment provider. Changes come back as events, never as return values. */
export interface BillingGateway {
  checkout(input: { org: Organization; email: string; plan: Plan; interval: Interval; trialEnd: Date | null }): Promise<string>;
  changePlan(input: { org: Organization; subscription: PlatformSubscription; plan: Plan; interval: Interval }): Promise<void>;
  setCancelAtPeriodEnd(input: { org: Organization; subscription: PlatformSubscription; cancel: boolean }): Promise<void>;
  cancelNow(input: { org: Organization; subscription: PlatformSubscription }): Promise<void>;
  portal(org: Organization): Promise<string>;
}

export type BillingProvider = 'stripe' | 'sandbox' | 'none';
export const billingProvider: BillingProvider = env.BILLING_DRIVER === 'sandbox' ? 'sandbox' : env.STRIPE_SECRET_KEY ? 'stripe' : 'none';

export async function gateway(): Promise<BillingGateway> {
  if (billingProvider === 'sandbox') return (await import('./sandbox.gateway.js')).sandboxGateway;
  if (billingProvider === 'stripe') return (await import('./stripe.gateway.js')).stripeGateway;
  throw new AppError(503, 'BILLING_NOT_CONFIGURED', 'Payments are not set up on this server. Add Stripe test keys, as docs/STRIPE.md explains.');
}
