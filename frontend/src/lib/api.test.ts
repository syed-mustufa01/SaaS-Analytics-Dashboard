import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, setSessionEndHandler, setTransport, toQuery } from './api';

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const ok = (data: unknown) => answer(200, { success: true, data });
const fail = (status: number, code: string, details?: unknown) => answer(status, { success: false, error: { code, message: 'No.', details } });
afterEach(() => setSessionEndHandler(() => {}));

describe('api', () => {
  it('renews an expired session once for several requests and repeats them', async () => {
    let valid = false;
    const paths: string[] = [];
    setTransport(async (path) => {
      paths.push(path);
      if (path === '/auth/refresh') {
        await new Promise((r) => setTimeout(r, 5));
        valid = true;
        return ok(null);
      }
      return valid ? ok(path) : fail(401, 'UNAUTHORIZED');
    });
    expect(await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')])).toEqual(['/a', '/b', '/c']);
    expect(paths.filter((p) => p === '/auth/refresh')).toHaveLength(1);
  });

  it('ends the session when it cannot be renewed', async () => {
    const ended = vi.fn();
    setSessionEndHandler(ended);
    setTransport(async () => fail(401, 'UNAUTHORIZED'));
    await expect(api.get('/a')).rejects.toMatchObject({ status: 401, message: 'No.' });
    expect(ended).toHaveBeenCalledOnce();
  });

  it('does not renew after a wrong password', async () => {
    const transport = vi.fn(async () => fail(401, 'INVALID_CREDENTIALS'));
    setTransport(transport);
    await expect(api.post('/auth/login')).rejects.toBeInstanceOf(ApiError);
    expect(transport).toHaveBeenCalledOnce();
  });

  it('tells a plan limit from other errors', async () => {
    setTransport(async () => fail(402, 'PLAN_UPGRADE_REQUIRED', { feature: 'pdf_export' }));
    await expect(api.get('/a')).rejects.toMatchObject({ feature: 'pdf_export' });
    setTransport(async () => fail(403, 'FORBIDDEN'));
    await expect(api.get('/a')).rejects.toMatchObject({ feature: null });
  });

  it('explains a missing connection and a broken answer', async () => {
    setTransport(() => Promise.reject(new TypeError('offline')));
    await expect(api.get('/a')).rejects.toMatchObject({ code: 'NETWORK' });
    setTransport(async () => new Response('<html>', { status: 502 }));
    await expect(api.get('/a')).rejects.toThrow(/cannot be reached/);
  });

  it('leaves empty filters out of the address', () => expect(toQuery({ q: '', page: 2, status: undefined, zero: 0 })).toBe('?page=2&zero=0'));
});
