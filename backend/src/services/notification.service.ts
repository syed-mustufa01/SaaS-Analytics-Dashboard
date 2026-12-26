import { AnnouncementModel, MembershipModel, NotificationModel, type NotificationType } from '../models/index.js';
import type { RequestMeta, UserContext } from '../utils/endpoint.js';
import { notFound } from '../utils/errors.js';
import { oid, type Id } from '../utils/ids.js';
import { pageMeta, skipOf, type Page } from '../utils/list.js';
import { auditPlatform } from './audit.service.js';
import { notifyUsers } from './notify.service.js';

/** Messages of the organization on screen, plus those that belong to the person and not to any organization. */
const inbox = (ctx: UserContext) => ({ userId: ctx.user._id, orgId: ctx.orgId ? { $in: [ctx.orgId, null] } : null });

export const unreadCount = (ctx: UserContext) => NotificationModel.countDocuments({ ...inbox(ctx), readAt: null });

export async function listNotifications(ctx: UserContext, query: Page & { filter: 'all' | 'unread'; type?: NotificationType }) {
  const filter = { ...inbox(ctx), ...(query.filter === 'unread' ? { readAt: null } : {}), ...(query.type ? { type: query.type } : {}) };
  const [rows, total] = await Promise.all([NotificationModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skipOf(query)).limit(query.pageSize).lean(), NotificationModel.countDocuments(filter)]);
  return { rows: rows.map((n) => ({ id: String(n._id), type: n.type, title: n.title, body: n.body, link: n.link, read: Boolean(n.readAt), createdAt: n.createdAt })), meta: pageMeta(query, total) };
}

export async function markRead(ctx: UserContext, id: string, read: boolean) {
  const row = await NotificationModel.findOneAndUpdate({ _id: oid(id), userId: ctx.user._id }, { $set: { readAt: read ? new Date() : null } }).lean();
  if (!row) throw notFound('Notification');
}
export const markAllRead = (ctx: UserContext) => NotificationModel.updateMany({ ...inbox(ctx), readAt: null }, { $set: { readAt: new Date() } });

export async function announce(ctx: UserContext & { meta: RequestMeta }, input: { title: string; body: string; audience: 'admins' | 'everyone' }) {
  const members = await MembershipModel.find({ status: 'active', ...(input.audience === 'admins' ? { role: 'org_admin' } : {}) }, { userId: 1 }).lean();
  const ids = [...new Map(members.map((m) => [String(m.userId), m.userId])).values()] as Id[];
  const recipients = await notifyUsers(ids, null, { type: 'admin', title: input.title, body: input.body });
  await AnnouncementModel.create({ ...input, recipients, sentByName: ctx.user.name });
  await auditPlatform(ctx, null, { action: 'platform.announced', summary: `Sent "${input.title}" to ${recipients} people` });
  return { recipients };
}

export async function listAnnouncements(page: Page) {
  const [rows, total] = await Promise.all([AnnouncementModel.find({}).sort({ createdAt: -1 }).skip(skipOf(page)).limit(page.pageSize).lean(), AnnouncementModel.countDocuments({})]);
  return { rows: rows.map((a) => ({ id: String(a._id), title: a.title, body: a.body, audience: a.audience, recipients: a.recipients, sentBy: a.sentByName, createdAt: a.createdAt })), meta: pageMeta(page, total) };
}
