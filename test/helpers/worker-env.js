// An in-memory stand-in for the Worker's Durable Object namespace (storage with get/put/delete/list/transaction).
import worker, { TriviaHub } from '../../src/worker.js';
import { randomBytes, createHash } from 'node:crypto';

export function memoryStorage() {
  const m = new Map();
  const storage = {
    m,
    get: async k => structuredClone(m.get(k)),
    put: async (k, v) => { m.set(k, structuredClone(v)); },
    delete: async k => { if (Array.isArray(k)) { let n = 0; for (const x of k) n += m.delete(x) ? 1 : 0; return n; } return m.delete(k); },
    list: async ({ prefix = '', limit = Infinity, startAfter } = {}) => new Map([...m.entries()].filter(([k]) => k.startsWith(prefix) && (!startAfter || k > startAfter)).sort(([a], [b]) => a < b ? -1 : 1).slice(0, limit).map(([k, v]) => [k, structuredClone(v)])),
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
  const call = (path, { body, cookie = '', origin = ORIGIN, ip = '203.0.113.7', method, headers = {}, context } = {}) =>
    worker.fetch(new Request(ORIGIN + path, { method: method || (body !== undefined ? 'POST' : 'GET'),
      headers: { Origin: origin, Cookie: cookie, 'CF-Connecting-IP': ip, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined }), env, context);
  const cookieOf = res => (res.headers.get('Set-Cookie') || '').split(';')[0];
  // Test-only invitations are seeded directly into isolated memory storage; no fixture grants a role.
  const join = async (name, team = 'alpha', ip) => {
    if (!hubs.has('accounts:v1')) hubs.set('accounts:v1', new TriviaHub({ storage: memoryStorage() }, env));
    const invite = await fixtureInvite(hubs.get('accounts:v1').accounts, team);
    const res = await call('/api/auth/join', { body: { name, invite }, ip });
    const out = await res.json();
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

// A normal, one-seat issued invitation in an isolated test store. Production never calls this helper.
export async function fixtureInvite(accounts, team) {
  const code = randomBytes(16).toString('base64url'), hash = createHash('sha256').update(code).digest('hex'), now = accounts.now();
  await accounts.storage.put('invite:' + hash, { iid: hash.slice(0,16), team, kind: 'personal', by: 'fixture', created: now, expires: now + 86400000, max: 1, used: 0, joined: [], revoked: false });
  return code;
}
