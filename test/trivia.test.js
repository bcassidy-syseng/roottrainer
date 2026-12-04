// Work Trivia: the pool, solo rounds, code snippets, the Worker's routes and the Professional-role gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND, bonusWindow, BONUS_MIN, BONUS_MAX } from '../src/hub.js';
import { makePool, valid, validCode, CATEGORIES, POOL } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';
import worker, { TriviaHub } from '../src/worker.js';

const mem = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; };
const P = '111111111111111111';
const q = (id, category, extra = {}) => ({ id, category, difficulty: 1, q: 'Question ' + id + '?', answers: ['right ' + id, 'w1', 'w2', 'w3'], explain: 'Because.', source: 'https://example.com', reviewed: true, ...extra });
const bank = (category, n, prefix = category) => Array.from({ length: n }, (_, i) => q(prefix + '-' + i, category));

function setup(lists = [bank('linux-cli', 30), bank('ansible-playbooks', 12)]) {
  let t = 1_000_000;
  const clock = { now: () => t, add: ms => { t += ms; } };
  const storage = mem();
  const hub = new Hub({ storage, pool: makePool(lists), rng: seeded(7), now: clock.now });
  return { hub, storage, clock };
}
/** The shown index of the right answer: the one starting "right ". */
const rightOf = question => question.answers.findIndex(a => a.startsWith('right '));

test('the pool only serves reviewed questions with four different answers', () => {
  assert.ok(valid(q('a', 'linux-cli')));
  assert.ok(!valid(q('b', 'linux-cli', { reviewed: false })));
  assert.ok(!valid(q('c', 'linux-cli', { answers: ['x', 'x', 'y', 'z'] })));
  assert.ok(!valid(q('d', 'nope')));
  const pool = makePool([[q('a', 'linux-cli'), q('a', 'linux-cli'), q('b', 'linux-cli', { reviewed: false })]]);
  assert.deepEqual(pool.byCategory['linux-cli'], ['a']);
  assert.deepEqual(CATEGORIES.map(c => c.id), ['linux-cli', 'linux-admin', 'ansible-core', 'ansible-playbooks']);
  assert.ok(POOL.byCategory, 'the bundled pool loads');
});

test('a solo round: ten questions, answers shuffled, the right one never sent until answered', async () => {
  const { hub, clock } = setup();
  const out = await hub.start(P, 'Bryan', 'linux-cli');
  assert.equal(out.total, ROUND);
  let question = out.question, score = 0;
  assert.ok(!('right' in question) && !JSON.stringify(question).includes('reviewed'));
  const SECONDS = question.seconds;
  assert.ok(SECONDS >= BONUS_MIN && SECONDS <= BONUS_MAX);
  for (let n = 0; n < ROUND; n++) {
    clock.add(3000);
    const pick = n % 2 ? (rightOf(question) + 1) % 4 : rightOf(question);   // right, wrong, right…
    const res = await hub.answer(P, out.round, n, pick);
    assert.equal(res.correct, n % 2 === 0);
    assert.equal(res.right, rightOf(question));
    if (res.correct) assert.equal(res.points, 100 + Math.round(50 * (SECONDS - 3) / SECONDS));
    score += res.points;
    if (n < ROUND - 1) { assert.ok(res.more && !res.next); clock.add(20000); question = (await hub.ready(P, out.round)).question; assert.equal(question.n, n + 1); assert.equal(question.deadline, clock.now() + SECONDS * 1000, 'the clock starts at Next'); }
    else {
      assert.equal(res.done.right, 5); assert.equal(res.done.score, score); assert.ok(res.done.best);
      assert.equal(res.done.categoryName, 'Linux Command Line'); assert.equal(res.done.recap.length, 10);
      assert.deepEqual(res.done.recap.map(x => x.correct), [true, false, true, false, true, false, true, false, true, false]);
      assert.ok(res.done.recap.every(x => x.answer.startsWith('right ')));
    }
  }
  const me = await hub.me(P);
  assert.equal(me.rounds, 1); assert.equal(me.best['linux-cli'].score, score); assert.equal(me.open, null);
  assert.equal((await hub.answer(P, out.round, 10, 0)).gone, true, 'a finished round is gone');
});

test('no time limit: a slow right answer still scores 100, a quick one gets the bonus', async () => {
  const { hub, clock } = setup();
  const out = await hub.start(P, 'Bryan', 'linux-cli');
  const W = out.question.seconds;
  clock.add(10 * 60 * 1000);   // ten minutes
  const slow = await hub.answer(P, out.round, 0, rightOf(out.question));
  assert.ok(slow.correct); assert.equal(slow.points, 100, 'no bonus, but it counts'); assert.equal(slow.late, false);
  const second = (await hub.ready(P, out.round)).question;
  clock.add(1000);
  const quick = await hub.answer(P, out.round, 1, rightOf(second));
  assert.equal(quick.points, 100 + Math.round(50 * (W - 1) / W));
  await hub.ready(P, out.round);
  const none = await hub.answer(P, out.round, 2, null);
  assert.ok(!none.correct);
});

