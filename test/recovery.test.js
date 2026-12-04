// Recovery (design review PR 3, 1 Dec 2026): receipts for repeated answers, feedback after a reload,
// the latest results kept for Review, and no round thrown away without the page confirming.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND } from '../src/hub.js';
import { makePool } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';

const mem = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; };
const q = (id, category) => ({ id, category, difficulty: 1, q: 'Question ' + id + '?', answers: ['right ' + id, 'w1', 'w2', 'w3'], explain: 'Because ' + id, reviewed: true });
const bank = (category, n) => Array.from({ length: n }, (_, i) => q(category + '-' + i, category));
const A = '111111111111111111';
function setup() {
  let t = Date.UTC(2026, 11, 1, 17);
  const storage = mem();
  const hub = new Hub({ storage, pool: makePool([bank('linux-cli', 40), bank('linux-admin', 40), bank('ansible-core', 40)]), rng: seeded(4), now: () => t });
  return { hub, storage, tick: () => { t += 1500; } };
}
const rightOf = question => question.answers.findIndex(a => a.startsWith('right '));

test('the same answer sent twice (a lost reply): the same result, scored once', async () => {
  const { hub, storage, tick } = setup();
  const r = await hub.start(A, 'Bryan', 'linux-cli');
  tick();
  const first = await hub.answer(A, r.round, 0, rightOf(r.question));
  const again = await hub.answer(A, r.round, 0, rightOf(r.question));
  assert.equal(again.repeat, true);
  assert.equal(again.points, first.points);
  assert.equal(again.score, first.score);
  assert.equal(storage.m.get('round:' + r.round).score, first.score, 'not scored twice');
  assert.equal(storage.m.get('round:' + r.round).answers.length, 1);
  assert.match((await hub.answer(A, r.round, 0, (rightOf(r.question) + 1) % 4)).error, /already answered/, 'a different answer is refused');
});

test('the round’s last answer sent twice: the same results (with the review), counted once', async () => {
  const { hub, storage, tick } = setup();
  const r = await hub.start(A, 'Bryan', 'linux-cli');
  let question = r.question, last, pick;
  for (let n = 0; n < ROUND; n++) {
    tick(); pick = rightOf(question);
    last = await hub.answer(A, r.round, n, pick);
    if (last.more) question = (await hub.ready(A, r.round)).question;
  }
  const rounds = storage.m.get('p:' + A).rounds;
  const again = await hub.answer(A, r.round, ROUND - 1, pick);
  assert.equal(again.repeat, true);
  assert.equal(again.done.score, last.done.score);
  assert.equal(again.done.recap.length, ROUND);
  assert.equal(storage.m.get('p:' + A).rounds, rounds, 'the round isn’t counted twice');
  assert.ok((await hub.answer(A, r.round, ROUND - 1, (pick + 1) % 4)).gone, 'a different last answer: the round has ended');
});

test('a reload between questions brings back the last answer’s feedback, then Next carries on', async () => {
  const { hub, tick } = setup();
  const r = await hub.start(A, 'Bryan', 'linux-cli');
  tick();
  const res = await hub.answer(A, r.round, 0, (rightOf(r.question) + 1) % 4);
  const back = await hub.resume(A);
  assert.equal(back.started, false);
  assert.equal(back.n, 1);
  assert.equal(back.feedback.question.q, r.question.q);
  assert.deepEqual(back.feedback.question.answers, r.question.answers, 'in the order they were shown');
  assert.equal(back.feedback.result.correct, false);
  assert.equal(back.feedback.result.right, res.right);
  assert.equal(back.feedback.result.explain, res.explain);
  assert.equal((await hub.ready(A, r.round)).question.n, 1);
  assert.equal((await hub.resume(A)).feedback, undefined, 'mid-question: no old feedback');
});

test('the latest finished round’s results stay available for Review after a reload', async () => {
  const { hub, tick } = setup();
  assert.deepEqual(await hub.lastResult(A), { none: true });
  const r = await hub.start(A, 'Bryan', 'linux-cli');
  let question = r.question, last;
  for (let n = 0; n < ROUND; n++) { tick(); last = await hub.answer(A, r.round, n, rightOf(question)); if (last.more) question = (await hub.ready(A, r.round)).question; }
  const kept = await hub.lastResult(A);
  assert.equal(kept.round, r.round);
  assert.equal(kept.done.score, last.done.score);
  assert.equal(kept.done.recap.length, ROUND);
});

test('starting something else asks first: the open round is only thrown away when the page names it', async () => {
  const { hub, storage, tick } = setup();
  const a = await hub.start(A, 'Bryan', 'linux-cli');
  tick(); await hub.answer(A, a.round, 0, rightOf(a.question));
  for (const [cat, from] of [['linux-admin'], ['practice', 'linux-cli'], ['daily']]) {
    const blocked = await hub.start(A, 'Bryan', cat, from);
    assert.equal(blocked.conflict, true, cat);
    assert.deepEqual([blocked.inProgress.round, blocked.inProgress.category, blocked.inProgress.n, blocked.inProgress.total], [a.round, 'linux-cli', 1, ROUND]);
    assert.ok(storage.m.get('round:' + a.round), 'still there');
  }
  const stale = await hub.start(A, 'Bryan', 'linux-admin', undefined, 'aaaaaaaaaaaaaaaaaaaaaaaa');
  assert.equal(stale.stale, true);
  const b = await hub.start(A, 'Bryan', 'linux-admin', undefined, a.round);
  assert.ok(b.round);
  assert.equal(storage.m.get('round:' + a.round), undefined, 'thrown away once confirmed');
});

test('a round with nothing answered yet just gives way (as before)', async () => {
  const { hub } = setup();
  await hub.start(A, 'Bryan', 'linux-cli');
  assert.ok((await hub.start(A, 'Bryan', 'linux-admin')).round);
});

