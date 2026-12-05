// RT-11 security regression suite: authentication fails closed, sessions and recovery, rate limits,
// CSRF, team isolation, admin authorization, account deletion and member removal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Accounts, TTL, FAIL_LIMIT } from '../src/accounts.js';
import { setup, memoryStorage, INVITES, ADMIN } from './helpers/worker-env.js';

// The first join with a team code makes the organizer; everyone after joins with an invite the organizer makes.
const organizers = new WeakMap();
async function joinVia(a, name, team = 'alpha', ip = 'i') {
  const o = organizers.get(a) || {}; organizers.set(a, o);
  if (!o[team]) { const r = await a.handle('/auth/admin/bootstrap', { team, name, invite: INVITES[team], ip }); if (r.ok) o[team] = r.token; return r; }
  const inv = await a.handle('/auth/invites/create', { token: o[team] });
  return a.handle('/auth/join', { name, invite: inv.code || 'no-invite', ip });
}

const accounts = (env = { ROOTTRAINER_INVITES: JSON.stringify(INVITES) }) => {
  let now = 1_000_000;
  const storage = memoryStorage();
  return { a: new Accounts(storage, env, { now: () => now }), storage, advance: ms => { now += ms; }, env };
};

test('a whole office behind one NAT address can join; only failed guesses lock an address out', async () => {
  const { a } = accounts();
  for (let i = 0; i < 25; i++) assert.equal((await joinVia(a, 'P' + i, 'alpha', 'office')).ok, true, 'join ' + i);
  for (let i = 0; i < FAIL_LIMIT; i++) assert.equal((await a.handle('/auth/join', { name: 'X', invite: 'wrong-guess-' + i, ip: 'office' })).status, 403);
  assert.equal((await joinVia(a, 'X', 'alpha', 'office')).status, 429, 'locked after the failures');
  assert.equal((await joinVia(a, 'Y', 'alpha', 'elsewhere')).ok, true, 'other addresses unaffected');
  assert.equal((await a.handle('/auth/recover', { recovery: 'f'.repeat(64), ip: 'office' })).status, 429, 'recovery shares the lockout');
});

test('sign-up creation is capped per address and per team', async () => {
  const { a } = accounts();
  let last;
  for (let i = 0; i < 31; i++) last = await joinVia(a, 'P' + i, 'beta', 'bot');
  assert.equal(last.status, 429);
});

test('names: trimmed, 1–32 characters, no control or bidi-override characters', async () => {
  const { a } = accounts();
  for (const name of ['', '   ', 'x'.repeat(33), 'a\u0000b', 'evil‮gnp', 'a​b']) assert.equal((await joinVia(a, name, 'alpha', 'n')).status, 400, JSON.stringify(name));
  assert.equal((await joinVia(a, '  Ada   Lovelace ', 'alpha', 'n')).name, 'Ada Lovelace');
});

test('fails closed: missing or malformed invite secret refuses sign-up and every existing session', async () => {
  const env = { ROOTTRAINER_INVITES: JSON.stringify(INVITES) };
  const { a } = accounts(env);
  const p = await joinVia(a, 'A', 'alpha', 'i');
  assert.equal((await a.session(p.token)).ok, true);
  for (const broken of [undefined, '', 'not json', '[]', 'null']) {
    env.ROOTTRAINER_INVITES = broken;
    assert.equal((await a.session(p.token)).ok, false, String(broken));
    assert.equal((await joinVia(a, 'B', 'alpha', 'j' + broken)).ok, false);
  }
  env.ROOTTRAINER_INVITES = JSON.stringify({ beta: INVITES.beta });   // alpha retired: its sessions stop, its data stays
  assert.equal((await a.session(p.token)).ok, false);
  assert.equal((await a.handle('/auth/recover', { recovery: p.recovery, ip: 'k' })).ok, false);
  env.ROOTTRAINER_INVITES = JSON.stringify(INVITES);
  assert.equal((await a.session(p.token)).ok, true, 'restoring the team restores access');
});

