import { databaseStats, pingDatabase } from '../config/db.js';
import type { Feature } from '../config/entitlements.js';
import { ROLE_LABELS } from '../config/permissions.js';
import {
  AuditLogModel,
  MembershipModel,
  NotificationModel,
  OrganizationModel,
  PaymentModel,
  PlanModel,
  PlatformSettingsModel,
  PlatformSubscriptionModel,
  RefreshTokenModel,
  UserModel,
  WebhookEventModel,
  type PlatformSettings,
  type PlatformSubscription,
  type SubscriptionStatus,
} from '../models/index.js';
import type { RequestMeta, UserContext } from '../utils/endpoint.js';
import { conflict, invalid, isDuplicateKey, notFound } from '../utils/errors.js';
import { processHealth } from '../utils/health.js';
import { oid, sameId, type Id } from '../utils/ids.js';
import { contains, pageMeta, skipOf, sortOf, type Page } from '../utils/list.js';
import { growth, monthlyAmount } from '../utils/money.js';
import type { RangeInput } from '../validators/common.js';
import { auditPlatform, listAudit } from './audit.service.js';
import { billingProvider, gateway } from './billing/gateway.js';
import { planView } from './billing/billing.service.js';
import { fillBuckets } from './metrics.service.js';
import { platformSettings } from './organization.service.js';
import { publicRange, resolveRange, trailingMonths, type Period, type Range } from './range.service.js';
import { revokeSessions } from './session.service.js';

type Ctx = UserContext & { meta: RequestMeta };
/** The platform reports in UTC, because its organizations are in many time zones. */
const ZONE = 'UTC';
const within = (p: Pick<Period, 'start' | 'end'>) => ({ $gte: p.start, $lt: p.end });

const PAYING = ['active', 'past_due'] as const;
async function platformMrr() {
  const rows = await PlatformSubscriptionModel.aggregate<{ _id: { planId: Id; interval: 'month' | 'year' }; amounts: number[] }>([
    { $match: { status: { $in: [...PAYING] } } },
    { $group: { _id: { planId: '$planId', interval: '$interval' }, amounts: { $push: '$amount' } } },
  ]);
  // Rounded per subscription, exactly as an organization's own MRR is.
  return rows.map((r) => ({ planId: String(r._id.planId), count: r.amounts.length, mrr: r.amounts.reduce((n, a) => n + monthlyAmount(a, r._id.interval), 0) }));
}

async function platformMoney(p: Pick<Period, 'start' | 'end'>) {
  const rows = await PaymentModel.aggregate<{ _id: string; amount: number; refunded: number; count: number }>([
    { $match: { occurredAt: within(p) } },
    { $group: { _id: '$status', amount: { $sum: '$amount' }, refunded: { $sum: '$refunded' }, count: { $sum: 1 } } },
  ]);
  const ok = rows.find((r) => r._id === 'succeeded');
  const failed = rows.find((r) => r._id === 'failed');
  return { revenue: (ok?.amount ?? 0) - (ok?.refunded ?? 0), payments: ok?.count ?? 0, failedPayments: failed?.count ?? 0, failedAmount: failed?.amount ?? 0 };
}

async function series(range: Range) {
  const day = (field: string) => ({ $dateToString: { date: `$${field}`, format: '%Y-%m-%d', timezone: ZONE } });
  const [money, organizations] = await Promise.all([
    PaymentModel.aggregate<{ _id: string; revenue: number }>([
      { $match: { occurredAt: within(range), status: 'succeeded' } },
      { $group: { _id: day('occurredAt'), revenue: { $sum: { $subtract: ['$amount', '$refunded'] } } } },
    ]),
    OrganizationModel.aggregate<{ _id: string; organizations: number }>([{ $match: { createdAt: within(range) } }, { $group: { _id: day('createdAt'), organizations: { $sum: 1 } } }]),
  ]);
  const revenue = fillBuckets(money.map((r) => ({ day: r._id, revenue: r.revenue })), range, ['revenue'] as const);
  const added = fillBuckets(organizations.map((r) => ({ day: r._id, organizations: r.organizations })), range, ['organizations'] as const);
  return revenue.map((r, i) => ({ ...r, organizations: added[i]!.organizations }));
}

