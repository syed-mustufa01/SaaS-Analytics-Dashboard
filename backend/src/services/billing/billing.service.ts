import { CustomerModel, InvoiceModel, PaymentModel, PlanModel, PlatformSubscriptionModel, ProductModel, type Plan } from '../../models/index.js';
import type { OrgContext, RequestMeta } from '../../utils/endpoint.js';
import { conflict, notFound } from '../../utils/errors.js';
import { oid, type Id } from '../../utils/ids.js';
import { pageMeta, skipOf, type Page } from '../../utils/list.js';
import { audit } from '../audit.service.js';
import { isRunning } from '../context.service.js';
import { seatsUsed } from '../team.service.js';
import { billingProvider, gateway, type Interval } from './gateway.js';

type Ctx = OrgContext & { meta: RequestMeta };

export const planView = (p: Plan) => ({
  id: String(p._id),
  key: p.key,
  name: p.name,
  description: p.description,
  highlights: p.highlights,
  currency: p.currency,
  priceMonthly: p.priceMonthly,
  priceAnnual: p.priceAnnual,
  intervals: p.intervals,
  features: p.features,
  limits: p.limits,
  trialDays: p.trialDays,
  featured: p.featured,
  sortOrder: p.sortOrder,
  status: p.status,
});

export const listPublicPlans = async () => (await PlanModel.find({ status: 'active' }).sort({ sortOrder: 1 }).lean()).map(planView);

async function usage(orgId: Id) {
  const [teamMembers, customers, products] = await Promise.all([seatsUsed(orgId), CustomerModel.countDocuments({ orgId, archivedAt: null }), ProductModel.countDocuments({ orgId, status: 'active' })]);
  return { teamMembers, customers, products };
}

export async function billingOverview(ctx: OrgContext) {
  const last = ctx.subscription ?? (await PlatformSubscriptionModel.findOne({ orgId: ctx.orgId }).sort({ createdAt: -1 }).lean());
  const [plan, used, plans] = await Promise.all([last ? PlanModel.findById(last.planId).lean() : null, usage(ctx.orgId), listPublicPlans()]);
  return {
    provider: billingProvider,
    subscription:
      last && plan
        ? {
            plan: planView(plan),
            interval: last.interval,
            amount: last.amount,
            status: last.status,
            running: isRunning(last),
            paid: Boolean(last.stripeSubscriptionId),
            currentPeriodStart: last.currentPeriodStart,
            currentPeriodEnd: last.currentPeriodEnd,
            trialEndsAt: last.trialEndsAt,
            cancelAtPeriodEnd: last.cancelAtPeriodEnd,
            canceledAt: last.canceledAt,
          }
        : null,
    entitlements: ctx.entitlements,
    usage: used,
    plans,
  };
}

async function choosePlan(ctx: OrgContext, planId: string, interval: Interval) {
  const plan = await PlanModel.findOne({ _id: oid(planId), status: 'active' }).lean();
  if (!plan || !plan.intervals.includes(interval)) throw notFound('Plan');
  const used = await usage(ctx.orgId);
  const names = { teamMembers: 'team members', customers: 'customers', products: 'products' } as const;
  for (const key of ['teamMembers', 'customers', 'products'] as const) {
    const limit = plan.limits[key];
    if (limit !== null && used[key] > limit) throw conflict(`${plan.name} includes ${limit} ${names[key]}, and you have ${used[key]}. Remove some first.`, 'PLAN_TOO_SMALL');
  }
  return plan;
}

const paidSubscription = (ctx: OrgContext) => (ctx.subscription?.stripeSubscriptionId ? ctx.subscription : null);
function needPaid(ctx: OrgContext) {
  const subscription = paidSubscription(ctx);
  if (!subscription) throw conflict('Subscribe to a plan first.', 'NO_SUBSCRIPTION');
  return subscription;
}