test('only the round’s own player can answer, once per question', async () => {
  const { hub } = setup();
  const out = await hub.start(P, 'Bryan', 'linux-cli');
  assert.ok((await hub.answer('222222222222222222', out.round, 0, 0)).gone);
  await hub.answer(P, out.round, 0, 0);
  const again = await hub.answer(P, out.round, 0, 1);
  assert.match(again.error, /already answered/);
  assert.equal(again.n, 1);
  assert.ok((await hub.ready('222222222222222222', out.round)).gone);
});

test('rounds avoid questions you saw lately; a new round ends the open one; resume picks it up', async () => {
  const { hub } = setup();
  const a = await hub.start(P, 'Bryan', 'linux-cli');
  const resumed = await hub.resume(P);
  assert.equal(resumed.round, a.round); assert.equal(resumed.n, 0); assert.ok(resumed.started);
  assert.equal((await hub.ready(P, a.round)).question.q, a.question.q, 'the same question, clock still running');
  await hub.start(P, 'Bryan', 'linux-cli');
  assert.ok((await hub.answer(P, a.round, 0, 0)).gone, 'the old round ended');
  const seenA = (await hub.storage.get('seen:' + P)).slice(10, 20), seenB = (await hub.storage.get('seen:' + P)).slice(0, 10);
  assert.equal(seenA.filter(id => seenB.includes(id)).length, 0, 'the second round is all new questions');
});

test('Mixed spreads across categories; a category without enough questions says so', async () => {
  const { hub } = setup([bank('linux-cli', 30), bank('ansible-core', 30), bank('linux-admin', 30)]);
  const out = await hub.start(P, 'Bryan', 'mixed');
  const cats = (await hub.storage.get('round:' + out.round)).ids.map(id => id.replace(/-\d+$/, ''));
  assert.ok(new Set(cats).size === 3 && cats.filter(c => c === 'linux-cli').length <= 4);
  const soon = await hub.start(P, 'Bryan', 'ansible-playbooks');
  assert.ok(soon.soon);
  assert.match((await hub.start(P, 'Bryan', 'nonsense')).error, /category/);
  const list = hub.categories();
  assert.equal(list[0].id, 'mixed'); assert.equal(list[0].count, 90);
  assert.equal(list.find(c => c.id === 'ansible-playbooks').count, 0);
});

test('the bonus window grows with how much there is to read', async () => {
  const short = { q: 'Who?', answers: ['a', 'b', 'c', 'd'] };
  const long = { q: 'x'.repeat(300), answers: ['y'.repeat(40), 'y'.repeat(40), 'y'.repeat(40), 'y'.repeat(40)] };
  assert.equal(bonusWindow(short), BONUS_MIN);
  assert.ok(bonusWindow(long) > 30);
  assert.equal(bonusWindow({ q: 'x'.repeat(2000), answers: [] }), BONUS_MAX);
});

test('code questions: the snippet is sent with the question, gets more reading time, and must be short', async () => {
  const code = 'find /var/log -name "*.log" -mtime +7 -delete';
  const { hub } = setup([Array.from({ length: 12 }, (_, i) => q('c-' + i, 'linux-cli', { code }))]);
  const out = await hub.start(P, 'Bryan', 'linux-cli');
  assert.equal(out.question.code, code);
  assert.ok(out.question.seconds > bonusWindow({ q: 'Question c-0?', answers: ['right c-0', 'w1', 'w2', 'w3'] }));
  assert.ok(validCode({ code }));
  assert.ok(!validCode({ code: '' }) && !validCode({ code: 'x'.repeat(601) }) && !validCode({ code: Array(16).fill('x').join('\n') }) && !validCode({ code: 42 }));
  assert.ok(!valid(q('bad', 'linux-cli', { code: '' })));
  const plain = (await setup().hub.start(P, 'Bryan', 'linux-cli')).question;
  assert.ok(!('code' in plain) && !('card' in plain) && !('board' in plain) && !('image' in plain));
});

test('a daily cap on rounds', async () => {
  const { hub, storage } = setup();
  await storage.put('day:' + P + ':' + new Date(1_000_000).toISOString().slice(0, 10), 100);
  assert.match((await hub.start(P, 'Bryan', 'linux-cli')).error, /100 rounds today/);
});