test('sessions slide forward when used, and still expire when abandoned', async () => {
  const { a, advance } = accounts();
  const p = await joinVia(a, 'A', 'alpha', 'i');
  advance(10 * 86400000);
  assert.equal((await a.session(p.token)).renewed, undefined, 'no write before half-life');
  advance(10 * 86400000);
  assert.equal((await a.session(p.token)).renewed, true);
  advance(TTL - 86400000);
  assert.equal((await a.session(p.token)).ok, true, 'renewed session outlives the original 30 days');
  advance(TTL + 1);
  assert.equal((await a.session(p.token)).ok, false);
});

test('recovery: codes are hashed at rest, tolerate copy formatting, rotate, and rotation signs out other devices', async () => {
  const { a, storage } = accounts();
  const p = await joinVia(a, 'A', 'alpha', 'i');
  assert.ok(![...storage.m.keys(), ...[...storage.m.values()].map(v => JSON.stringify(v))].some(s => s.includes(p.recovery) || s.includes(p.token)));
  const grouped = p.recovery.toUpperCase().match(/.{1,8}/g).join('-');
  const phone = await a.handle('/auth/recover', { recovery: grouped, ip: 'i' });
  assert.equal(phone.ok, true);
  const r = await a.handle('/auth/rotate', { token: p.token });
  assert.equal(r.ok, true);
  assert.notEqual(r.recovery, p.recovery);
  assert.equal((await a.session(phone.token)).ok, false, 'other device signed out');
  assert.equal((await a.session(p.token)).ok, true, 'this device stays');
  assert.equal((await a.handle('/auth/recover', { recovery: p.recovery, ip: 'i' })).ok, false, 'old code dead');
  assert.equal((await a.handle('/auth/recover', { recovery: r.recovery, ip: 'i' })).ok, true);
});

test('sign out everywhere revokes every session; device sessions are capped', async () => {
  const { a } = accounts();
  const p = await joinVia(a, 'A', 'alpha', 'i');
  const tokens = [p.token];
  for (let i = 0; i < 12; i++) tokens.push((await a.handle('/auth/recover', { recovery: p.recovery, ip: 'i' })).token);
  assert.equal((await a.session(tokens[0])).ok, false, 'oldest device dropped past the cap');
  assert.equal((await a.session(tokens[12])).ok, true);
  await a.handle('/auth/logout-all', { token: tokens[12] });
  for (const t of tokens) assert.equal((await a.session(t)).ok, false);
});

test('expired rate-limit windows and sessions are swept', async () => {
  const { a, storage, advance } = accounts();
  await a.handle('/auth/join', { name: 'A', invite: 'nope-nope-nope-nope', ip: 'gone' });
  const p = await joinVia(a, 'B', 'alpha', 'x');
  advance(TTL + 2 * 86400000);
  await a.handle('/auth/recover', { recovery: p.recovery, ip: 'y' });   // any sign-in sweeps; this one also makes a fresh session
  const keys = [...storage.m.keys()];
  assert.ok(!keys.some(k => k.startsWith('fail:') && storage.m.get(k).until <= 1_000_000 + TTL), 'old failure window swept');
  assert.equal((await a.session(p.token)).ok, false);
  assert.equal(keys.filter(k => k.startsWith('session:')).length, 1, 'only the fresh session remains');
});

test('Worker: every game and account route needs a session; health and sign-in are the only open doors', async () => {
  const { call } = setup();
  assert.equal((await call('/api/health')).status, 200);
  const gets = ['/api/me', '/api/auth/me', '/api/categories', '/api/boards', '/api/achievements', '/api/rounds/open', '/api/rounds/last', '/api/duels', '/api/duels/d' + '0'.repeat(20)];
  const posts = ['/api/rounds', '/api/duels', '/api/prestige/claim', '/api/prestige/equip', '/api/auth/recovery', '/api/auth/logout-all', '/api/auth/delete',
    '/api/questions/linux-cli-0001/report', '/api/rounds/' + 'a'.repeat(24) + '/answer', '/api/rounds/' + 'a'.repeat(24) + '/next'];
  for (const p of gets) assert.equal((await call(p)).status, 401, p);
  for (const p of posts) assert.equal((await call(p, { body: {} })).status, 401, p);
  for (const p of gets) assert.equal((await call(p, { cookie: '__Host-roottrainer=' + 'a'.repeat(64) })).status, 401, 'forged token ' + p);
});

