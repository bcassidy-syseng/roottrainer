// The playful redesign (28 Nov 2026): Practice, missed questions, the review, combos and reports.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND } from '../src/hub.js';
import { makePool } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';

const mem = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; };
const q = (id, category) => ({ id, category, difficulty: 1, q: 'Question ' + id + '?', answers: ['right ' + id, 'w1', 'w2', 'w3'], explain: 'Because ' + id, source: 'https://example.com/' + id, reviewed: true });
const bank = (category, n) => Array.from({ length: n }, (_, i) => q(category + '-' + i, category));
const A = '111111111111111111', B = '222222222222222222';
function setup() {
  let t = Date.UTC(2026, 10, 28, 17);
  const clock = { now: () => t, add: ms => { t += ms; } };
  const hub = new Hub({ storage: mem(), pool: makePool([bank('linux-cli', 30), bank('linux-admin', 30)]), rng: seeded(5), now: clock.now });
  return { hub, clock };
}
const rightOf = question => question.answers.findIndex(a => a.startsWith('right '));
async function play(hub, clock, player, category, pickRight, from) {
  const out = await hub.start(player, 'Bryan', category, from);
  assert.ok(out.round, JSON.stringify(out));
  let question = out.question, last, combos = [];
  for (let n = 0; n < out.total; n++) {
    clock.add(2000);
    last = await hub.answer(player, out.round, n, pickRight(n) ? rightOf(question) : (rightOf(question) + 1) % 4);
    combos.push(last.combo);
    if (last.more) question = (await hub.ready(player, out.round)).question;
  }
  return { out, done: last.done, combos };
}

test('combos count right answers in a row, and the round remembers the best', async () => {
  const { hub, clock } = setup();
  const { combos, done } = await play(hub, clock, A, 'linux-cli', n => n !== 3 && n !== 4);
  assert.deepEqual(combos, [1, 2, 3, 0, 0, 1, 2, 3, 4, 5]);
  assert.equal(done.bestCombo, 5);
});

test('the review: what you picked, the right answer, why, and the source', async () => {
  const { hub, clock } = setup();
  const { done } = await play(hub, clock, A, 'linux-cli', n => n % 2 === 0);
  assert.equal(done.recap.length, ROUND);
  const wrong = done.recap.find(r => !r.correct), right = done.recap.find(r => r.correct);
  assert.match(wrong.picked, /^w[123]$/);
  assert.match(wrong.answer, /^right linux-cli-/);
  assert.equal(right.picked, right.answer);
  assert.equal(wrong.explain, 'Because ' + wrong.id);
  assert.equal(wrong.source, 'https://example.com/' + wrong.id);
});

test('wrong answers go on your misses; Practice is untimed, unscored, and clears them', async () => {
  const { hub, clock } = setup();
  await play(hub, clock, A, 'linux-cli', n => n >= 4);   // four wrong
  assert.equal((await hub.me(A)).missed, 4);
  const before = await hub.me(A);
  const p = await hub.start(A, 'Bryan', 'practice', 'missed');
  assert.equal(p.total, 4);
  assert.equal(p.question.practice, true);
  assert.equal(p.question.seconds, null);
  clock.add(10 * 60 * 1000);   // ten minutes: no clock in Practice
  const first = await hub.answer(A, p.round, 0, rightOf(p.question));
  assert.equal(first.correct, true);
  assert.equal(first.points, 0);
  let question = (await hub.ready(A, p.round)).question, last;
  for (let n = 1; n < 4; n++) {
    last = await hub.answer(A, p.round, n, n === 1 ? (rightOf(question) + 1) % 4 : rightOf(question));
    if (last.more) question = (await hub.ready(A, p.round)).question;
  }
  assert.equal(last.done.practice, true);
  assert.equal(last.done.right, 3);
  assert.equal(last.done.missed, 1, 'the one still wrong stays on the list');
  const after = await hub.me(A);
  assert.equal(after.rounds, before.rounds, 'Practice doesn’t count as a scored round');
  assert.equal(after.points, before.points);
  assert.deepEqual(after.best, before.best);
});

test('Practice from a category, and nothing to practise yet', async () => {
  const { hub } = setup();
  assert.ok((await hub.start(B, 'John', 'practice', 'missed')).error);
  const p = await hub.start(B, 'John', 'practice', 'linux-admin');
  assert.equal(p.total, ROUND);
  assert.equal(p.question.category, 'linux-admin');
  assert.ok((await hub.start(B, 'John', 'practice', 'nonsense')).error);
});

test('reports: one per player per question, a fixed list of reasons, newest first', async () => {
  const { hub } = setup();
  assert.match((await hub.report(A, 'Bryan', 'linux-cli-3', 'wrong')).error, /after it’s been asked/, 'only questions you’ve been asked');
  const asked = ids => ({ v: 1, q: Object.fromEntries(ids.map(id => [id, { c: 'linux-cli', d: 1, s: 1 }])), c: {}, daily: {}, earned: {} });
  await hub.storage.put('ach:' + A, asked(['linux-cli-3']));
  await hub.storage.put('ach:' + B, asked(['linux-cli-3', 'linux-admin-1']));
  assert.deepEqual(await hub.report(A, 'Bryan', 'linux-cli-3', 'wrong', '  It was  Urza  '), { ok: true });
  assert.equal((await hub.report(A, 'Bryan', 'linux-cli-3', 'unclear')).already, true);
  assert.ok((await hub.report(A, 'Bryan', 'linux-cli-3', 'rude')).error);
  assert.ok((await hub.report(A, 'Bryan', 'nope-1', 'wrong')).error);
  await hub.report(B, 'John', 'linux-admin-1', 'link');
  await hub.report(B, 'John', 'linux-cli-3', 'outdated');
  const r = await hub.reports();
  assert.deepEqual(r.questions.map(x => x.id), ['linux-cli-3', 'linux-admin-1']);
  assert.equal(r.questions[0].reports.length, 2);
  assert.equal(r.questions[0].reports[0].note, 'It was Urza');
  assert.equal(JSON.stringify(r).includes(A), false, 'no Discord ids in the queue');
});

test('a half-played daily challenge can’t be thrown away by starting something else', async () => {
  const { hub, clock } = setup();
  const d = await hub.start(A, 'Bryan', 'daily');
  clock.add(1000);
  await hub.answer(A, d.round, 0, 0);
  for (const [cat, from] of [['linux-cli'], ['mixed'], ['practice', 'linux-cli'], ['practice', 'missed']]) {
    const out = await hub.start(A, 'Bryan', cat, from);
    assert.equal(out.dailyOpen, true, cat + ' ' + (from || ''));
  }
  assert.equal((await hub.resume(A)).round, d.round, 'the daily is still open');
  assert.equal((await hub.start(A, 'Bryan', 'daily')).resume, true, 'and the daily button says carry on');
});