export async function adminOverview(input: RangeInput) {
  const range = resolveRange(input, ZONE);
  const [organizations, suspended, users, newOrganizations, before, newUsers, running, canceled, plans, mrr, money, moneyBefore, year, activity] = await Promise.all([
    OrganizationModel.countDocuments({}),
    OrganizationModel.countDocuments({ status: 'suspended' }),
    UserModel.countDocuments({}),
    OrganizationModel.countDocuments({ createdAt: within(range) }),
    OrganizationModel.countDocuments({ createdAt: within(range.previous) }),
    UserModel.countDocuments({ createdAt: within(range) }),
    PlatformSubscriptionModel.aggregate<{ _id: SubscriptionStatus; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    PlatformSubscriptionModel.countDocuments({ canceledAt: within(range), stripeSubscriptionId: { $ne: null } }),
    PlanModel.find({}).sort({ sortOrder: 1 }).lean(),
    platformMrr(),
    platformMoney(range),
    platformMoney(range.previous),
    series(trailingMonths(range.to, 12, ZONE)),
    AuditLogModel.find({}).sort({ createdAt: -1, _id: -1 }).limit(8).lean(),
  ]);
  const total = mrr.reduce((n, r) => n + r.mrr, 0);
  const count = (status: SubscriptionStatus) => running.find((r) => r._id === status)?.count ?? 0;
  return {
    range: publicRange(range),
    figures: {
      organizations,
      suspended,
      users,
      newOrganizations,
      newOrganizationsChange: growth(newOrganizations, before),
      newUsers,
      activeSubscriptions: count('active') + count('past_due'),
      trialing: count('trialing'),
      pastDue: count('past_due'),
      canceled,
      mrr: total,
      arr: total * 12,
      revenue: money.revenue,
      revenueChange: growth(money.revenue, moneyBefore.revenue),
      failedPayments: money.failedPayments,
      failedAmount: money.failedAmount,
    },
    byPlan: plans.map((p) => ({ key: p.key, name: p.name, count: mrr.filter((r) => r.planId === String(p._id)).reduce((n, r) => n + r.count, 0), mrr: mrr.filter((r) => r.planId === String(p._id)).reduce((n, r) => n + r.mrr, 0) })),
    months: year,
    activity: activity.map((a) => ({ id: String(a._id), actor: a.actorName, action: a.action, summary: a.summary, createdAt: a.createdAt })),
  };
}

export async function systemHealth() {
  const day = new Date(Date.now() - 86_400_000);
  const [databaseMs, database, sessions, webhooks, failedWebhooks, unread] = await Promise.all([
    pingDatabase(),
    databaseStats(),
    RefreshTokenModel.countDocuments({ rotatedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }),
    WebhookEventModel.countDocuments({ receivedAt: { $gte: day } }),
    WebhookEventModel.countDocuments({ receivedAt: { $gte: day }, status: 'failed' }),
    NotificationModel.countDocuments({ readAt: null }),
  ]);
  return { ...processHealth(), databaseMs, database, sessions, webhooks, failedWebhooks, unreadNotifications: unread, billingProvider };
}

// ------------------------------------------------------- organizations

async function organizationNames(ids: Id[]) {
  const rows = await OrganizationModel.find({ _id: { $in: ids } }, { name: 1, slug: 1 }).lean();
  return new Map(rows.map((r) => [String(r._id), r.name]));
}

export async function listOrganizations(query: Page & { q: string; sort: string; status?: 'active' | 'suspended' }) {
  const filter = { ...(query.status ? { status: query.status } : {}), ...(query.q ? { $or: [{ name: contains(query.q) }, { slug: contains(query.q) }] } : {}) };
  const [rows, total] = await Promise.all([OrganizationModel.find(filter, { logo: 0 }).sort(sortOf(query.sort)).skip(skipOf(query)).limit(query.pageSize).lean(), OrganizationModel.countDocuments(filter)]);
  const ids = rows.map((r) => r._id);
  const [members, subscriptions, plans] = await Promise.all([
    MembershipModel.aggregate<{ _id: Id; count: number }>([{ $match: { orgId: { $in: ids } } }, { $group: { _id: '$orgId', count: { $sum: 1 } } }]),
    PlatformSubscriptionModel.find({ orgId: { $in: ids } }).sort({ createdAt: -1 }).lean(),
    PlanModel.find({}, { name: 1 }).lean(),
  ]);
  return {
    rows: rows.map((o) => {
      const own = subscriptions.filter((s) => sameId(s.orgId, o._id));
      const current = own.find((s) => s.status !== 'canceled') ?? own[0];
      return {
        id: String(o._id),
        name: o.name,
        slug: o.slug,
        country: o.country,
        industry: o.industry,
        status: o.status,
        createdAt: o.createdAt,
        members: members.find((m) => sameId(m._id, o._id))?.count ?? 0,
        plan: plans.find((p) => sameId(p._id, current?.planId))?.name ?? null,
        subscriptionStatus: current?.status ?? null,
      };
    }),
    meta: pageMeta(query, total),
  };
}

/** Members and billing only. The customers and sales of an organization stay private, also from the platform. */
export async function getOrganization(id: string) {
  const org = await OrganizationModel.findById(oid(id)).lean();
  if (!org) throw notFound('Organization');
  const [memberships, subscriptions, plans, payments, activity] = await Promise.all([
    MembershipModel.find({ orgId: org._id }).lean(),
    PlatformSubscriptionModel.find({ orgId: org._id }).sort({ createdAt: -1 }).lean(),
    PlanModel.find({}).lean(),
    PaymentModel.aggregate<{ _id: null; paid: number }>([{ $match: { orgId: org._id, status: 'succeeded' } }, { $group: { _id: null, paid: { $sum: { $subtract: ['$amount', '$refunded'] } } } }]),
    listAudit({ orgId: org._id }, { page: 1, pageSize: 8, q: '' }),
  ]);
  const users = await UserModel.find({ _id: { $in: memberships.map((m) => m.userId) } }, { name: 1, email: 1 }).lean();
  return {
    id: String(org._id),
    name: org.name,
    slug: org.slug,
    status: org.status,
    country: org.country,
    industry: org.industry,
    website: org.website,
    createdAt: org.createdAt,
    totalPaid: payments[0]?.paid ?? 0,
    members: memberships.map((m) => ({ id: String(m.userId), name: users.find((u) => sameId(u._id, m.userId))?.name ?? 'Unknown', email: users.find((u) => sameId(u._id, m.userId))?.email ?? '', role: ROLE_LABELS[m.role], status: m.status })),
    subscriptions: subscriptions.map((s) => subscriptionView(s, org.name, plans.find((p) => sameId(p._id, s.planId))?.name ?? 'Removed plan')),
    activity: activity.rows,
  };
}

export async function setOrganizationStatus(ctx: Ctx, id: string, status: 'active' | 'suspended', reason: string) {
  const org = await OrganizationModel.findOneAndUpdate({ _id: oid(id), status: { $ne: status } }, { $set: { status } }).lean();
  if (!org) throw (await OrganizationModel.exists({ _id: oid(id) })) ? conflict('Nothing to change.') : notFound('Organization');
  await auditPlatform(ctx, org._id, { action: status === 'suspended' ? 'organization.suspended' : 'organization.reactivated', summary: `${status === 'suspended' ? 'Suspended' : 'Reactivated'} ${org.name}${reason ? `: ${reason}` : ''}`, targetType: 'organization', targetId: id });
}

// --------------------------------------------------------------- users

export async function listUsers(query: Page & { q: string; sort: string; status?: 'active' | 'suspended' }) {
  const filter = { ...(query.status ? { status: query.status } : {}), ...(query.q ? { $or: [{ name: contains(query.q) }, { email: contains(query.q) }] } : {}) };
  const [rows, total] = await Promise.all([UserModel.find(filter, { passwordHash: 0, avatar: 0 }).sort(sortOf(query.sort)).skip(skipOf(query)).limit(query.pageSize).lean(), UserModel.countDocuments(filter)]);
  const memberships = await MembershipModel.find({ userId: { $in: rows.map((r) => r._id) } }).lean();
  const names = await organizationNames(memberships.map((m) => m.orgId));
  return {
    rows: rows.map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      status: u.status,
      verified: Boolean(u.emailVerifiedAt),
      isSuperAdmin: u.platformRole === 'super_admin',
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      organizations: memberships.filter((m) => sameId(m.userId, u._id)).map((m) => ({ id: String(m.orgId), name: names.get(String(m.orgId)) ?? '', role: ROLE_LABELS[m.role] })),
    })),
    meta: pageMeta(query, total),
  };
}

