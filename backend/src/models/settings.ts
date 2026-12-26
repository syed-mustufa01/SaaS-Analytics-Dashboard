import { model, Schema } from 'mongoose';
import { CURRENCIES, type Currency } from '../utils/money.js';
import type { Id } from '../utils/ids.js';
import type { NotificationType } from './notification.js';

export const DATE_FORMATS = ['MMM D, YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

export interface UserSettings {
  _id: Id;
  userId: Id;
  theme: 'light' | 'dark' | 'system';
  dateFormat: DateFormat;
  /** Types somebody switched off. New types are on until then. */
  mutedNotifications: NotificationType[];
}
const user = new Schema<UserSettings>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    dateFormat: { type: String, enum: [...DATE_FORMATS], default: 'MMM D, YYYY' },
    mutedNotifications: { type: [String], default: [] },
  },
  { timestamps: true, collection: 'usersettings' },
);
user.index({ userId: 1 }, { unique: true });
export const UserSettingsModel = model<UserSettings>('UserSettings', user);

export interface OrganizationSettings {
  _id: Id;
  orgId: Id;
  /** All amounts of the organization are in this currency. Nothing is converted. */
  currency: Currency;
  timezone: string;
}
const organization = new Schema<OrganizationSettings>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    currency: { type: String, enum: [...CURRENCIES], default: 'USD' },
    timezone: { type: String, default: 'UTC' },
  },
  { timestamps: true, collection: 'organizationsettings' },
);
organization.index({ orgId: 1 }, { unique: true });
export const OrganizationSettingsModel = model<OrganizationSettings>('OrganizationSettings', organization);

export interface PlatformSettings {
  _id: string;
  registrationOpen: boolean;
  trialPlanKey: string;
  trialDays: number;
  supportEmail: string;
  banner: string;
}
/** A single row with the id "platform". */
const platform = new Schema<PlatformSettings>(
  {
    _id: { type: String, default: 'platform' },
    registrationOpen: { type: Boolean, default: true },
    trialPlanKey: { type: String, default: 'professional' },
    trialDays: { type: Number, default: 14, min: 1, max: 90 },
    supportEmail: { type: String, default: 'support@tessaly.example' },
    banner: { type: String, default: '', maxlength: 200 },
  },
  { timestamps: true, collection: 'platformsettings' },
);
export const PlatformSettingsModel = model<PlatformSettings>('PlatformSettings', platform);

/** Atomic counters for readable numbers such as SO-1042. */
export interface Counter {
  _id: string;
  value: number;
}
export const CounterModel = model<Counter>('Counter', new Schema<Counter>({ _id: { type: String, required: true }, value: { type: Number, default: 0 } }));
