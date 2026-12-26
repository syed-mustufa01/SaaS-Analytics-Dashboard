import { z } from 'zod';
import * as auth from '../services/auth.service.js';
import { listSessions, revokeSessions, rotateSession } from '../services/session.service.js';
import { RefreshTokenModel } from '../models/index.js';
import { created, endpoint, Reply } from '../utils/endpoint.js';
import { notFound } from '../utils/errors.js';
import { oid } from '../utils/ids.js';
import { isTimeZone } from '../utils/dates.js';
import { country, email, id, idParams, password, text } from '../validators/common.js';

const tag = 'Authentication';
const token = z.string().min(20).max(200);
const secret = z.string().min(1, 'Enter your password.').max(200);
const signedIn = (tokens: Awaited<ReturnType<typeof auth.login>>) => new Reply(null, { signIn: tokens });

export const authEndpoints = [
  endpoint({
    method: 'post',
    path: '/auth/register',
    tag,
    summary: 'Create an account and an organization with a free trial',
    access: 'public',
    limiter: 'register',
    body: z.object({ name: text(80, 1), email, password, organization: text(100, 1), country, timezone: z.string().refine(isTimeZone, 'Choose a time zone.').default('UTC') }),
    handler: async ({ body }) => created(await auth.register(body)),
  }),
  endpoint({ method: 'post', path: '/auth/verify-email', tag, summary: 'Confirm an email address', access: 'public', limiter: 'email', body: z.object({ token }), handler: ({ body }) => auth.verifyEmail(body.token) }),
  endpoint({ method: 'post', path: '/auth/resend-verification', tag, summary: 'Send the confirmation again', access: 'public', limiter: 'email', body: z.object({ email }), handler: ({ body }) => auth.resendVerification(body.email) }),
  endpoint({
    method: 'post',
    path: '/auth/login',
    tag,
    summary: 'Sign in. Sets the access and refresh cookies',
    access: 'public',
    limiter: 'login',
    body: z.object({ email, password: secret, remember: z.boolean().default(false) }),
    handler: async ({ body, meta }) => signedIn(await auth.login(body, meta)),
  }),
  endpoint({ method: 'post', path: '/auth/refresh', tag, summary: 'Exchange the refresh cookie for new tokens', access: 'public', handler: async ({ meta }) => signedIn(await rotateSession(meta.refreshToken, meta)) }),
  endpoint({
    method: 'post',
    path: '/auth/logout',
    tag,
    summary: 'Sign out and end the session',
    access: 'public',
    handler: async ({ meta }) => {
      await auth.logout(meta.refreshToken);
      return new Reply(null, { signOut: true });
    },
  }),
  endpoint({ method: 'post', path: '/auth/forgot-password', tag, summary: 'Ask for a password reset link', access: 'public', limiter: 'email', body: z.object({ email }), handler: ({ body }) => auth.forgotPassword(body.email) }),
  endpoint({ method: 'post', path: '/auth/reset-password', tag, summary: 'Choose a new password with a reset link', access: 'public', limiter: 'email', body: z.object({ token, password }), handler: ({ body }) => auth.resetPassword(body.token, body.password) }),
  endpoint({ method: 'post', path: '/auth/invitations/describe', tag, summary: 'Show what an invitation link is for', access: 'public', limiter: 'email', body: z.object({ token }), handler: ({ body }) => auth.describeInvitation(body.token) }),
  endpoint({
    method: 'post',
    path: '/auth/invitations/accept',
    tag,
    summary: 'Accept an invitation, with a new or an existing account',
    access: 'public',
    limiter: 'password',
    // A new account gets the full password rules in the service; an existing one only has to match.
    body: z.object({ token, name: text(80).default(''), password: secret }),
    handler: async ({ body, meta }) => signedIn(await auth.acceptInvitation(body, meta)),
  }),
  endpoint({ method: 'get', path: '/auth/me', tag, summary: 'The signed-in person, organization, permissions and plan', access: 'user', handler: (ctx) => auth.describeSession(ctx) }),
  endpoint({ method: 'post', path: '/auth/switch-organization', tag, summary: 'Work in another of your organizations', access: 'user', body: z.object({ organizationId: id }), handler: (ctx) => auth.switchOrganization(ctx, ctx.body.organizationId) }),
  endpoint({ method: 'get', path: '/auth/sessions', tag, summary: 'Devices that are signed in', access: 'user', handler: (ctx) => listSessions(ctx.user._id, ctx.sessionId) }),
  endpoint({
    method: 'delete',
    path: '/auth/sessions/:id',
    tag,
    summary: 'Sign out one device',
    access: 'user',
    params: idParams,
    handler: async (ctx) => {
      const row = await RefreshTokenModel.findOne({ _id: oid(ctx.params.id), userId: ctx.user._id }).lean();
      if (!row) throw notFound('Session');
      await revokeSessions({ sessionId: row.sessionId });
    },
  }),
  endpoint({ method: 'post', path: '/auth/sessions/revoke-others', tag, summary: 'Sign out everywhere else', access: 'user', handler: async (ctx) => void (await revokeSessions({ userId: ctx.user._id, sessionId: { $ne: ctx.sessionId } })) }),
];