/* ---------- the Worker ---------- */
function env() {
  const storage = mem(), hubs = {};
  const ctx = { storage, waitUntil: () => {} };
  const stub = n => { const obj = hubs[n] = hubs[n] || new TriviaHub(ctx, {}); return { fetch: (u, init) => obj.fetch(new Request(u, init)) }; };
  // .good: has the Professional role; .norole: signed in, without it; anything else: a bad sign-in.
  return { NEXUS_VERIFY: async t => t.endsWith('.good') ? true : t.endsWith('.norole') ? { noAccess: true, error: 'Work Trivia is for people with the Professional role in Discord.' } : false,
    HUB: { idFromName: n => n, get: stub } };
}
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tok = (id = P, name = 'Bryan') => `choir1.${b64({ v: 1, u: id, n: name, iat: 1, exp: 9e15 })}.good`;
const call = (e, path, { method = 'GET', body, token = tok() } = {}) => worker.fetch(new Request('https://work.nexusplaygroup.com/api' + path, { method, headers: { 'X-Nexus-Token': token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), e);

test('the Worker: health is open; everything else needs a Nexus sign-in', async () => {
  const e = env();
  const h = await (await worker.fetch(new Request('https://x/api/health'), e)).json();
  assert.ok(h.ok && h.build.startsWith('work-'));
  const no = await call(e, '/categories', { token: 'choir1.x.bad' });
  assert.equal(no.status, 401);
  const cats = await (await call(e, '/categories')).json();
  assert.equal(cats.categories[0].id, 'mixed');
  const me = await (await call(e, '/me')).json();
  assert.equal(me.rounds, 0);
  const none = await (await call(e, '/rounds/open')).json();
  assert.ok(none.none);
  // With no questions bundled yet, a round says the category isn't ready.
  if (!POOL.byCategory['linux-cli'].length) {
    const r = await call(e, '/rounds', { method: 'POST', body: { category: 'linux-cli' } });
    assert.equal(r.status, 400); assert.ok((await r.json()).soon);
  }
  assert.equal((await call(e, '/rounds/' + 'a'.repeat(24) + '/answer', { method: 'POST', body: { n: 0, choice: 1 } })).status, 404);
});

test('the Worker: without the Professional role every call is 403 noAccess, and nothing is stored for them', async () => {
  const e = env();
  const norole = `choir1.${b64({ v: 1, u: '333333333333333333', n: 'Pat', iat: 1, exp: 9e15 })}.norole`;
  for (const [path, opts] of [['/categories', {}], ['/me', {}], ['/boards', {}], ['/achievements', {}], ['/rounds', { method: 'POST', body: { category: 'linux-cli' } }], ['/duels', {}]]) {
    const r = await call(e, path, { ...opts, token: norole });
    assert.equal(r.status, 403, path);
    const out = await r.json();
    assert.ok(out.noAccess && /Professional role/.test(out.error), path);
  }
  const boards = await (await call(e, '/boards')).json();
  assert.ok(!JSON.stringify(boards).includes('Pat'), 'they never reach the boards');
});

test('the sign-in check: asks the Grimoire’s appProfessionalCheck, and passes on its answers', async () => {
  const { askGrimoire, forgetSignIns, checkSignIn } = await import('../src/signin.js');
  const sent = [], answers = [{ ok: true }, { ok: false, noAccess: true, error: 'No role.' }, { ok: false, auth: true, signedOut: true }, { ok: false, retry: true },
    { ok: false, error: 'That request is not available.' }, { ok: false, error: 'Something odd.' }];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify(answers.shift())); };
  try {
    const e = { GRIMOIRE_API: 'https://script.example/exec' };
    assert.deepEqual(await askGrimoire(e, 't'), { ok: true });
    assert.deepEqual(await askGrimoire(e, 't'), { ok: false, noAccess: true, error: 'No role.' });
    assert.deepEqual(await askGrimoire(e, 't'), { ok: false });
    await assert.rejects(askGrimoire(e, 't'), /busy/, 'Discord unreachable: no answer, never a yes');
    await assert.rejects(askGrimoire(e, 't'), /missing/, 'a Grimoire without appProfessionalCheck: never a sign-out');
    await assert.rejects(askGrimoire(e, 't'), /unexpected/, 'any other no: never a sign-out');
    assert.ok(sent.every(b => b.fn === 'appProfessionalCheck'));
    forgetSignIns();
    assert.deepEqual(await checkSignIn(e, 'not-a-token'), { ok: false });
  } finally { globalThis.fetch = real; }
});

test('no cron: the first request of a new day settles yesterday’s daily challenge, once', async () => {
  const e = env();
  const hub = await e.HUB.get('hub');
  let calls = 0;
  await call(e, '/categories');   // makes the hub
  const obj = (await import('../src/worker.js')).TriviaHub;
  assert.ok(typeof obj.prototype.dailyTick === 'function');
  const fake = { settled: null, hub: { morning: async () => { calls++; return { none: true }; } } };
  await obj.prototype.dailyTick.call(fake); await obj.prototype.dailyTick.call(fake);
  assert.equal(calls, 1, 'once a day');
  fake.settled = '2000-01-01'; await obj.prototype.dailyTick.call(fake);
  assert.equal(calls, 2, 'again on a new day');
});
