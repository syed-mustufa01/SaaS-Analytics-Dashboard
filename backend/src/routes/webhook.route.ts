import express, { type Router } from 'express';
import { env, stripeReady } from '../config/env.js';
import { processBillingEvent } from '../services/billing/webhook.service.js';
import { AppError, badRequest } from '../utils/errors.js';
import type { BillingEvent } from '../services/billing/events.js';

/**
 * Stripe calls this without cookies, so it stays outside the session and CSRF
 * checks. The signature takes their place, and it covers the raw bytes, so the
 * body must not be parsed before.
 */
export function mountStripeWebhook(router: Router) {
  router.post('/webhooks/stripe', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res, next) => {
    try {
      if (!stripeReady || !env.STRIPE_WEBHOOK_SECRET) throw new AppError(503, 'BILLING_NOT_CONFIGURED', 'Stripe is not set up on this server.');
      const { readStripeEvent } = await import('../services/billing/stripe.gateway.js');
      let event: BillingEvent & { livemode?: boolean };
      try {
        event = readStripeEvent(req.body as Buffer, req.get('stripe-signature') ?? '');
      } catch {
        throw badRequest('The signature is not valid.', 'INVALID_SIGNATURE');
      }
      if (event.livemode) throw badRequest('Live mode events are not accepted.', 'LIVE_MODE');
      res.json({ received: true, result: await processBillingEvent(event) });
    } catch (error) {
      next(error);
    }
  });
}