export async function setUserStatus(ctx: Ctx, id: string, status: 'active' | 'suspended', reason: string) {
  if (sameId(id, ctx.user._id)) throw conflict('You cannot suspend yourself.', 'OWN_ACCOUNT');
  const user = await UserModel.findOneAndUpdate({ _id: oid(id), status: { $ne: status } }, { $set: { status } }).lean();
  if (!user) throw (await UserModel.exists({ _id: oid(id) })) ? conflict('Nothing to change.') : notFound('User');
  if (status === 'suspended') await revokeSessions({ userId: user._id });
  await auditPlatform(ctx, null, { action: status === 'suspended' ? 'user.suspended' : 'user.reactivated', summary: `${status === 'suspended' ? 'Suspended' : 'Reactivated'} the account of ${user.name}${reason ? `: ${reason}` : ''}`, targetType: 'user', targetId: id });
}

// --------------------------------------------------------------- plans

export interface PlanInput {
  name: string;
  description: string;
  highlights: string[];
  priceMonthly: number;
  priceAnnual: number;
  intervals: ('month' | 'year')[];
  features: Feature[];
  limits: { teamMembers: number | null; customers: number | null; products: number | null };
  trialDays: number;
  featured: boolean;
  sortOrder: number;
}

export async function listPlans() {
  const [plans, usage] = await Promise.all([
    PlanModel.find({}).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    PlatformSubscriptionModel.aggregate<{ _id: Id; count: number }>([{ $match: { status: { $ne: 'canceled' } } }, { $group: { _id: '$planId', count: { $sum: 1 } } }]),
  ]);
  return plans.map((p) => ({ ...planView(p), subscribers: usage.find((u) => sameId(u._id, p._id))?.count ?? 0 }));
}

