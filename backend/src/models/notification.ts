import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

export const NOTIFICATION_TYPES = {
  customer_new: 'New customers',
  payment_succeeded: 'Successful payments',
  payment_failed: 'Failed payments',
  subscription_new: 'New subscriptions',
  subscription_canceled: 'Subscription cancellations',
  renewal_upcoming: 'Upcoming renewals',
  team: 'Team invitations and changes',
  milestone: 'Business milestones',
  admin: 'Administrative alerts',
} as const;
export type NotificationType = keyof typeof NOTIFICATION_TYPES;
export const ALL_NOTIFICATION_TYPES = Object.keys(NOTIFICATION_TYPES) as NotificationType[];

export interface Notification {
  _id: Id;
  userId: Id;
  /** Null for messages to platform administrators. */
  orgId: Id | null;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  readAt: Date | null;
  /** The same event never notifies the same person twice. */
  dedupeKey: string | null;
  createdAt: Date;
}
const schema = new Schema<Notification>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  orgId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null },
  type: { type: String, enum: ALL_NOTIFICATION_TYPES, required: true },
  title: { type: String, required: true, maxlength: 160 },
  body: { type: String, default: '', maxlength: 600 },
  link: { type: String, default: '' },
  readAt: { type: Date, default: null },
  dedupeKey: { type: String, default: null },
  createdAt: { type: Date, required: true },
});
schema.index({ userId: 1, orgId: 1, createdAt: -1 });
schema.index({ userId: 1, orgId: 1, readAt: 1 });
schema.index({ userId: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });
export const NotificationModel = model<Notification>('Notification', schema);

/** A message from the platform to organizations. Kept so administrators can see what was sent. */
export interface Announcement {
  _id: Id;
  title: string;
  body: string;
  audience: 'admins' | 'everyone';
  recipients: number;
  sentByName: string;
  createdAt: Date;
}
const announcement = new Schema<Announcement>(
  {
    title: { type: String, required: true, maxlength: 160 },
    body: { type: String, required: true, maxlength: 600 },
    audience: { type: String, enum: ['admins', 'everyone'], required: true },
    recipients: { type: Number, default: 0 },
    sentByName: { type: String, required: true },
  },
  { timestamps: true },
);
announcement.index({ createdAt: -1 });
export const AnnouncementModel = model<Announcement>('Announcement', announcement);
