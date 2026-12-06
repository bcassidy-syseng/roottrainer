// RootTrainer engine: the pool, solo rounds, code snippets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND, bonusWindow, BONUS_MIN, BONUS_MAX , easternDay } from '../src/hub.js';
import { makePool, valid, validCode, CATEGORIES, POOL } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';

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
  assert.deepEqual(CATEGORIES.map(c => c.id), ['linux-cli', 'itil', 'linux-admin', 'ansible-core', 'ansible-playbooks', 'networking-dns', 'incident-response', 'spot-the-bug', 'ssh-troubleshooting', 'log-collection', 'boot-recovery', 'network-troubleshooting']);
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
  assert.equal(list[2].id, 'itil'); assert.equal(list[2].count, 0);
  assert.equal(list.find(c => c.id === 'ansible-playbooks').count, 0);
});

test('the bonus window grows with how much there is to read', async () => {
  const short = { q: 'Who?', answers: ['a', 'b', 'c', 'd'] };
  const long = { q: 'x'.repeat(300), answers: ['y'.repeat(40), 'y'.repeat(40), 'y'.repeat(40), 'y'.repeat(40)] };
  assert.equal(bonusWindow(short), BONUS_MIN);
  assert.equal(BONUS_MIN, 23); assert.equal(BONUS_MAX, 68);
  assert.equal(bonusWindow(short, 1), 15);
  for(const sample of [short,long,{...long,code:'ip addr'},{q:'x'.repeat(2000),answers:[]}]) assert.equal(bonusWindow(sample),Math.round(bonusWindow(sample,1)*1.5));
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
  await storage.put('day:' + P + ':' + easternDay(1_000_000), 100);   // the cap follows the Eastern day, like the daily
  assert.match((await hub.start(P, 'Bryan', 'linux-cli')).error, /100 rounds today/);
});


test('new scored rounds use the longer window, existing rounds keep their original scoring', async()=>{
  const {hub,storage,clock}=setup();
  const opened=await hub.start(P,'Bryan','linux-cli');
  const round=await storage.get('round:'+opened.round);
  assert.equal(opened.question.seconds,bonusWindow(round.qs[0]));
  delete round.bonusScale; await storage.put('round:'+opened.round,round);
  const legacy=hub.ask(round);
  assert.equal(legacy.seconds,bonusWindow(round.qs[0],1));
  clock.add(3000);
  const result=await hub.answer(P,opened.round,0,rightOf(legacy));
  assert.equal(result.points,100+Math.round(50*(legacy.seconds-3)/legacy.seconds));
  const next=(await hub.ready(P,opened.round)).question;
  assert.equal(next.seconds,bonusWindow(round.qs[1],1));
});