export async function createPlan(ctx: Ctx, input: PlanInput & { key: string }) {
  try {
    await PlanModel.create(input);
  } catch (error) {
    if (isDuplicateKey(error)) throw invalid('key', 'Another plan already uses this key.');
    throw error;
  }
  await auditPlatform(ctx, null, { action: 'plan.created', summary: `Created the plan ${input.name}`, targetType: 'plan', targetId: input.key });
}

export async function updatePlan(ctx: Ctx, id: string, input: PlanInput) {
  const plan = await PlanModel.findById(oid(id)).lean();
  if (!plan) throw notFound('Plan');
  // Stripe prices are fixed once made. Forgetting ours makes the next checkout create a new one; who subscribed before keeps the old price.
  await PlanModel.updateOne(
    { _id: plan._id },
    { $set: { ...input, stripePrices: { month: input.priceMonthly === plan.priceMonthly ? plan.stripePrices.month : null, year: input.priceAnnual === plan.priceAnnual ? plan.stripePrices.year : null } } },
  );
  await auditPlatform(ctx, null, { action: 'plan.updated', summary: `Edited the plan ${input.name}`, targetType: 'plan', targetId: id });
}

export async function setPlanStatus(ctx: Ctx, id: string, status: 'active' | 'disabled' | 'archived') {
  const plan = await PlanModel.findById(oid(id)).lean();
  if (!plan) throw notFound('Plan');
  if (status !== 'active' && (await platformSettings()).trialPlanKey === plan.key) throw conflict('New organizations start a trial of this plan. Choose another trial plan in the platform settings first.', 'TRIAL_PLAN');
  await PlanModel.updateOne({ _id: plan._id }, { $set: { status } });
  await auditPlatform(ctx, null, { action: `plan.${status}`, summary: `Set the plan ${plan.name} to ${status}`, targetType: 'plan', targetId: id });
}

