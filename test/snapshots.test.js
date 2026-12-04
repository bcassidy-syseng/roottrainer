// Snapshots (design review PR 2, 1 Dec 2026): a round or daily keeps its own copy of its questions, so a
// deploy that edits or drops questions never changes or breaks a game under way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND } from '../src/hub.js';
import { makePool, bankStamp } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';

const mem = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; };
const q = (id, category, right = 'right ' + id) => ({ id, category, difficulty: 1, q: 'Question ' + id + '?', answers: [right, 'w1', 'w2', 'w3'], explain: 'Because ' + id, reviewed: true });
const bank = (category, n) => Array.from({ length: n }, (_, i) => q(category + '-' + String(i).padStart(4, '0'), category));
const A = '111111111111111111', B = '222222222222222222';
const BEFORE = [bank('linux-cli', 30), bank('linux-admin', 30), bank('ansible-core', 30)];
let t = Date.UTC(2026, 11, 1, 17);
const hubWith = (storage, lists) => new Hub({ storage, pool: makePool(lists), rng: seeded(9), now: () => t, bank: bankStamp(makePool(lists)) });
const isRight = (question, i) => question.answers[i].startsWith('right ') || question.answers[i].startsWith('NEW ');

test('a question dropped by a deploy mid-round: the round carries on with its own copy', async () => {
  const storage = mem(), before = hubWith(storage, BEFORE);
  const r = await before.start(A, 'Bryan', 'linux-cli');
  const ids = storage.m.get('round:' + r.round).ids;
  const after = hubWith(storage, [bank('linux-cli', 30).filter(x => !ids.slice(1, 4).includes(x.id)), bank('linux-admin', 30), bank('ansible-core', 30)]);
  let question = r.question;
  for (let n = 0; n < ROUND; n++) {
    const right = question.answers.findIndex(a => a.startsWith('right '));
    const res = await after.answer(A, r.round, n, right);
    assert.equal(res.correct, true, 'question ' + n);
    if (res.more) question = (await after.ready(A, r.round)).question;
    else assert.equal(res.done.right, ROUND);
  }
});

test('a question edited by a deploy mid-round: the round still asks and marks the old version', async () => {
  const storage = mem(), before = hubWith(storage, BEFORE);
  const r = await before.start(A, 'Bryan', 'linux-cli');
  const second = storage.m.get('round:' + r.round).ids[1];
  const edited = bank('linux-cli', 30).map(x => x.id === second ? { ...x, q: 'Edited?', answers: ['NEW right', 'a', 'b', 'c'] } : x);
  const after = hubWith(storage, [edited, bank('linux-admin', 30), bank('ansible-core', 30)]);
  await after.answer(A, r.round, 0, r.question.answers.findIndex(a => a.startsWith('right ')));
  const nx = await after.ready(A, r.round);
  assert.equal(nx.question.q, 'Question ' + second + '?');
  assert.ok(nx.question.answers.includes('right ' + second));
});

test('today’s daily survives a deploy: later players get the same questions, even ones since dropped', async () => {
  const storage = mem(), before = hubWith(storage, BEFORE);
  const first = await before.start(A, 'Bryan', 'daily');
  const d = storage.m.get('daily:' + first.question.daily);
  const dropped = new Set(d.ids.slice(0, 3));
  const after = hubWith(storage, BEFORE.map(list => list.filter(x => !dropped.has(x.id))));
  const second = await after.start(B, 'John', 'daily');
  assert.ok(second.round, JSON.stringify(second));
  assert.deepEqual(storage.m.get('round:' + second.round).ids, d.ids);
  assert.equal(second.question.q, first.question.q);
});

test('a round and a daily from before snapshots get their copy when next touched; a dropped question is swapped within its topic', async () => {
  const storage = mem(), before = hubWith(storage, BEFORE);
  const r = await before.start(A, 'Bryan', 'linux-cli');
  const old = storage.m.get('round:' + r.round);
  delete old.qs; delete old.bank;   // as a round from the old build was stored
  await storage.put('round:' + r.round, old);
  const gone = old.ids[1];
  const after = hubWith(storage, [bank('linux-cli', 30).filter(x => x.id !== gone), bank('linux-admin', 30), bank('ansible-core', 30)]);
  await after.answer(A, r.round, 0, r.question.answers.findIndex(a => a.startsWith('right ')));
  const nx = await after.ready(A, r.round);
  const now = storage.m.get('round:' + r.round);
  assert.equal(now.qs.length, ROUND);
  assert.notEqual(now.ids[1], gone, 'swapped');
  assert.ok(now.ids[1].startsWith('linux-cli-'), 'for another Lore question');
  assert.equal(new Set(now.ids).size, ROUND, 'no repeats');
  assert.ok(nx.question.q.startsWith('Question linux-cli-'));
});

test('rounds and dailies are stamped with the bank they came from; the phone never sees the copy', async () => {
  const storage = mem(), hub = hubWith(storage, BEFORE);
  const r = await hub.start(A, 'Bryan', 'mixed');
  assert.equal(storage.m.get('round:' + r.round).bank, bankStamp(makePool(BEFORE)));
  assert.equal(JSON.stringify(r).includes('Because'), false, 'no explanations before answering');
  assert.equal(JSON.stringify(r).includes('qs'), false);
  assert.notEqual(bankStamp(makePool(BEFORE)), bankStamp(makePool([bank('linux-cli', 29), bank('linux-admin', 30), bank('ansible-core', 30)])));
});

