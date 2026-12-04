// The "I guessed" box (1 Dec 2026): full points, but the question comes back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../src/hub.js';
import { makePool } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';

const mem = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; };
const q = (id, category) => ({ id, category, difficulty: 1, q: 'Question ' + id + '?', answers: ['right ' + id, 'w1', 'w2', 'w3'], explain: 'Because ' + id, source: 'https://example.com/' + id, reviewed: true });
const bank = (category, n) => Array.from({ length: n }, (_, i) => q(category + '-' + i, category));
const A = '111111111111111111';
function setup() {
  let t = Date.UTC(2026, 11, 1, 17);
  const clock = { now: () => t, add: ms => { t += ms; } };
  const storage = mem();
  const hub = new Hub({ storage, pool: makePool([bank('linux-cli', 30), bank('linux-admin', 30)]), rng: seeded(7), now: clock.now });
  return { hub, clock, storage };
}
const rightOf = question => question.answers.findIndex(a => a.startsWith('right '));
const idOf = question => question.answers[rightOf(question)].slice(6);
/** Plays a round; plan(n) is 'right', 'guess' (right, box ticked), 'wrongguess' or 'wrong'. */
async function play(hub, clock, category, plan, from) {
  const out = await hub.start(A, 'Bryan', category, from);
  assert.ok(out.round, JSON.stringify(out));
  let question = out.question, last; const ids = [], results = [];
  for (let n = 0; n < out.total; n++) {
    clock.add(2000);
    const how = plan(n), right = how === 'right' || how === 'guess';
    ids.push(idOf(question));
    last = await hub.answer(A, out.round, n, right ? rightOf(question) : (rightOf(question) + 1) % 4, how === 'guess' || how === 'wrongguess');
    results.push(last);
    if (last.more) question = (await hub.ready(A, out.round)).question;
  }
  return { ids, results, done: last.done };
}

test('a right guess scores in full, goes on the Practice list and comes off seen', async () => {
  const { hub, clock, storage } = setup();
  const { ids, results, done } = await play(hub, clock, 'linux-cli', n => n < 2 ? 'guess' : 'right');
  assert.equal(results[0].correct, true);
  assert.equal(results[0].guess, true);
  assert.ok(results[0].points >= 100, 'full points');
  assert.equal(results[2].guess, undefined);
  assert.equal(done.right, 10);
  assert.equal((await hub.me(A)).missed, 2);
  const seen = storage.m.get('seen:' + A);
  assert.ok(!seen.includes(ids[0]) && !seen.includes(ids[1]), 'guessed questions can be picked again');
  assert.ok(seen.includes(ids[2]), 'known ones stay seen');
  assert.equal(done.recap[0].guess, true);
  assert.equal(done.recap[2].guess, undefined);
});

test('a guessed question is picked again before the ones you knew', async () => {
  const { hub, clock } = setup();
  for (let i = 0; i < 3; i++) await play(hub, clock, 'linux-cli', () => 'right');   // all 30 lore questions seen
  const g = await play(hub, clock, 'linux-cli', n => n === 0 ? 'guess' : 'right');
  const next = await hub.pick(A, 'linux-cli');
  assert.equal(next[0], g.ids[0], 'the only unseen question now leads the next round');
});

test('a wrong answer with the box ticked is just a miss', async () => {
  const { hub, clock } = setup();
  const { results } = await play(hub, clock, 'linux-cli', n => n === 0 ? 'wrongguess' : 'right');
  assert.equal(results[0].correct, false);
  assert.equal(results[0].points, 0);
  assert.equal((await hub.me(A)).missed, 1);
});

test('in Practice, a right guess keeps it on the list; a sure right answer clears it', async () => {
  const { hub, clock } = setup();
  await play(hub, clock, 'linux-cli', n => n < 2 ? 'guess' : 'right');
  const p = await play(hub, clock, 'practice', n => n === 0 ? 'guess' : 'right', 'missed');
  assert.equal(p.done.right, 2);
  assert.equal(p.done.missed, 1, 'the guessed one stays');
  assert.equal(p.results[0].points, 0);
});

test('a guess with no answer picked is ignored', async () => {
  const { hub } = setup();
  const out = await hub.start(A, 'Bryan', 'linux-cli');
  const r = await hub.answer(A, out.round, 0, null, true);
  assert.equal(r.correct, false);
  assert.equal(r.guess, undefined);
});

test('right guesses still count toward achievements (distinct right answers)', async () => {
  const { hub, clock, storage } = setup();
  const { ids } = await play(hub, clock, 'linux-cli', () => 'guess');
  const rec = storage.m.get('ach:' + A);
  assert.ok(ids.every(id => rec.q[id].ok), 'each guessed question counts as answered right');
});
