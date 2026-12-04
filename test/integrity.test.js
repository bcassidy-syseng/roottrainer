// PR 1 of the design review (1 Dec 2026): reports for moderators only, the daily closes at midnight,
// the daily's mix, missed questions come back, and the morning post is retried.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND, DAILY_MIX, REPORT_DMS_PER_DAY, easternDay } from '../src/hub.js';
import { makePool } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';

const mem = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; };
const q = (id, category, difficulty = 1) => ({ id, category, difficulty, q: 'Question ' + id + '?', answers: ['right ' + id, 'w1', 'w2', 'w3'], reviewed: true,
  ...(category === 'board-state' ? { kind: 'combat', board: { you: { battlefield: [] }, them: { battlefield: [] } } } : {}) });
const bank = (category, n, diff = i => 1 + (i % 3)) => Array.from({ length: n }, (_, i) => q(category + '-' + i, category, diff(i)));
const A = '111111111111111111', B = '222222222222222222', MOD = '333333333333333333';
function setup({ pool, start = Date.UTC(2026, 11, 1, 17), announce, dm } = {}) {
  let t = start;
  const clock = { now: () => t, add: ms => { t += ms; }, set: v => { t = v; } };
  const storage = mem();
  const hub = new Hub({ storage, pool: pool || makePool([bank('linux-cli', 30), bank('linux-admin', 30)]), rng: seeded(5), now: clock.now, announce, dm });
  return { hub, clock, storage };
}
const rightOf = question => question.answers.findIndex(a => a.startsWith('right '));

test('the daily closes at midnight Eastern: an unfinished one keeps its score and can’t be answered after', async () => {
  const { hub, clock, storage } = setup({ start: Date.UTC(2026, 11, 2, 4, 50) });   // 11:50 PM Eastern, 1 Dec
  const d = await hub.start(A, 'Bryan', 'daily');
  await hub.answer(A, d.round, 0, rightOf(d.question));
  const day = easternDay(clock.now()), kept = storage.m.get('dscore:' + day)[A];
  assert.equal(kept.n, 1);
  clock.set(Date.UTC(2026, 11, 2, 5, 5));   // 12:05 AM Eastern, 2 Dec
  const late = await hub.ready(A, d.round);
  assert.equal(late.closed, true);
  assert.deepEqual(storage.m.get('dscore:' + day)[A], kept, 'the score so far stands');
  assert.equal(storage.m.get('round:' + d.round), undefined, 'the round is cleared');
  assert.deepEqual(await hub.resume(A), { none: true });
  assert.ok((await hub.start(A, 'Bryan', 'daily')).round, 'today’s challenge can start');
});

test('answering yesterday’s daily after midnight is refused too', async () => {
  const { hub, clock } = setup({ start: Date.UTC(2026, 11, 2, 4, 50) });
  const d = await hub.start(A, 'Bryan', 'daily');
  clock.set(Date.UTC(2026, 11, 2, 14, 30));
  assert.equal((await hub.answer(A, d.round, 0, 0)).closed, true);
});

test('a missed question (or a lucky guess) comes back in your next rounds; a sure right answer doesn’t', async () => {
  const { hub, clock, storage } = setup();
  const out = await hub.start(A, 'Bryan', 'linux-cli');
  let question = out.question; const ids = storage.m.get('round:' + out.round).ids;
  for (let n = 0; n < ROUND; n++) {
    clock.add(1000);
    const pick = n === 0 ? (rightOf(question) + 1) % 4 : rightOf(question);
    const r = await hub.answer(A, out.round, n, pick, n === 1);
    if (r.more) question = (await hub.ready(A, out.round)).question;
  }
  const seen = storage.m.get('seen:' + A);
  assert.equal(seen.includes(ids[0]), false, 'the miss can be picked again');
  assert.equal(seen.includes(ids[1]), false, 'the guess can be picked again');
  assert.equal(seen.includes(ids[2]), true, 'known answers stay seen');
});

test('the daily mix: 4 easy, 4 medium, 2 hard, spread over topics; small topics (Board State) wait', async () => {
  const pool = makePool([bank('linux-cli', 70), bank('linux-admin', 70), bank('ansible-core', 70), bank('board-state', 20)]);
  const { hub } = setup({ pool });
  const d = await hub.daily('2026-12-01');
  const diffs = d.ids.map(id => pool.byId[id].difficulty);
  for (const [k, n] of Object.entries(DAILY_MIX)) assert.equal(diffs.filter(x => x === Number(k)).length, n, 'difficulty ' + k);
  assert.equal(d.ids.some(id => id.startsWith('board-state')), false);
  assert.ok(new Set(d.ids.map(id => pool.byId[id].category)).size >= 3);
  assert.deepEqual((await setup({ pool }).hub.daily('2026-12-01')).ids, d.ids, 'the same for everyone');
});

