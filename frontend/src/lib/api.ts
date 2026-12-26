const BASE = import.meta.env.VITE_API_URL || '/api/v1';
/** The API refuses changes without this header, which other websites cannot add. */
const HEADERS = { 'X-Requested-With': 'tessaly' };

interface FieldIssue {
  path: string;
  message: string;
}
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown = null,
  ) {
    super(message);
  }
  get fields(): FieldIssue[] {
    return Array.isArray(this.details) ? (this.details as FieldIssue[]) : [];
  }
  /** The feature or limit that a larger plan would open. */
  get feature(): string | null {
    return this.code === 'PLAN_UPGRADE_REQUIRED' ? ((this.details as { feature?: string } | null)?.feature ?? '') : null;
  }
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  pages: number;
}
export interface Paged<T> {
  data: T;
  meta: PageMeta;
}

export type Query = Record<string, string | number | boolean | undefined | null>;
/** Values that are undefined, null or empty are left out of the address. */
export function toQuery(query: Query = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  const text = params.toString();
  return text && `?${text}`;
}

type Transport = (path: string, init: RequestInit) => Promise<Response>;
let transport: Transport = (path, init) => fetch(BASE + path, { ...init, credentials: 'include' });
/** The browser demo runs the API inside the page and answers requests here. */
export const setTransport = (next: Transport) => {
  transport = next;
};

let onSessionEnd = () => {};
export const setSessionEndHandler = (handler: () => void) => {
  onSessionEnd = handler;
};

/** Many requests can find the access token expired at once. They share one refresh. */
let refreshing: Promise<boolean> | null = null;
function refresh() {
  refreshing ??= transport('/auth/refresh', { method: 'POST', headers: HEADERS })
    .then(async (res) => {
      await res.text(); // An answer nobody reads keeps its connection busy.
      return res.ok;
    })
    .catch(() => false)
    .finally(() => (refreshing = null));
  return refreshing;
}

async function toError(res: Response) {
  const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: unknown } } | null;
  const fallback = res.status >= 500 ? 'The server cannot be reached right now. Please try again.' : 'Something went wrong. Please try again.';
  return new ApiError(res.status, body?.error?.code ?? 'UNKNOWN', body?.error?.message ?? fallback, body?.error?.details);
}

/** Signing in or using a link answers 401 for a wrong password, which no refresh can fix. */
const signsIn = (path: string) => path.startsWith('/auth/') && !path.startsWith('/auth/me') && !path.startsWith('/auth/sessions') && !path.startsWith('/auth/switch');

async function send(method: string, path: string, body?: unknown, mayRefresh = true): Promise<Response> {
  let res: Response;
  try {
    res = await transport(path, { method, headers: { ...HEADERS, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'NETWORK', 'The server cannot be reached. Check your connection and try again.');
  }
  if (res.status === 401 && mayRefresh && !signsIn(path)) {
    res = new Response(await res.text(), res);
    if (await refresh()) return send(method, path, body, false);
    onSessionEnd();
  }
  if (!res.ok) throw await toError(res);
  return res;
}
const json = async <T>(method: string, path: string, body?: unknown) => (await (await send(method, path, body)).json()) as { data: T; meta?: PageMeta };

export const api = {
  get: async <T>(path: string, query?: Query) => (await json<T>('GET', path + toQuery(query))).data,
  page: async <T>(path: string, query?: Query) => (await json<T>('GET', path + toQuery(query))) as Paged<T>,
  post: async <T = null>(path: string, body: unknown = {}) => (await json<T>('POST', path, body)).data,
  put: async <T = null>(path: string, body: unknown) => (await json<T>('PUT', path, body)).data,
  patch: async <T = null>(path: string, body: unknown) => (await json<T>('PATCH', path, body)).data,
  delete: async <T = null>(path: string) => (await json<T>('DELETE', path)).data,
  /** Fetches a file and hands it to the browser to save. Returns its name. */
  async download(path: string, query?: Query) {
    const res = await send('GET', path + toQuery(query));
    const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'download';
    await saveFile(name, await res.blob());
    return name;
  },
};

type FileSaver = (name: string, content: Blob) => void | Promise<void>;
const download: FileSaver = (name, content) => {
  const url = URL.createObjectURL(content);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
let saver = download;
/** The browser demo can run in a frame that saves files in another way. */
export const setFileSaver = (next: FileSaver) => {
  saver = next;
};
export const saveFile: FileSaver = (name, content) => saver(name, content);

export const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
