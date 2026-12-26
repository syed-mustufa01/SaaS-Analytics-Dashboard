import { z } from 'zod';
import { ALL_NOTIFICATION_TYPES, DATE_FORMATS, NOTIFICATION_TYPES } from '../models/index.js';
import * as auth from '../services/auth.service.js';
import * as notifications from '../services/notification.service.js';
import * as settings from '../services/settings.service.js';
import { download, endpoint, page, Reply } from '../utils/endpoint.js';
import { idParams, paging, password, picture, text } from '../validators/common.js';

const users = 'Users';
const inbox = 'Notifications';
const secret = z.string().min(1, 'Enter your password.').max(200);

export const accountEndpoints = [
  endpoint({ method: 'patch', path: '/account/profile', tag: users, summary: 'Change your name, job title or picture', access: 'user', body: z.object({ name: text(80, 1).optional(), jobTitle: text(80).optional(), avatar: picture.optional() }), handler: (ctx) => settings.updateProfile(ctx, ctx.body) }),
  endpoint({
    method: 'patch',
    path: '/account/preferences',
    tag: users,
    summary: 'Change theme, date format and notification choices',
    access: 'user',
    body: z.object({ theme: z.enum(['light', 'dark', 'system']).optional(), dateFormat: z.enum(DATE_FORMATS).optional(), mutedNotifications: z.array(z.enum(ALL_NOTIFICATION_TYPES)).max(20).optional() }),
    handler: (ctx) => settings.updatePreferences(ctx, ctx.body),
  }),
  endpoint({ method: 'post', path: '/account/password', tag: users, summary: 'Change your password. Signs out other devices', access: 'user', limiter: 'password', body: z.object({ currentPassword: secret, newPassword: password }), handler: (ctx) => auth.changePassword(ctx, ctx.body.currentPassword, ctx.body.newPassword) }),
  endpoint({ method: 'get', path: '/account/export', tag: users, summary: 'Download your personal data', access: 'user', limiter: 'export', produces: 'application/json', handler: async (ctx) => download('tessaly-my-data.json', 'application/json', JSON.stringify(await auth.exportAccount(ctx), null, 2)) }),
  endpoint({
    method: 'post',
    path: '/account/delete',
    tag: users,
    summary: 'Delete your account, and organizations only you belong to',
    access: 'user',
    limiter: 'password',
    body: z.object({ password: secret }),
    handler: async (ctx) => {
      await auth.deleteAccount(ctx, ctx.body.password);
      return new Reply(null, { signOut: true });
    },
  }),
  endpoint({
    method: 'get',
    path: '/notifications',
    tag: inbox,
    summary: 'Your notifications, newest first',
    access: 'user',
    query: z.object({ ...paging(20), filter: z.enum(['all', 'unread']).default('all'), type: z.enum(ALL_NOTIFICATION_TYPES).optional() }),
    handler: async (ctx) => {
      const { rows, meta } = await notifications.listNotifications(ctx, ctx.query);
      return page(rows, meta);
    },
  }),
  endpoint({ method: 'get', path: '/notifications/summary', tag: inbox, summary: 'Unread count and the kinds of notifications', access: 'user', handler: async (ctx) => ({ unread: await notifications.unreadCount(ctx), types: Object.entries(NOTIFICATION_TYPES).map(([key, label]) => ({ key, label })) }) }),
  endpoint({ method: 'post', path: '/notifications/read-all', tag: inbox, summary: 'Mark everything as read', access: 'user', handler: async (ctx) => void (await notifications.markAllRead(ctx)) }),
  endpoint({ method: 'patch', path: '/notifications/:id', tag: inbox, summary: 'Mark one as read or unread', access: 'user', params: idParams, body: z.object({ read: z.boolean() }), handler: (ctx) => notifications.markRead(ctx, ctx.params.id, ctx.body.read) }),
];