test('a thin pool still makes a daily (the mix fills from what there is)', async () => {
  const pool = makePool([bank('linux-cli', 70, () => 1), bank('linux-admin', 70, () => 1), bank('ansible-core', 70, () => 2)]);
  const d = await setup({ pool }).hub.daily('2026-12-01');
  assert.equal(d.ids.length, ROUND);
});

test('the morning post: tried again if Discord fails, with wins counted once', async () => {
  let ok = false; const posts = [];
  const { hub, clock, storage } = setup({ start: Date.UTC(2026, 11, 1, 17), announce: async text => { posts.push(text); return ok; } });
  const d = await hub.start(A, 'Bryan', 'daily');
  await hub.answer(A, d.round, 0, rightOf(d.question));
  clock.set(Date.UTC(2026, 11, 2, 14, 7));
  const first = await hub.morning();
  assert.equal(first.retry, true);
  assert.equal(storage.m.get('p:' + A).daily.wins, 1);
  ok = true; clock.add(2 * 3600e3);
  assert.equal((await hub.morning()).posted, true);
  assert.equal(storage.m.get('p:' + A).daily.wins, 1, 'not counted twice');
  assert.equal((await hub.morning()).already, true);
});

test('reports: the moderator gets a DM (when they’ve turned it on), at most a set number a day', async () => {
  const dms = [];
  const { hub, storage } = setup({ dm: async (id, text) => { dms.push([id, text]); return true; } });
  const asked = { v: 1, q: { 'linux-cli-1': { c: 'linux-cli', d: 1, s: 1 }, 'linux-cli-2': { c: 'linux-cli', d: 1, s: 1 } }, c: {}, daily: {}, earned: {} };
  await storage.put('ach:' + A, asked);
  await hub.report(A, 'Bryan', 'linux-cli-1', 'wrong');
  assert.equal(dms.length, 0, 'nobody has asked for DMs yet');
  assert.equal((await hub.setNotify(MOD, true)).on, true);
  assert.ok((await hub.setNotify('nope', true)).error);
  await hub.report(A, 'Bryan', 'linux-cli-2', 'unclear', 'Which Urza?');
  assert.equal(dms.length, 1);
  assert.equal(dms[0][0], MOD);
  assert.match(dms[0][1], /New Work Trivia report from Bryan: The question is unclear/);
  assert.match(dms[0][1], /Which Urza\?/);
  assert.equal(dms[0][1].includes('right linux-cli-2'), false, 'the DM never carries the answer');
  await hub.report(A, 'Bryan', 'linux-cli-2', 'wrong');
  assert.equal(dms.length, 1, 'a repeat report sends nothing');
  await storage.put('dms:' + easternDay(Date.UTC(2026, 11, 1, 17)), REPORT_DMS_PER_DAY);
  await storage.put('ach:' + B, asked);
  await hub.report(B, 'John', 'linux-cli-1', 'link');
  assert.equal(dms.length, 1, 'the daily cap holds');
  await hub.setNotify(MOD, false);
  assert.deepEqual(storage.m.get('notify'), []);
});

test('moderation: the queue (with answers) is for the Admin app; dismiss, pull and restore', async () => {
  const { hub, storage } = setup();
  await storage.put('ach:' + A, { v: 1, q: { 'linux-cli-1': { c: 'linux-cli', d: 1, s: 1 } }, c: {}, daily: {}, earned: {} });
  await hub.report(A, 'Bryan', 'linux-cli-1', 'wrong');
  const q = await hub.adminReports();
  assert.equal(q.questions[0].answer, 'right linux-cli-1');
  assert.deepEqual((await hub.moderate('linux-cli-1', 'pull')), { ok: true });
  assert.equal((await hub.adminReports()).questions.length, 0, 'pulling clears its reports');
  assert.deepEqual((await hub.adminReports()).pulled.map(x => x.id), ['linux-cli-1']);
  for (let i = 0; i < 5; i++) assert.equal((await hub.pick(A, 'linux-cli')).includes('linux-cli-1'), false, 'never picked');
  assert.equal((await hub.daily('2026-12-01')).ids.includes('linux-cli-1'), false);
  await hub.moderate('linux-cli-1', 'restore');
  assert.deepEqual((await hub.adminReports()).pulled, []);
  assert.ok((await hub.moderate('linux-cli-1', 'explode')).error);
  await hub.report(A, 'Bryan', 'linux-cli-1', 'unclear');
  await hub.moderate('linux-cli-1', 'dismiss');
  assert.equal((await hub.adminReports()).questions.length, 0);
});