test('Worker: CSRF — cookie writes need this origin; oversized and non-JSON bodies are refused', async () => {
  const { call, join, env: sameEnv } = setup();
  const { cookie } = await join('A');
  assert.equal((await call('/api/rounds', { body: { category: 'linux-cli' }, cookie, origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('/api/rounds', { body: { category: 'linux-cli' }, cookie, origin: '' })).status, 403);
  assert.equal((await call('/api/rounds', { cookie, method: 'PUT' })).status, 403);
  assert.equal((await call('/api/rounds', { body: { pad: 'x'.repeat(20000) }, cookie })).status, 413);
  const chunked = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(JSON.stringify({ pad: 'y'.repeat(20000) }))); c.close(); } });
  const { env } = setup();
  const worker = (await import('../src/worker.js')).default;
  const res = await worker.fetch(new Request('https://roottrainer.app/api/auth/join', { method: 'POST', body: chunked, duplex: 'half', headers: { Origin: 'https://roottrainer.app', 'Content-Type': 'application/json' } }), env);
  assert.equal(res.status, 413, 'no Content-Length still capped');
  assert.equal((await call('/api/rounds', { body: {}, cookie, headers: { 'Content-Type': 'text/plain' } })).status, 415);
  // An empty POST (the app's "next question" call) carries Content-Length: 0 and no type: allowed.
  const empty = await worker.fetch(new Request('https://roottrainer.app/api/rounds/open', { method: 'POST', headers: { Origin: 'https://roottrainer.app', 'Content-Length': '0', Cookie: cookie } }), sameEnv);
  assert.equal(empty.status, 404, 'reaches routing (not 415, not 401)');
});

test('Worker: sessions renew their cookie; logout clears it', async () => {
  const { call, join } = setup();
  const { res, cookie } = await join('A');
  assert.match(res.headers.get('Set-Cookie'), /__Host-roottrainer=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000/);
  assert.equal(res.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');
  const out = await call('/api/auth/logout', { body: {}, cookie });
  assert.match(out.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await call('/api/me', { cookie })).status, 401);
});

test('Worker: team isolation — boards, friends and duels never cross teams', async () => {
  const { call, join, playRound } = setup();
  const a = await join('Alice', 'alpha'), a2 = await join('Andy', 'alpha'), b = await join('Bob', 'beta');
  await playRound(a.cookie); await playRound(a2.cookie); await playRound(b.cookie);
  const boardsA = JSON.stringify(await (await call('/api/boards', { cookie: a.cookie })).json());
  const boardsB = JSON.stringify(await (await call('/api/boards', { cookie: b.cookie })).json());
  assert.ok(boardsA.includes('Alice') && boardsA.includes('Andy') && !boardsA.includes('Bob'));
  assert.ok(boardsB.includes('Bob') && !boardsB.includes('Alice') && !boardsB.includes('Andy'));
  const duelsA = await (await call('/api/duels', { cookie: a.cookie })).json();
  assert.deepEqual(duelsA.friends.map(f => f.name), ['Andy']);
  const duelsB = await (await call('/api/duels', { cookie: b.cookie })).json();
  assert.deepEqual(duelsB.friends, []);
  // Alice learns Andy's id legitimately; Bob guessing it from another team gets nothing.
  const andyId = duelsA.friends[0].id;
  const cross = await (await call('/api/duels', { body: { to: andyId, category: 'mixed' }, cookie: b.cookie })).json();
  assert.ok(cross.error, 'cross-team duel refused');
  const made = await (await call('/api/duels', { body: { to: andyId, category: 'mixed' }, cookie: a.cookie })).json();
  assert.ok(made.duel, 'same-team duel works');
  assert.equal((await call('/api/duels/' + made.duel.id, { cookie: b.cookie })).status, 404, 'other team cannot read it');
  const r = await (await call('/api/rounds', { body: { category: 'duel', from: made.duel.id }, cookie: b.cookie })).json();
  assert.ok(r.error, 'other team cannot play it');
});

