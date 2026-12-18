/**
 * Maps API paths to the JSON files in web/src/fixtures. Fixtures are generated
 * by `npm run fixtures -w web` (scripts/gen-fixtures.mjs) and follow the
 * types in packages/shared exactly.
 *
 * POST/PUT/DELETE in fixture mode change an in-memory copy, so pages that edit
 * data (settings, plan) behave sensibly in a demo.
 */
// Lazy: each fixture is its own chunk, only downloaded when fixture mode is used.
const files = import.meta.glob('../fixtures/*.json', { import: 'default' }) as Record<string, () => Promise<unknown>>;

const memory = new Map<string, unknown>();
async function load(name: string) {
  if (!memory.has(name)) {
    const loader = files[`../fixtures/${name}.json`];
    if (!loader) throw new Error(`No fixture named ${name}.json`);
    memory.set(name, await loader());
  }
  return structuredClone(memory.get(name));
}

const routes: [RegExp, string][] = [
  [/^\/api\/health$/, 'health'],
  [/^\/api\/setup\/status$/, 'setup-status'],
  [/^\/api\/athlete$/, 'athlete'],
  [/^\/api\/settings$/, 'settings'],
  [/^\/api\/sync\/status$/, 'sync-status'],
  [/^\/api\/activities$/, 'activities'],
  [/^\/api\/activities\/\d+$/, 'activity-detail'],
  [/^\/api\/activities\/\d+\/streams$/, 'activity-streams'],
  [/^\/api\/gear$/, 'gear'],
  [/^\/api\/dashboard\/today$/, 'dashboard-today'],
  [/^\/api\/insights\/load$/, 'insights-load'],
  [/^\/api\/insights\/readiness$/, 'insights-readiness'],
  [/^\/api\/insights\/weekly$/, 'insights-weekly'],
  [/^\/api\/insights\/zones$/, 'insights-zones'],
  [/^\/api\/insights\/records$/, 'insights-records'],
  [/^\/api\/insights\/predictions$/, 'insights-predictions'],
  [/^\/api\/insights\/efficiency$/, 'insights-efficiency'],
  [/^\/api\/plan\/races$/, 'plan-races'],
  [/^\/api\/plan\/phases$/, 'plan-phases'],
  [/^\/api\/plan\/sessions$/, 'plan-sessions'],
];

function match(path: string) {
  const [pathname, search = ''] = path.split('?');
  for (const [re, name] of routes) if (re.test(pathname)) return { name, query: new URLSearchParams(search) };
  // /api/plan/races/12 -> collection "plan-races", id 12
  const m = pathname.match(/^\/api\/plan\/(races|phases|sessions)\/(\d+)$/);
  if (m) return { name: `plan-${m[1]}`, id: Number(m[2]), query: new URLSearchParams(search) };
  throw new Error(`No fixture for ${path}`);
}

export async function fixtureFor(path: string): Promise<unknown> {
  const { name, query } = match(path);
  const data = await load(name);
  if (name === 'activities') return filterActivities(data as { items: { startDateLocal: string; sportGroup: string }[] }, query);
  if (name === 'insights-load') return filterByDate(data as { date: string }[], query);
  if (name === 'plan-sessions') return filterByDate(data as { date: string }[], query);
  if (name === 'insights-weekly') {
    const weeks = Number(query.get('weeks') ?? 0);
    const rows = data as unknown[];
    return weeks > 0 ? rows.slice(-weeks) : rows;
  }
  return data;
}

function filterByDate<T extends { date: string }>(rows: T[], q: URLSearchParams) {
  const from = q.get('from');
  const to = q.get('to');
  return rows.filter((r) => (!from || r.date >= from) && (!to || r.date <= to));
}

function filterActivities(data: { items: { startDateLocal: string; sportGroup: string }[] }, q: URLSearchParams) {
  const from = q.get('from');
  const to = q.get('to');
  const sport = q.get('sport');
  const limit = Number(q.get('limit') ?? 0);
  let items = data.items.filter(
    (a) =>
      (!from || a.startDateLocal.slice(0, 10) >= from) &&
      (!to || a.startDateLocal.slice(0, 10) <= to) &&
      (!sport || a.sportGroup === sport),
  );
  if (limit > 0) items = items.slice(0, limit);
  return { items };
}

export async function fixtureMutate(method: string, path: string, body: unknown): Promise<unknown> {
  const pathname = path.split('?')[0];
  if (pathname === '/api/sync/run') return load('sync-status');
  if (pathname === '/auth/logout') return { ok: true };
  if (pathname === '/api/setup/credentials') return { ok: true };
  const { name, id } = match(path) as { name: string; id?: number };
  const current = await load(name);
  if (!Array.isArray(current)) {
    // Singleton resource such as settings.
    const next = { ...(current as object), ...(body as object) };
    memory.set(name, next);
    return next;
  }
  const rows = current as { id: number }[];
  if (method === 'POST') {
    const row = { ...(body as object), id: Math.max(0, ...rows.map((r) => r.id)) + 1 };
    memory.set(name, [...rows, row]);
    return row;
  }
  if (method === 'PUT' && id !== undefined) {
    const row = { ...rows.find((r) => r.id === id), ...(body as object), id };
    memory.set(name, rows.map((r) => (r.id === id ? row : r)));
    return row;
  }
  if (method === 'DELETE' && id !== undefined) {
    memory.set(name, rows.filter((r) => r.id !== id));
    return undefined;
  }
  throw new Error(`Fixture mode cannot ${method} ${path}`);
}