export async function startCheckout(ctx: Ctx, input: { planId: string; interval: Interval }) {
  if (paidSubscription(ctx)) throw conflict('You already have a subscription. Change its plan instead.', 'ALREADY_SUBSCRIBED');
  const plan = await choosePlan(ctx, input.planId, input.interval);
  // What is left of the trial is kept. Stripe accepts a trial end only if it is at least two days away.
  const left = ctx.subscription?.trialEndsAt;
  const trialEnd = left && left.getTime() > Date.now() + 49 * 3_600_000 ? left : null;
  const url = await (await gateway()).checkout({ org: ctx.org, email: ctx.user.email, plan, interval: input.interval, trialEnd });
  await audit(ctx, { action: 'billing.checkout_started', summary: `Started the checkout for ${plan.name}`, targetType: 'plan', targetId: plan._id });
  return { url };
}

export async function changePlatformPlan(ctx: Ctx, input: { planId: string; interval: Interval }) {
  const subscription = needPaid(ctx);
  if (String(subscription.planId) === input.planId && subscription.interval === input.interval) throw conflict('This is already your plan.');
  const plan = await choosePlan(ctx, input.planId, input.interval);
  await (await gateway()).changePlan({ org: ctx.org, subscription, plan, interval: input.interval });
  await audit(ctx, { action: 'billing.plan_requested', summary: `Requested the plan ${plan.name}`, targetType: 'plan', targetId: plan._id });
}

export async function setCancel(ctx: Ctx, cancel: boolean) {
  const subscription = needPaid(ctx);
  if (subscription.cancelAtPeriodEnd === cancel) throw conflict('Nothing to change.');
  await (await gateway()).setCancelAtPeriodEnd({ org: ctx.org, subscription, cancel });
  await audit(ctx, { action: cancel ? 'billing.cancel_requested' : 'billing.resumed', summary: cancel ? 'Canceled the subscription for the end of the period' : 'Kept the subscription' });
}

export async function openPortal(ctx: Ctx) {
  needPaid(ctx);
  return { url: await (await gateway()).portal(ctx.org) };
}

export async function listInvoices(filter: { orgId?: Id }, page: Page) {
  const [rows, total] = await Promise.all([InvoiceModel.find(filter).sort({ issuedAt: -1, _id: -1 }).skip(skipOf(page)).limit(page.pageSize).lean(), InvoiceModel.countDocuments(filter)]);
  return {
    rows: rows.map((i) => ({ id: String(i._id), orgId: String(i.orgId), number: i.number, description: i.description, currency: i.currency, amountDue: i.amountDue, amountPaid: i.amountPaid, status: i.status, periodStart: i.periodStart, periodEnd: i.periodEnd, issuedAt: i.issuedAt, paidAt: i.paidAt, hostedUrl: i.hostedUrl })),
    meta: pageMeta(page, total),
  };
}

export async function listPayments(filter: { orgId?: Id | { $in: Id[] }; status?: 'succeeded' | 'failed' }, page: Page) {
  const [rows, total] = await Promise.all([PaymentModel.find(filter).sort({ occurredAt: -1, _id: -1 }).skip(skipOf(page)).limit(page.pageSize).lean(), PaymentModel.countDocuments(filter)]);
  const invoices = await InvoiceModel.find({ _id: { $in: rows.flatMap((r) => r.invoiceId ?? []) } }, { number: 1 }).lean();
  return {
    rows: rows.map((p) => ({ id: String(p._id), orgId: String(p.orgId), invoice: invoices.find((i) => String(i._id) === String(p.invoiceId))?.number ?? null, amount: p.amount, refunded: p.refunded, currency: p.currency, status: p.status, failureReason: p.failureReason, occurredAt: p.occurredAt })),
    meta: pageMeta(page, total),
  };
}

export async function getInvoice(orgId: Id, id: string) {
  const invoice = await InvoiceModel.findOne({ _id: oid(id), orgId }).lean();
  if (!invoice) throw notFound('Invoice');
  return invoice;
}
