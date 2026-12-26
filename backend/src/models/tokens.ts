import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

/**
 * One row per issued refresh token. All tokens of one sign-in share a sessionId;
 * using a token twice revokes the whole session.
 */
export interface RefreshToken {
  _id: Id;
  sessionId: string;
  userId: Id;
  /** The organization this session is looking at. Null for platform administrators. */
  orgId: Id | null;
  tokenHash: string;
  remember: boolean;
  userAgent: string;
  ip: string;
  startedAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
}

const refresh = new Schema<RefreshToken>({
  sessionId: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  orgId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null },
  tokenHash: { type: String, required: true },
  remember: { type: Boolean, default: false },
  userAgent: { type: String, default: '' },
  ip: { type: String, default: '' },
  startedAt: { type: Date, required: true },
  lastUsedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  rotatedAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null },
});
refresh.index({ tokenHash: 1 }, { unique: true });
refresh.index({ sessionId: 1, rotatedAt: 1 });
refresh.index({ userId: 1 });
refresh.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RefreshTokenModel = model<RefreshToken>('RefreshToken', refresh);

interface OneTimeToken {
  _id: Id;
  userId: Id;
  tokenHash: string;
  expiresAt: Date;
}
const oneTime = () => {
  const schema = new Schema<OneTimeToken>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  });
  schema.index({ tokenHash: 1 }, { unique: true });
  schema.index({ userId: 1 });
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return schema;
};
export const PasswordResetTokenModel = model<OneTimeToken>('PasswordResetToken', oneTime());
export const EmailVerificationTokenModel = model<OneTimeToken>('EmailVerificationToken', oneTime());
