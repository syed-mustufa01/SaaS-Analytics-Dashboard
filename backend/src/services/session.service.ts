import { MembershipModel, OrganizationModel, RefreshTokenModel, type User } from '../models/index.js';
import { hashToken, randomToken } from '../utils/crypto.js';
import type { RequestMeta, Tokens } from '../utils/endpoint.js';
import { unauthorized } from '../utils/errors.js';
import { sameId, type Id } from '../utils/ids.js';
import { signAccessToken } from '../utils/jwt.js';

const DAY = 86_400_000;
const lifetime = (remember: boolean) => (remember ? 30 : 1) * DAY;
/** Two tabs can refresh at the same moment with the same token. Within this time that is not treated as theft. */
const REUSE_GRACE_MS = 10_000;

const reply = (userId: Id, sessionId: string, token?: { value: string; remember: boolean; expiresAt: Date }): Tokens => ({
  accessToken: signAccessToken(String(userId), sessionId),
  ...(token ? { refreshToken: token.value, ...(token.remember ? { refreshExpires: token.expiresAt } : {}) } : {}),
});

/** The first organization this person can really use. */
export async function defaultOrganization(userId: Id): Promise<Id | null> {
  const memberships = await MembershipModel.find({ userId, status: 'active' }).sort({ createdAt: 1 }).lean();
  const active = await OrganizationModel.find({ _id: { $in: memberships.map((m) => m.orgId) }, status: 'active' }, { _id: 1 }).lean();
  return (memberships.find((m) => active.some((o) => sameId(o._id, m.orgId))) ?? memberships[0])?.orgId ?? null;
}

export async function startSession(user: Pick<User, '_id'>, orgId: Id | null, remember: boolean, meta: RequestMeta): Promise<Tokens> {
  const now = new Date();
  const value = randomToken();
  const sessionId = randomToken();
  const expiresAt = new Date(now.getTime() + lifetime(remember));
  await RefreshTokenModel.create({ sessionId, userId: user._id, orgId, tokenHash: hashToken(value), remember, userAgent: meta.userAgent, ip: meta.ip, startedAt: now, lastUsedAt: now, expiresAt });
  return reply(user._id, sessionId, { value, remember, expiresAt });
}

const ended = () => unauthorized('Your session has ended. Please sign in again.', 'SESSION_ENDED');

/** Every refresh token works once. Seeing one again means it was copied, so the whole session ends. */
export async function rotateSession(value: string | null, meta: RequestMeta): Promise<Tokens> {
  if (!value) throw ended();
  const now = new Date();
  const current = await RefreshTokenModel.findOne({ tokenHash: hashToken(value) }).lean();
  if (!current || current.revokedAt || current.expiresAt <= now) throw ended();
  const claimed = current.rotatedAt ? null : await RefreshTokenModel.findOneAndUpdate({ _id: current._id, rotatedAt: null, revokedAt: null }, { $set: { rotatedAt: now } }).lean();
  if (!claimed) {
    const rotatedAt = current.rotatedAt ?? now;
    if (now.getTime() - rotatedAt.getTime() < REUSE_GRACE_MS) return reply(current.userId, current.sessionId);
    await revokeSessions({ sessionId: current.sessionId });
    throw ended();
  }
  const next = randomToken();
  const expiresAt = new Date(now.getTime() + lifetime(current.remember));
  await RefreshTokenModel.create({
    sessionId: current.sessionId,
    userId: current.userId,
    orgId: current.orgId,
    tokenHash: hashToken(next),
    remember: current.remember,
    userAgent: meta.userAgent,
    ip: meta.ip,
    startedAt: current.startedAt,
    lastUsedAt: now,
    expiresAt,
  });
  return reply(current.userId, current.sessionId, { value: next, remember: current.remember, expiresAt });
}

export const revokeSessions = (filter: { sessionId?: string | { $ne: string }; userId?: Id; orgId?: Id }) =>
  RefreshTokenModel.updateMany({ ...filter, revokedAt: null }, { $set: { revokedAt: new Date() } });

export const switchSession = (sessionId: string, orgId: Id) => RefreshTokenModel.updateOne({ sessionId, rotatedAt: null, revokedAt: null }, { $set: { orgId } });

export async function listSessions(userId: Id, currentId: string) {
  const rows = await RefreshTokenModel.find({ userId, rotatedAt: null, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ lastUsedAt: -1 }).lean();
  return rows.map((r) => ({ id: String(r._id), current: r.sessionId === currentId, userAgent: r.userAgent, ip: r.ip, startedAt: r.startedAt, lastUsedAt: r.lastUsedAt }));
}
