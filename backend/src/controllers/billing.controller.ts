import { z } from 'zod';
import { FEATURES } from '../config/entitlements.js';
import * as billing from '../services/billing/billing.service.js';
import { billingProvider } from '../services/billing/gateway.js';
import { platformSettings } from '../services/organization.service.js';
import { download, endpoint, page } from '../utils/endpoint.js';
import { conflict, notFound } from '../utils/errors.js';
import { invoiceToPdf } from '../utils/pdf.js';
import { id, idParams, paging } from '../validators/common.js';

const tag = 'Billing';
const access = { permission: 'billing:manage' } as const;
const choice = z.object({ planId: id, interval: z.enum(['month', 'year']) });
const sandbox = async () => {
  if (billingProvider !== 'sandbox') throw notFound('Endpoint');
  return import('../services/billing/sandbox.gateway.js');
};
const sandboxParams = z.object({ checkoutId: z.string().min(20).max(100) });

export const billingEndpoints = [
  endpoint({ method: 'get', path: '/plans', tag: 'Subscription plans', summary: 'Plans on offer, for the pricing page', access: 'public', handler: async () => ({ plans: await billing.listPublicPlans(), features: FEATURES, trialDays: (await platformSettings()).trialDays }) }),
  endpoint({ method: 'get', path: '/billing', tag, summary: 'Your plan, usage and what you can switch to', access, handler: (ctx) => billing.billingOverview(ctx) }),
  endpoint({ method: 'post', path: '/billing/checkout', tag, summary: 'Start a checkout and get its address', access, body: choice, handler: (ctx) => billing.startCheckout(ctx, ctx.body) }),
  endpoint({ method: 'post', path: '/billing/change-plan', tag, summary: 'Upgrade, downgrade or change the interval', access, body: choice, handler: (ctx) => billing.changePlatformPlan(ctx, ctx.body) }),
  endpoint({ method: 'post', path: '/billing/cancel', tag, summary: 'Cancel at the end of the period', access, handler: (ctx) => billing.setCancel(ctx, true) }),
  endpoint({ method: 'post', path: '/billing/resume', tag, summary: 'Keep a subscription that was going to end', access, handler: (ctx) => billing.setCancel(ctx, false) }),
  endpoint({ method: 'post', path: '/billing/portal', tag, summary: 'Get the address of the Stripe customer portal', access, handler: (ctx) => billing.openPortal(ctx) }),
  endpoint({
    method: 'get',
    path: '/billing/invoices',
    tag,
    summary: 'Your Tessaly invoices',
    access,
    query: z.object(paging(10)),
    handler: async (ctx) => {
      const { rows, meta } = await billing.listInvoices({ orgId: ctx.orgId }, ctx.query);
      return page(rows, meta);
    },
  }),
  endpoint({
    method: 'get',
    path: '/billing/invoices/:id/pdf',
    tag,
    summary: 'An invoice as PDF',
    access,
    limiter: 'export',
    produces: 'application/pdf',
    params: idParams,
    handler: async (ctx) => {
      const invoice = await billing.getInvoice(ctx.orgId, ctx.params.id);
      return download(`${invoice.number}.pdf`, 'application/pdf', await invoiceToPdf(invoice, ctx.org.name));
    },
  }),
  endpoint({
    method: 'get',
    path: '/billing/payments',
    tag,
    summary: 'Your payments to Tessaly',
    access,
    query: z.object(paging(10)),
    handler: async (ctx) => {
      const { rows, meta } = await billing.listPayments({ orgId: ctx.orgId }, ctx.query);
      return page(rows, meta);
    },
  }),
  endpoint({ method: 'get', path: '/billing/sandbox/:checkoutId', tag: 'Billing sandbox', summary: 'Local development only: a simulated checkout', access, params: sandboxParams, handler: async (ctx) => (await sandbox()).describeCheckout(ctx.params.checkoutId, ctx.orgId) }),
  endpoint({ method: 'post', path: '/billing/sandbox/:checkoutId', tag: 'Billing sandbox', summary: 'Local development only: complete a simulated checkout', access, params: sandboxParams, handler: async (ctx) => (await sandbox()).completeCheckout(ctx.params.checkoutId, ctx.org) }),
  endpoint({
    method: 'post',
    path: '/billing/sandbox-renewal',
    tag: 'Billing sandbox',
    summary: 'Local development only: simulate the next renewal',
    access,
    body: z.object({ succeeds: z.boolean() }),
    handler: async (ctx) => {
      const driver = await sandbox();
      if (!ctx.subscription) throw conflict('Subscribe to a plan first.', 'NO_SUBSCRIPTION');
      await driver.simulateRenewal(ctx.org, ctx.subscription, ctx.body.succeeds);
    },
  }),
];
