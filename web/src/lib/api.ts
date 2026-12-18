/**
 * The one API client the web app uses.
 *
 * VITE_USE_FIXTURES:
 *   "1"   always answer from web/src/fixtures (no server needed)
 *   "0"   always call the real server
 *   unset dev builds try the server first and fall back to fixtures when it is
 *         not running; production builds always call the server.
 */
import { fixtureFor, fixtureMutate } from './fixtures';

const mode = import.meta.env.VITE_USE_FIXTURES as string | undefined;
const forceFixtures = mode === '1' || mode === 'true';
const allowFallback = mode === undefined && import.meta.env.DEV;

let usingFixtures = forceFixtures;
const listeners = new Set<() => void>();

/** True once any response came from fixtures (shows the "Demo data" chip). */
export function isUsingFixtures() {
  return usingFixtures;
}
export function onFixtureModeChange(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function markFixtures() {
  if (!usingFixtures) {
    usingFixtures = true;
    listeners.forEach((fn) => fn());
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  if (forceFixtures) return fromFixtures<T>(method, path, body);
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch (err) {
    if (allowFallback) return fromFixtures<T>(method, path, body);
    throw err;
  }
  // Vite's proxy answers 500/502/504 when the server is down; a missing route is 404.
  if (allowFallback && [404, 500, 502, 503, 504].includes(res.status)) {
    const fixture = await fromFixtures<T>(method, path, body).catch(() => undefined);
    if (fixture !== undefined) return fixture;
  }
  const text = await res.text();
  const data = text ? safeJson(text) : undefined;
  if (!res.ok) {
    const msg = (data as { message?: string } | undefined)?.message ?? `${res.status} ${res.statusText}`;
    throw new ApiError(res.status, msg, data);
  }
  return data as T;
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function fromFixtures<T>(method: Method, path: string, body?: unknown): Promise<T> {
  markFixtures();
  // Small delay so loading states are visible and realistic.
  await new Promise((r) => setTimeout(r, 120));
  if (method === 'GET') return (await fixtureFor(path)) as T;
  return (await fixtureMutate(method, path, body)) as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  del: <T = void>(path: string) => request<T>('DELETE', path),
};

/** Builds "/api/x?from=..&to=.." skipping undefined values. */
export function withQuery(path: string, params: Record<string, string | number | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
