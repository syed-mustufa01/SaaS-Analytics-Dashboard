import type { Permission } from '../config/permissions.js';
import { MembershipModel, NotificationModel, UserModel, UserSettingsModel, type NotificationType } from '../models/index.js';
import type { Id } from '../utils/ids.js';
import { logger } from '../utils/logger.js';
import { entitlementsFor, permissionsOf } from './context.service.js';

export interface Message {
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  /** Set for events that may be seen more than once, such as a scheduled check. */
  dedupeKey?: string;
}

async function deliver(userIds: Id[], orgId: Id | null, message: Message) {
  if (!userIds.length) return 0;
  const muted = await UserSettingsModel.find({ userId: { $in: userIds }, mutedNotifications: message.type }, { userId: 1 }).lean();
  const skip = new Set(muted.map((s) => String(s.userId)));
  const rows = userIds
    .filter((id) => !skip.has(String(id)))
    .map((userId) => ({ userId, orgId, type: message.type, title: message.title, body: message.body ?? '', link: message.link ?? '', readAt: null, dedupeKey: message.dedupeKey ?? null, createdAt: new Date() }));
  let sent = 0;
  for (const row of rows) {
    const result = row.dedupeKey
      ? await NotificationModel.updateOne({ userId: row.userId, dedupeKey: row.dedupeKey }, { $setOnInsert: row }, { upsert: true })
      : await NotificationModel.create(row).then(() => ({ upsertedCount: 1 }));
    sent += result.upsertedCount ? 1 : 0;
  }
  return sent;
}

/**
 * Tells the members of an organization whose role lets them see the subject.
 * A notification must never undo the action it reports, so failures are only logged.
 */
export async function notifyOrg(orgId: Id, permission: Permission, message: Message): Promise<void> {
  try {
    const [members, entitlements] = await Promise.all([MembershipModel.find({ orgId, status: 'active' }).lean(), entitlementsFor(orgId)]);
    const allowed = new Set<string>();
    for (const role of new Set(members.map((m) => m.role))) if ((await permissionsOf(orgId, role, entitlements)).includes(permission)) allowed.add(role);
    await deliver(members.filter((m) => allowed.has(m.role)).map((m) => m.userId), orgId, message);
  } catch (error) {
    logger.error({ err: error, type: message.type }, 'A notification could not be delivered');
  }
}

export async function notifyPlatform(message: Message): Promise<void> {
  try {
    const admins = await UserModel.find({ platformRole: 'super_admin', status: 'active' }, { _id: 1 }).lean();
    await deliver(admins.map((a) => a._id), null, message);
  } catch (error) {
    logger.error({ err: error, type: message.type }, 'A notification could not be delivered');
  }
}

export const notifyUsers = (userIds: Id[], orgId: Id | null, message: Message) => deliver(userIds, orgId, message);
