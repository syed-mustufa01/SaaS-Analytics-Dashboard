# Payments with Stripe test mode

Tessaly only runs with Stripe **test mode**. A key that starts with `sk_live_` stops the server at start-up, so no real money can move. Card details are typed on Stripe's own pages and never reach Tessaly.

Without Stripe keys, `BILLING_DRIVER=sandbox` simulates checkout, renewals and failed payments locally. It creates the same kind of events that Stripe sends, and is refused when `NODE_ENV=production`.

## Set it up

1. Create a free account at [stripe.com](https://stripe.com) and stay in test mode or a sandbox.
2. Copy the secret key (`sk_test_...`) from *Developers → API keys* to `STRIPE_SECRET_KEY` in `backend/.env`, and set `BILLING_DRIVER=stripe`.
3. Under *Settings → Billing → Customer portal*, save the portal settings once. Turn off plan changes there, because Tessaly checks the limits of a plan before a change.
4. Forward webhooks to your computer with the [Stripe CLI](https://docs.stripe.com/stripe-cli):

   ```bash
   stripe login
   stripe listen --forward-to localhost:4000/api/v1/webhooks/stripe
   ```

   Copy the `whsec_...` it prints to `STRIPE_WEBHOOK_SECRET`, and restart the API.
5. Open *Billing* in Tessaly, choose a plan, and pay with the test card `4242 4242 4242 4242`, any future date and any CVC.

You do not create products or prices by hand. Tessaly creates them the first time a plan is bought, and again after its price changes in the admin panel.

## Webhooks on a server

Add an endpoint at `https://YOUR-API-HOST/api/v1/webhooks/stripe` with these events:

`customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.finalized`, `invoice.paid`, `invoice.payment_failed`, `invoice.voided`, `invoice.marked_uncollectible`

The signature of each event is checked over the exact bytes. An event is handled once, even when Stripe sends it again, and older events never overwrite newer ones.

## Useful test cards

| Card | Result |
|---|---|
| 4242 4242 4242 4242 | Succeeds |
| 4000 0025 0000 3155 | Asks for 3-D Secure |
| 4000 0000 0000 9995 | Declined, insufficient funds |
| 4000 0000 0000 0341 | Accepted first, fails when it is charged later |

## What was checked

The calls to Stripe were checked against Stripe's official mock server, and the webhooks with signed events. **They have not run against a real Stripe test account yet**, because that needs your keys.
