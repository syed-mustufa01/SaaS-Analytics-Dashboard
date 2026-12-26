import { CustomerSubscriptionModel, InvitationModel, PlanModel, PlatformSubscriptionModel } from '../models/index.js';
import { logger } from '../utils/logger.js';
import { auditSystem } from './audit.service.js';
import { billingProvider } from './billing/gateway.js';
import { notifyOrg } from './notify.service.js';

const DAY = 86_400_000;
const dateText = (at: Date) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(at);

/** Closes trials without a paid subscription once they are over. */
export async function endTrials(now = new Date()) {
  const due = await PlatformSubscriptionModel.find({ status: 'trialing', stripeSubscriptionId: null, trialEndsAt: { $lte: now } }).lean();
  for (const s of due) {
    const closed = await PlatformSubscriptionModel.updateOne({ _id: s._id, status: 'trialing', stripeSubscriptionId: null }, { $set: { status: 'canceled', canceledAt: now } });
    if (!closed.modifiedCount) continue;
    await notifyOrg(s.orgId, 'billing:manage', { type: 'admin', title: 'Your trial has ended', body: 'Choose a plan to keep using all features.', link: '/app/billing', dedupeKey: `trial-ended:${String(s._id)}` });
    await auditSystem(s.orgId, 'Billing', { action: 'billing.trial_ended', summary: 'The trial ended' });
  }
  return due.length;
}

/** Tells administrators a week ahead what will renew. The key keeps hourly runs from repeating it. */
export async function announceRenewals(now = new Date()) {
  const soon = { $gt: now, $lte: new Date(now.getTime() + 7 * DAY) };
  const own = await PlatformSubscriptionModel.find({ status: { $in: ['active', 'trialing'] }, cancelAtPeriodEnd: false, currentPeriodEnd: soon }).lean();
  for (const s of own) {
    const plan = await PlanModel.findById(s.planId).lean();
    const trial = s.status === 'trialing';
    await notifyOrg(s.orgId, 'billing:manage', {
      type: 'renewal_upcoming',
      title: trial ? 'Your trial ends soon' : 'Your plan renews soon',
      body: `${plan?.name ?? 'Your plan'} ${trial ? 'trial ends' : 'renews'} on ${dateText(s.currentPeriodEnd)}.`,
      link: '/app/billing',
      dedupeKey: `renewal:${String(s._id)}:${s.currentPeriodEnd.toISOString()}`,
    });
  }
  const customers = await CustomerSubscriptionModel.aggregate<{ _id: typeof own[number]['orgId']; count: number }>([
    { $match: { status: 'active', interval: 'year', currentPeriodEnd: soon } },
    { $group: { _id: '$orgId', count: { $sum: 1 } } },
  ]);
  const week = Math.floor(now.getTime() / (7 * DAY));
  for (const row of customers) {
    await notifyOrg(row._id, 'subscriptions:read', {
      type: 'renewal_upcoming',
      title: `${row.count} annual renewal${row.count === 1 ? '' : 's'} this week`,
      body: 'Annual customer subscriptions are about to renew.',
      link: '/app/subscriptions?sort=currentPeriodEnd',
      dedupeKey: `customer-renewals:${String(row._id)}:${week}`,
    });
  }
}

export async function runJobs() {
  const jobs: [string, () => Promise<unknown>][] = [
    ['end trials', endTrials],
    ['announce renewals', announceRenewals],
    ['clear old invitations', () => InvitationModel.updateMany({ status: 'pending', expiresAt: { $lte: new Date(Date.now() - 30 * DAY) } }, { $set: { status: 'revoked' } })],
  ];
  if (billingProvider === 'sandbox') jobs.push(['end sandbox subscriptions', async () => (await import('./billing/sandbox.gateway.js')).endDueSubscriptions()]);
  // One failing job must not stop the others.
  for (const [name, job] of jobs) await job().catch((error: unknown) => logger.error({ err: error }, `The job "${name}" failed`));
}

/** Every job is safe to run twice, so several servers can do this without a lock. */
export function startJobs(everyMs = 3_600_000) {
  void runJobs();
  const timer = setInterval(() => void runJobs(), everyMs);
  timer.unref();
  return () => clearInterval(timer);
}

