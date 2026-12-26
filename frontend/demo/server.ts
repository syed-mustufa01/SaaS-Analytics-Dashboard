/** Answers the requests of the web app with the real endpoints of the API, inside this page. */
import { endpoints } from '../../backend/src/routes/index';
import { seedDemo } from '../../backend/src/seed/demo';
import { authorize } from '../../backend/src/services/context.service';
import { Reply, type EndpointDefinition, type Tokens } from '../../backend/src/utils/endpoint';
import { AppError, isDuplicateKey, notFound } from '../../backend/src/utils/errors';
import { parseOrThrow } from '../../backend/src/utils/validate';
import { verifyAccessToken } from './stubs/crypto';
import { recordRequest } from './stubs/health';

export const PASSWORD = 'demo-tessaly-1';
/** What the cookies of the real application hold. */
let access: string | null = null;
let refresh: string | null = null;
const keep = (tokens: Tokens) => {
  access = tokens.accessToken;
  refresh = tokens.refreshToken ?? refresh;
};

const table = endpoints.map((def: EndpointDefinition) => {
  const names: string[] = [];
  const pattern = def.path.replace(/:(\w+)/g, (_all, name: string) => {
    names.push(name);
    return '([^/]+)';
  });
  return { def, names, pattern: new RegExp(`^${pattern}$`) };
});

async function answer(path: string, init: RequestInit): Promise<Response> {
  const [pathname, search = ''] = path.split('?') as [string, string?];
  const method = (init.method ?? 'GET').toLowerCase();
  const route = table.find((r) => r.def.method === method && r.pattern.test(pathname));
  if (!route) throw notFound('Endpoint');
  const { def, names, pattern } = route;
  const context = await authorize(def.access, access ? verifyAccessToken(access) : null);
  const values = pattern.exec(pathname)!.slice(1);
  const result = await def.handler({
    ...context,
    params: parseOrThrow(def.params, Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(values[i]!)]))),
    query: parseOrThrow(def.query, Object.fromEntries(new URLSearchParams(search))),
    body: parseOrThrow(def.body, init.body ? JSON.parse(init.body as string) : undefined),
    meta: { ip: '127.0.0.1', userAgent: navigator.userAgent, refreshToken: refresh },
  } as never);
  const reply = result instanceof Reply ? result : new Reply(result ?? null);
  const { status = 200, meta, signIn, signOut, file } = reply.options;
  if (signIn) keep(signIn);
  if (signOut) access = refresh = null;
  if (file) return new Response(file.content as BodyInit, { status, headers: { 'Content-Type': file.type, 'Content-Disposition': `attachment; filename="${file.name}"` } });
  return Response.json({ success: true, data: reply.data, ...(meta ? { meta } : {}) }, { status });
}

export async function respond(path: string, init: RequestInit): Promise<Response> {
  const started = performance.now();
  let response: Response;
  try {
    // A short wait, so that loading states behave as they do with a server.
    await new Promise((done) => setTimeout(done, 60));
    response = await answer(path, init);
  } catch (error) {
    const known = error instanceof AppError ? error : isDuplicateKey(error) ? new AppError(409, 'DUPLICATE', 'This already exists.') : null;
    if (!known) console.error(error);
    const { status, code, message, details } = known ?? new AppError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again.');
    response = Response.json({ success: false, error: { code, message, details } }, { status });
  }
  recordRequest(performance.now() - started - 60, response.status);
  return response;
}

export const prepare = () => seedDemo({ password: PASSWORD });