test('Worker: rounds are owned — another player cannot answer or advance your round', async () => {
  const { call, join } = setup();
  const a = await join('Alice'), b = await join('Bob');
  const start = await (await call('/api/rounds', { body: { category: 'linux-cli' }, cookie: a.cookie })).json();
  assert.ok(!('right' in start.question) && !JSON.stringify(start).includes('"correct"'), 'no answer before submission');
  assert.equal((await call(`/api/rounds/${start.round}/answer`, { body: { n: 0, choice: 0 }, cookie: b.cookie })).status, 404);
  assert.equal((await call(`/api/rounds/${start.round}/next`, { body: {}, cookie: b.cookie })).status, 404);
  const mine = await (await call(`/api/rounds/${start.round}/answer`, { body: { n: 0, choice: 0 }, cookie: a.cookie })).json();
  assert.equal(typeof mine.right, 'number', 'answer revealed only after submitting');
});

test('Worker admin: fails closed without a strong key; bearer key works without a browser origin', async () => {
  for (const key of [undefined, '', 'short-key']) {
    const { call } = setup({ TRIVIA_ADMIN_KEY: key });
    assert.equal((await call('/api/admin/reports?team=alpha', { headers: { Authorization: 'Bearer ' + (key || '') } })).status, 403, String(key));
  }
  const { call, join } = setup();
  await join('A');
  assert.equal((await call('/api/admin/reports?team=alpha')).status, 403);
  assert.equal((await call('/api/admin/reports?team=alpha', { headers: { Authorization: 'Bearer ' + 'x'.repeat(40) } })).status, 403);
  const ok = await call('/api/admin/members?team=alpha', { headers: { Authorization: 'Bearer ' + ADMIN }, origin: '' });
  assert.equal(ok.status, 200);
  assert.deepEqual((await ok.json()).members.map(m => m.name), ['A']);
});

test('account deletion removes access and personal data; shared history keeps scores without the name', async () => {
  const { call, join, playRound, hubs } = setup();
  const a = await join('Alice'), b = await join('Bob');
  await playRound(a.cookie); await playRound(b.cookie);
  await call('/api/rounds', { body: { category: 'daily' }, cookie: a.cookie });
  const aliceId = (await (await call('/api/admin/members?team=alpha', { headers: { Authorization: 'Bearer ' + ADMIN } })).json()).members.find(m => m.name === 'Alice').id;
  assert.equal((await call('/api/auth/delete', { body: { confirm: 'alice' }, cookie: a.cookie })).status, 400, 'confirmation must match');
  const del = await call('/api/auth/delete', { body: { confirm: 'Alice' }, cookie: a.cookie });
  assert.equal(del.status, 200);
  assert.match(del.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await call('/api/me', { cookie: a.cookie })).status, 401);
  assert.equal((await call('/api/auth/recover', { body: { recovery: a.recovery } })).status, 403);
  const boards = JSON.stringify(await (await call('/api/boards', { cookie: b.cookie })).json());
  assert.ok(!boards.includes('Alice'));
  const team = hubs.get('team:alpha').ctx.storage.m;
  assert.ok(team.has('p:' + aliceId) === false && ![...team.keys()].some(k => k.includes(aliceId) && !k.startsWith('dscore:')), 'no personal keys left');
  assert.ok(!(team.get('players') || []).includes(aliceId));
  assert.ok(!JSON.stringify([...team.values()]).includes('Alice'), 'name gone from every stored value');
});

test('admin member removal signs the player out and deletes their team data', async () => {
  const { call, join, playRound } = setup();
  const a = await join('Alice'), b = await join('Bob');
  await playRound(a.cookie);
  const list = await (await call('/api/admin/members?team=alpha', { headers: { Authorization: 'Bearer ' + ADMIN } })).json();
  const alice = list.members.find(m => m.name === 'Alice');
  assert.equal((await call('/api/admin/members/remove?team=beta', { body: { id: alice.id }, headers: { Authorization: 'Bearer ' + ADMIN } })).status, 404, 'team must match');
  assert.equal((await call('/api/admin/members/remove?team=alpha', { body: { id: alice.id }, headers: { Authorization: 'Bearer ' + ADMIN } })).status, 200);
  assert.equal((await call('/api/me', { cookie: a.cookie })).status, 401);
  assert.ok(!JSON.stringify(await (await call('/api/boards', { cookie: b.cookie })).json()).includes('Alice'));
});
