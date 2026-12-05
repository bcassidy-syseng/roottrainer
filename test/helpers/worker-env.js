// An in-memory stand-in for the Worker's Durable Object namespace (storage with get/put/delete/list/transaction).
import worker, { TriviaHub } from '../../src/worker.js';
import { sessionCookie } from '../../src/accounts.js';

export function memoryStorage() {
  const m = new Map();
  const storage = {
    m,
    get: async k => structuredClone(m.get(k)),
    put: async (k, v) => { m.set(k, structuredClone(v)); },
    delete: async k => { if (Array.isArray(k)) { let n = 0; for (const x of k) n += m.delete(x) ? 1 : 0; return n; } return m.delete(k); },
    list: async ({ prefix = '', limit = Infinity } = {}) => new Map([...m.entries()].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => a < b ? -1 : 1).slice(0, limit).map(([k, v]) => [k, structuredClone(v)])),
    transaction: async fn => fn(storage)
  };
  return storage;
}

export const INVITES = { alpha: 'alpha-secret-123456789', beta: 'beta-secret-1234567890' };
export const ADMIN = 'k'.repeat(40);

export function setup(envOverrides = {}) {
  const hubs = new Map();
  const env = { ROOTTRAINER_INVITES: JSON.stringify(INVITES), TRIVIA_ADMIN_KEY: ADMIN, ...envOverrides };
  env.HUB = { idFromName: n => n, get: n => ({ fetch: (url, init) => {
    if (!hubs.has(n)) hubs.set(n, new TriviaHub({ storage: memoryStorage() }, env));
    return hubs.get(n).fetch(new Request(url, init));
  } }) };
  const ORIGIN = 'https://roottrainer.app';
  const call = (path, { body, cookie = '', origin = ORIGIN, ip = '203.0.113.7', method, headers = {} } = {}) =>
    worker.fetch(new Request(ORIGIN + path, { method: method || (body !== undefined ? 'POST' : 'GET'),
      headers: { Origin: origin, Cookie: cookie, 'CF-Connecting-IP': ip, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined }), env);
  const cookieOf = res => (res.headers.get('Set-Cookie') || '').split(';')[0];
  // Privileged internal fixture setup, even when a test intentionally disables the admin key. All guest joins use the real public endpoint.
  const organizer = {};
  const join = async (name, team = 'alpha', ip) => {
    let invite = INVITES[team];
    if (organizer[team]) invite = (await (await call('/api/invites', { body: { kind: 'personal' }, cookie: organizer[team] })).json()).code;
    let res;
    if (organizer[team]) res = await call('/api/auth/join', { body: { name, invite }, ip });
    else if (typeof env.TRIVIA_ADMIN_KEY === 'string' && env.TRIVIA_ADMIN_KEY.length >= 32) {
      res = await call('/api/admin/bootstrap?team=' + team, { body: { name, invite }, ip, headers: { Authorization: 'Bearer ' + env.TRIVIA_ADMIN_KEY } });
    } else {
      // Tests of disabled admin auth need a pre-existing account; set up through the private DO only.
      const reply = await env.HUB.get('accounts:v1').fetch('https://hub/auth/admin/bootstrap', { method: 'POST', body: JSON.stringify({ team, name, invite, ip }) });
      const out = await reply.json();
      const { token, ...publicFields } = out;
      res = Response.json(publicFields, { status: out.ok ? 201 : out.status || 403, headers: out.ok ? { 'Set-Cookie': sessionCookie(token) } : {} });
    }
    const out = await res.json();
    if (!organizer[team] && out.owner) organizer[team] = cookieOf(res);
    return { res, out, cookie: cookieOf(res), recovery: out.recovery };
  };
  /** Plays one full 10-question round (always picks the first shown answer). */
  const playRound = async (cookie, category = 'linux-cli') => {
    let start = await (await call('/api/rounds', { body: { category }, cookie })).json();
    if (start.error) throw new Error(start.error);
    const id = start.round;
    let last;
    for (let n = 0; n < 10; n++) {
      last = await (await call(`/api/rounds/${id}/answer`, { body: { n, choice: 0 }, cookie })).json();
      if (last.more) await call(`/api/rounds/${id}/next`, { body: {}, cookie });
    }
    return last;
  };
  return { env, hubs, call, join, cookieOf, playRound };
}
