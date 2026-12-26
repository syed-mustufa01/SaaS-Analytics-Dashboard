import { describe, expect, it } from 'vitest';
import { signAccessToken } from '../src/utils/jwt.js';
import { app, Client, makeOrg, makeUser, models, PASSWORD, unique, useDatabase } from './helpers.js';
import request from 'supertest';

useDatabase();
const registration = () => ({ name: 'Ada Test', email: `${unique('new')}@test.example`, password: PASSWORD, organization: 'Ada Ltd', country: 'GB', timezone: 'Europe/London' });
const tokenOf = (link: string) => new URL(link).searchParams.get('token')!;
const cookie = (res: { headers: Record<string, unknown> }, name: string) => (res.headers['set-cookie'] as string[] | undefined)?.find((c) => c.startsWith(`${name}=`));

describe('registration and email verification', () => {
  it('creates an organization with a trial, and only lets a verified address in', async () => {
    const client = new Client();
    const input = registration();
    const res = await client.post('/auth/register', input);
    expect(res.status).toBe(201);
    expect((await client.post('/auth/login', input)).body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const token = tokenOf(res.body.data.devLink);
    expect((await client.post('/auth/verify-email', { token })).status).toBe(200);
    expect((await client.post('/auth/verify-email', { token })).body.error.code).toBe('INVALID_TOKEN');

    await client.signIn(input.email);
    const me = (await client.get('/auth/me')).body.data;
    expect(me.organization).toMatchObject({ name: 'Ada Ltd', role: 'org_admin', timezone: 'Europe/London', subscription: { status: 'trialing', planName: 'Professional', running: true } });
    expect(JSON.stringify(me)).not.toContain('passwordHash');
  });

  it('refuses a known address and weak passwords', async () => {
    const input = registration();
    await new Client().post('/auth/register', input);
    expect((await new Client().post('/auth/register', input)).status).toBe(409);
    for (const password of ['short1', 'only-letters-here', 'ü1'.repeat(30)]) expect((await new Client().post('/auth/register', { ...registration(), password })).status).toBe(422);
  });

  it('stores passwords and tokens only as hashes', async () => {
    const input = registration();
    const res = await new Client().post('/auth/register', input);
    const user = await models.UserModel.findOne({ email: input.email }).lean();
    expect(user!.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(await models.EmailVerificationTokenModel.exists({ tokenHash: tokenOf(res.body.data.devLink) })).toBeNull();
  });
});

describe('sign-in and sessions', () => {
  it('sets HttpOnly cookies and never returns the tokens', async () => {
    const user = await makeUser();
    const res = await new Client().post('/auth/login', { email: user.email, password: PASSWORD, remember: true });
    expect(res.body).toEqual({ success: true, data: null });
    for (const name of ['tessaly_access', 'tessaly_refresh']) expect(cookie(res, name)).toMatch(/HttpOnly/);
    expect(cookie(res, 'tessaly_refresh')).toMatch(/Path=\/api\/v1\/auth;.*Expires/);
    const short = await new Client().post('/auth/login', { email: user.email, password: PASSWORD });
    expect(cookie(short, 'tessaly_refresh')).not.toMatch(/Expires/);
  });

  it('gives the same answer for a wrong password and an unknown address', async () => {
    const user = await makeUser();
    const wrong = await new Client().post('/auth/login', { email: user.email, password: 'wrong-password-1' });
    const unknown = await new Client().post('/auth/login', { email: 'nobody@test.example', password: 'wrong-password-1' });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('refuses requests without, with an expired and with a forged access token', async () => {
    const { client } = await makeOrg();
    const row = (await models.RefreshTokenModel.findOne({}).sort({ _id: -1 }).lean())!;
    expect((await new Client().get('/auth/me')).status).toBe(401);
    const send = (token: string) => request(app).get('/api/v1/auth/me').set('Cookie', `tessaly_access=${token}`);
    expect((await send(signAccessToken(String(row.userId), row.sessionId))).status).toBe(200);
    expect((await send(signAccessToken(String(row.userId), row.sessionId, -10))).status).toBe(401);
    expect((await send(`${signAccessToken(String(row.userId), row.sessionId).slice(0, -4)}AAAA`)).status).toBe(401);
    expect((await send('eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.')).status).toBe(401);
    expect((await client.get('/auth/me')).status).toBe(200);
  });

  it('rotates refresh tokens and ends the session when an old one is used again', async () => {
    const user = await makeUser();
    const login = await new Client().post('/auth/login', { email: user.email, password: PASSWORD });
    const first = cookie(login, 'tessaly_refresh')!.split(';')[0]!;
    const refresh = (value: string) => request(app).post('/api/v1/auth/refresh').set('X-Requested-With', 'tessaly').set('Cookie', value);
    const second = await refresh(first);
    expect(second.status).toBe(200);
    const next = cookie(second, 'tessaly_refresh')!.split(';')[0]!;
    expect(next).not.toBe(first);

    // Two tabs refreshing at once is fine ...
    expect((await refresh(first)).status).toBe(200);
    // ... but the same token later means that somebody copied it.
    await models.RefreshTokenModel.updateMany({ userId: user._id, rotatedAt: { $ne: null } }, { $set: { rotatedAt: new Date(Date.now() - 60_000) } });
    expect((await refresh(first)).status).toBe(401);
    expect((await refresh(next)).status).toBe(401);
  });

  it('ends the session on logout, on the server too', async () => {
    const user = await makeUser();
    const login = await new Client().post('/auth/login', { email: user.email, password: PASSWORD });
    const cookies = (login.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');
    const me = () => request(app).get('/api/v1/auth/me').set('Cookie', cookies);
    expect((await me()).status).toBe(200);
    await request(app).post('/api/v1/auth/logout').set('X-Requested-With', 'tessaly').set('Cookie', cookies);
    expect((await me()).body.error.code).toBe('SESSION_ENDED');
  });

  it('lists devices and signs out the others', async () => {
    const user = await makeUser();
    const [here, there] = [await new Client().signIn(user.email), await new Client().signIn(user.email)];
    expect((await here.get('/auth/sessions')).body.data).toHaveLength(2);
    await here.post('/auth/sessions/revoke-others');
    expect((await there.get('/auth/me')).status).toBe(401);
    expect((await here.get('/auth/me')).status).toBe(200);
  });
});

describe('passwords', () => {
  it('resets once, signs out everywhere and hides whether an address exists', async () => {
    const user = await makeUser();
    const old = await new Client().signIn(user.email);
    const asked = await new Client().post('/auth/forgot-password', { email: user.email });
    expect((await new Client().post('/auth/forgot-password', { email: 'nobody@test.example' })).status).toBe(asked.status);
    const token = tokenOf(asked.body.data.devLink);
    expect((await new Client().post('/auth/reset-password', { token, password: 'another-pass-9' })).status).toBe(200);
    expect((await new Client().post('/auth/reset-password', { token, password: 'another-pass-9' })).status).toBe(400);
    expect((await old.get('/auth/me')).status).toBe(401);
    await new Client().signIn(user.email, 'another-pass-9');
  });

  it('refuses an expired reset link', async () => {
    const user = await makeUser();
    const token = tokenOf((await new Client().post('/auth/forgot-password', { email: user.email })).body.data.devLink);
    await models.PasswordResetTokenModel.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await new Client().post('/auth/reset-password', { token, password: 'another-pass-9' })).body.error.code).toBe('INVALID_TOKEN');
  });

  it('needs the current password for a change', async () => {
    const user = await makeUser();
    const client = await new Client().signIn(user.email);
    expect((await client.post('/account/password', { currentPassword: 'wrong-one-1', newPassword: 'brand-new-pass-1' })).status).toBe(422);
    expect((await client.post('/account/password', { currentPassword: PASSWORD, newPassword: 'brand-new-pass-1' })).status).toBe(200);
  });
});

describe('request protection', () => {
  it('refuses changes without the security header or from another site', async () => {
    const plain = await request(app).post('/api/v1/auth/logout');
    expect(plain.body.error.code).toBe('CSRF');
    const foreign = await request(app).post('/api/v1/auth/logout').set('X-Requested-With', 'tessaly').set('Origin', 'https://evil.example');
    expect(foreign.body.error.code).toBe('CSRF');
    expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('never lets query operators through', async () => {
    const user = await makeUser();
    expect((await new Client().post('/auth/login', { email: { $gt: '' }, password: { $gt: '' } })).status).toBe(422);
    expect((await new Client().post('/auth/login', { email: user.email, password: { $ne: 'x' } })).status).toBe(422);
    const { client } = await makeOrg();
    expect((await client.get('/customers?status[$ne]=active')).status).toBe(200);
    expect((await client.get('/customers', { q: '.*' })).body.data).toEqual([]);
  });

  it('answers errors in one shape and without internals', async () => {
    const missing = await request(app).get('/api/v1/nothing');
    expect(missing.body).toEqual({ success: false, error: { code: 'NOT_FOUND', message: 'Endpoint not found.' } });
    const broken = await request(app).post('/api/v1/auth/login').set('X-Requested-With', 'tessaly').set('Content-Type', 'application/json').send('{"a":');
    expect(broken.body.error.code).toBe('INVALID_JSON');
    expect(missing.headers['x-powered-by']).toBeUndefined();
    expect(missing.headers['content-security-policy']).toContain("default-src 'self'");
  });
});

describe('account deletion', () => {
  it('removes an organization nobody else is in, but never strands a team', async () => {
    const { orgId, client } = await makeOrg(null);
    expect((await client.post('/account/delete', { password: 'wrong-one-1' })).status).toBe(422);
    const { makeMember } = await import('./helpers.js');
    const analyst = await makeMember(orgId, 'analyst');
    expect((await client.post('/account/delete', { password: PASSWORD })).body.error.code).toBe('LAST_ADMIN');
    expect((await analyst.client.post('/account/delete', { password: PASSWORD })).status).toBe(200);
    expect((await client.post('/account/delete', { password: PASSWORD })).status).toBe(200);
    expect(await models.OrganizationModel.exists({ _id: orgId })).toBeNull();
  });
});