// ------------------------------------------- subscriptions and payments

const subscriptionView = (s: PlatformSubscription, organization: string, plan: string) => ({
  id: String(s._id),
  orgId: String(s.orgId),
  organization,
  plan,
  interval: s.interval,
  amount: s.amount,
  mrr: s.status === 'active' || s.status === 'past_due' ? monthlyAmount(s.amount, s.interval) : 0,
  status: s.status,
  paid: Boolean(s.stripeSubscriptionId),
  currentPeriodEnd: s.currentPeriodEnd,
  trialEndsAt: s.trialEndsAt,
  cancelAtPeriodEnd: s.cancelAtPeriodEnd,
  canceledAt: s.canceledAt,
  createdAt: s.createdAt,
});

export async function listPlatformSubscriptions(query: Page & { sort: string; status?: SubscriptionStatus; planId?: string; q: string }) {
  const orgs = query.q ? await OrganizationModel.find({ name: contains(query.q) }, { _id: 1 }).lean() : null;
  const filter = { ...(query.status ? { status: query.status } : {}), ...(query.planId ? { planId: oid(query.planId) } : {}), ...(orgs ? { orgId: { $in: orgs.map((o) => o._id) } } : {}) };
  const [rows, total, plans] = await Promise.all([
    PlatformSubscriptionModel.find(filter).sort(sortOf(query.sort)).skip(skipOf(query)).limit(query.pageSize).lean(),
    PlatformSubscriptionModel.countDocuments(filter),
    PlanModel.find({}, { name: 1 }).lean(),
  ]);
  const names = await organizationNames(rows.map((r) => r.orgId));
  return { rows: rows.map((s) => subscriptionView(s, names.get(String(s.orgId)) ?? 'Deleted organization', plans.find((p) => sameId(p._id, s.planId))?.name ?? 'Removed plan')), meta: pageMeta(query, total) };
}

export async function cancelPlatformSubscription(ctx: Ctx, id: string) {
  const subscription = await PlatformSubscriptionModel.findById(oid(id)).lean();
  const org = subscription && (await OrganizationModel.findById(subscription.orgId).lean());
  if (!subscription || !org) throw notFound('Subscription');
  if (subscription.status === 'canceled') throw conflict('This subscription is already canceled.');
  // A trial without payment details only exists here. Everything else is canceled at the payment provider, whose event updates our data.
  if (subscription.stripeSubscriptionId) await (await gateway()).cancelNow({ org, subscription });
  else await PlatformSubscriptionModel.updateOne({ _id: subscription._id }, { $set: { status: 'canceled', canceledAt: new Date() } });
  await auditPlatform(ctx, org._id, { action: 'billing.canceled_by_platform', summary: `Canceled the subscription of ${org.name}`, targetType: 'subscription', targetId: id });
}

export const withOrganizations = async <T extends { orgId: string }>(rows: T[]) => {
  const names = await organizationNames(rows.map((r) => oid(r.orgId)));
  return rows.map((r) => ({ ...r, organization: names.get(r.orgId) ?? 'Deleted organization' }));
};
export const organizationIds = async (q: string) => (await OrganizationModel.find({ name: contains(q) }, { _id: 1 }).lean()).map((o) => o._id);

export async function updatePlatformSettings(ctx: Ctx, input: Omit<PlatformSettings, '_id'>) {
  if (!(await PlanModel.exists({ key: input.trialPlanKey, status: 'active' }))) throw invalid('trialPlanKey', 'Choose an active plan.');
  await PlatformSettingsModel.updateOne({ _id: 'platform' }, { $set: input }, { upsert: true });
  await auditPlatform(ctx, null, { action: 'platform.settings_changed', summary: 'Changed the platform settings' });
}
