// Nexus Trivia achievements (30 Nov 2026): what's live, what's counted, what's posted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND } from '../src/hub.js';
import { makePool, POOL } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';
import { DEFS, live, blocked, blankRecord, noteAnswer, noteRound, award, measure, BY_ID, pointsOf } from '../src/achievements.js';
import worker from '../src/worker.js';

const mem = () => {
  const m = new Map();
  return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k),
    list: async ({ prefix }) => new Map([...m].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])) };
};
const q = (id, category, difficulty = 1) => ({ id, category, difficulty, q: 'Question ' + id + '?', answers: ['right ' + id, 'w1', 'w2', 'w3'], explain: 'Because.', reviewed: true });
const bank = (category, n, difficulty = 1) => Array.from({ length: n }, (_, i) => q(category + '-' + difficulty + '-' + i, category, difficulty));
const A = '111111111111111111', B = '222222222222222222';
const NOON = Date.UTC(2026, 10, 28, 17);   // 12 PM Eastern, Sat 28 Nov
const DAY = 864e5;

function setup(lists = [bank('linux-cli', 30), bank('linux-admin', 30)]) {
  let t = NOON;
  const clock = { now: () => t, add: ms => { t += ms; } };
  const storage = mem(), posts = [];
  const hub = new Hub({ storage, pool: makePool(lists), rng: seeded(5), now: clock.now, announce: async text => { posts.push(text); } });
  return { hub, storage, clock, posts };
}
const rightOf = question => question.answers.findIndex(a => a.startsWith('right '));
/** Plays a round to the end. pick(question, n) says whether to answer right. */
async function play(hub, clock, player, category, pick = () => true, from) {
  const out = await hub.start(player, 'Bryan', category, from);
  assert.ok(out.round, JSON.stringify(out));
  let question = out.question, last, n = 0;
  for (;;) {
    clock.add(2000);
    last = await hub.answer(player, out.round, n, pick(question, n) ? rightOf(question) : (rightOf(question) + 1) % 4);
    n++;
    if (!last.more) return { start: out, done: last.done, asked: n };
    question = (await hub.ready(player, out.round)).question;
  }
}
const names = list => list.map(a => a.name);

test('the definitions: 112, unique ids, every live one can be measured', () => {
  assert.equal(DEFS.length, 112);
  assert.equal(new Set(DEFS.map(d => d.id)).size, 112);
  for (const d of live(POOL)) assert.notEqual(measure(d, blankRecord(0)), null, d.id);
});

test('with today’s questions: Survival and Party wait (Duels are live from 1 Dec 2026); impossible round shapes are hidden', () => {
  const on = live(POOL), ids = new Set(on.map(d => d.id));
  for (const d of DEFS.filter(d => ['survival', 'party'].includes(d.requiresMode))) assert.ok(!ids.has(d.id), d.id);
  for (const d of DEFS.filter(d => d.requiresMode === 'duel')) assert.ok(ids.has(d.id), d.id);
  const why = name => blocked(DEFS.find(d => d.name === name), POOL);
  assert.equal(why('Untouchable'), 'round');      // a perfect 20
  assert.equal(why('Mind over Matter'), 'round');
  assert.equal(why('First Page'), '');
  assert.equal(why('Daily Standup'), '');
  assert.ok(on.length >= 55, 'about 60 live with the first 100 questions (more go live as the banks grow): ' + on.length);
});

test('a category threshold with too few reviewed questions stays hidden until there are enough', () => {
  const small = makePool([bank('linux-cli', 20)]);
  assert.equal(blocked(DEFS.find(d => d.name === 'Terminal Virtuoso'), small), 'questions');
});

test('a first round earns First Page; a perfect one earns the perfect-round ones; they show on the result', async () => {
  const { hub, clock } = setup();
  const one = await play(hub, clock, A, 'linux-cli');
  const got = names(one.done.achievements);
  for (const n of ['First Page', 'Clean Start', 'Flawless Victory', 'On a Roll']) assert.ok(got.includes(n), n + ' in ' + got);
  assert.ok(one.done.achievements.every(a => a.earned && a.points > 0 && !('condition' in a)), 'no metric names leak');
  const two = await play(hub, clock, A, 'linux-cli');
  assert.ok(!names(two.done.achievements).includes('First Page'), 'never earned twice');
});

test('gold and mythic are posted once per round, in one message; bronze and silver aren’t', async () => {
  const { hub, clock, posts } = setup([bank('linux-cli', 30, 3), bank('linux-admin', 30)]);
  await play(hub, clock, A, 'linux-cli');   // all hard and perfect: Hard Truths (gold)
  const mine = posts.filter(t => t.startsWith('🏅'));
  assert.equal(mine.length, 1);
  assert.match(mine[0], /\*\*Hard Truths\*\* \(Gold\)/);
  assert.doesNotMatch(mine[0], /First Page/);
  posts.length = 0;
  await play(hub, clock, A, 'linux-admin', () => false);
  assert.equal(posts.filter(t => t.startsWith('🏅')).length, 0);
});

test('redemption: a miss answered right in a later scored round counts; the same round doesn’t', () => {
  const rec = blankRecord(0);
  noteAnswer(rec, { id: 'x', category: 'linux-cli', difficulty: 1, correct: false, scored: true, roundId: 'r1', now: 0 });
  noteAnswer(rec, { id: 'x', category: 'linux-cli', difficulty: 1, correct: true, scored: true, roundId: 'r1', now: 1 });
  assert.equal(measure(BY_ID['trivia-first-recovery'] || DEFS.find(d => d.name === 'Lessons Learned'), rec), 0);
  noteAnswer(rec, { id: 'x', category: 'linux-cli', difficulty: 1, correct: true, scored: true, roundId: 'r2', now: 2 });
  assert.equal(measure(DEFS.find(d => d.name === 'Lessons Learned'), rec), 1);
});

test('remembered after a gap: right 7+ days after last seeing the answer', () => {
  const rec = blankRecord(0), palace = DEFS.find(d => d.name === 'Memory Palace');
  noteAnswer(rec, { id: 'y', category: 'linux-cli', difficulty: 1, correct: false, scored: true, roundId: 'r1', now: 0 });
  noteAnswer(rec, { id: 'y', category: 'linux-cli', difficulty: 1, correct: true, scored: true, roundId: 'r2', now: 6 * DAY });
  assert.equal(measure(palace, rec), 0, 'six days is too soon, and it resets the clock');
  noteAnswer(rec, { id: 'z', category: 'linux-cli', difficulty: 1, correct: false, scored: false, roundId: 'p1', now: 0 });
  noteAnswer(rec, { id: 'z', category: 'linux-cli', difficulty: 1, correct: true, scored: true, roundId: 'r3', now: 8 * DAY });
  assert.equal(measure(palace, rec), 1, 'a Practice miss counts too');
});

test('daily: dates, streaks with gaps, weekends and accuracy', () => {
  const rec = blankRecord(0), r = right => Array.from({ length: 10 }, (_, i) => ({ id: 'd' + i, category: 'linux-cli', difficulty: 1, correct: i < right, unseen: true }));
  for (const [day, right] of [['2026-11-27', 10], ['2026-11-28', 8], ['2026-11-29', 5], ['2026-12-02', 10]]) noteRound(rec, { kind: 'daily', answers: r(right), day });
  const m = name => measure(DEFS.find(d => d.name === name), rec);
  assert.equal(m('Daily Standup'), 4);
  assert.equal(m('Three Days of Study'), 3);
  assert.equal(m('Weekend On-Call'), 1);   // Sat 28 and Sun 29 Nov
  assert.equal(rec.daily.perfect.length, 2);
  assert.equal(rec.daily.accurate.length, 3);
  noteRound(rec, { kind: 'daily', answers: r(10), day: '2026-11-27' });
  assert.equal(m('Daily Standup'), 4, 'a date counts once');
});

test('Practice: counts its own achievements, never scores or perfect rounds', async () => {
  const { hub, clock } = setup();
  const out = await play(hub, clock, A, 'practice', () => true, 'linux-cli');
  const got = names(out.done.achievements);
  assert.ok(got.includes('RTFM'), got.join());
  assert.ok(!got.includes('First Page') && !got.includes('Clean Start'));
});

test('back-fill: earlier perfect rounds and dailies count, quietly; nothing is invented', async () => {
  const { hub, storage, posts } = setup();
  await storage.put('p:' + A, { name: 'Bryan', rounds: 12, best: { 'linux-cli': { score: 1500, right: 10 } } });
  await storage.put('dscore:2026-11-27', { [A]: { name: 'Bryan', right: 10, done: true }, [B]: { name: 'John', right: 3, done: true } });
  await storage.put('dscore:2026-11-26', { [A]: { name: 'Bryan', right: 4, done: false } });
  await storage.put('seen:' + A, ['linux-cli-1-0', 'linux-cli-1-1']);
  const page = await hub.achievements(A);
  const earned = page.list.filter(a => a.earned).map(a => a.name);
  for (const n of ['First Page', 'Flawless Victory', 'Daily Standup']) assert.ok(earned.includes(n), n);
  assert.ok(!earned.includes('Junior Admin'), 'right answers before today weren’t recorded, so they aren’t guessed');
  assert.ok(!earned.includes('Unbroken Week'));
  assert.equal(page.list.find(a => a.name === 'Daily Standup').progress, 1, 'the unfinished day doesn’t count');
  assert.equal(posts.length, 0, 'back-filled ones aren’t posted');
  const rec = await storage.get('ach:' + A);
  assert.ok(rec.backfilled && rec.q['linux-cli-1-0'] && !rec.q['linux-cli-1-0'].ok, 'seen, but not counted as answered right');
  assert.ok(!page.waiting.duel && page.waiting.survival > 0 && page.waiting.party > 0);
  assert.equal(page.points, pointsOf(rec.earned));
});

test('questions shown in a first round count as unseen (seen: is written after the record is made)', async () => {
  const { hub, clock, storage } = setup();
  await play(hub, clock, A, 'linux-cli');
  const rec = await storage.get('ach:' + A);
  assert.equal(rec.c.unseenMax, ROUND);
});

test('the boards carry achievement points, and there’s an achievements board', async () => {
  const { hub, clock } = setup();
  await play(hub, clock, A, 'linux-cli');
  await play(hub, clock, B, 'linux-cli', () => false);
  const b = await hub.boards(A);
  const me = b.overall.find(r => r.you);
  assert.ok(me.ach > 0);
  assert.equal(b.achievements[0].name, 'Bryan');
  assert.ok(b.achievements.every(r => !('id' in r)));
});

test('award never takes one back, and Platinum Shelf only goes live with 10 other platinum achievements', () => {
  const rec = blankRecord(0);
  rec.earned['trivia-first-page'] = 1;
  award(rec, [], 2);
  assert.ok(rec.earned['trivia-first-page']);
  const shelf = live(makePool([bank('linux-cli', 30)])).find(d => d.id === 'trivia-mythic-shelf');
  assert.equal(shelf, undefined);
});

test('GET /api/achievements needs a sign-in', async () => {
  const r = await worker.fetch(new Request('https://x/api/achievements'), { ALLOWED_ORIGIN: '' }, {});
  assert.equal(r.status, 401);
});

test('the Hall: how many players have each one (counts only), and retired ones stay, marked', async () => {
  const { hub, clock, storage } = setup();
  await play(hub, clock, A, 'linux-cli');
  await play(hub, clock, B, 'linux-cli');
  const rec = await storage.get('ach:' + A);
  rec.earned['trivia-duel-gone-test'] = 1;                         // an id with no definition is ignored
  const retired = DEFS.find(d => !hub.liveDefs.some(l => l.id === d.id));
  rec.earned[retired.id] = 2;                                      // earned once, not live now
  await storage.put('ach:' + A, rec);
  const page = await hub.achievements(A);
  assert.equal(page.players, 2);
  assert.equal(page.list.find(a => a.name === 'First Page').by, 2, 'both players have it');
  const kept = page.list.find(a => a.id === retired.id);
  assert.ok(kept && kept.retired && kept.earned, 'a retired one is still yours, and says so');
  assert.ok(!page.list.some(a => a.id === 'trivia-duel-gone-test'));
  assert.ok(page.list.filter(a => !a.retired).every(a => !('retired' in a)));
  assert.ok(page.list.every(a => typeof a.by === 'number' && !('players' in a) && !('names' in a)), 'no names, just counts');
});

test('topic coverage: seen, right and right first time per topic, only for questions still in the bank', async () => {
  const { hub, clock, storage } = setup();
  let fresh = await hub.me(A);
  assert.deepEqual(fresh.coverage['linux-cli'], { of: 30, seen: 0, right: 0, first: 0 });
  await play(hub, clock, A, 'linux-cli', (q, n) => n !== 0);            // the first one wrong, nine right
  const rec = await storage.get('ach:' + A);
  rec.q['gone-question'] = { c: 'linux-cli', s: 1, ok: 1, f: 1 };       // retired from the bank: not counted
  await storage.put('ach:' + A, rec);
  const me = await hub.me(A);
  assert.deepEqual(me.coverage['linux-cli'], { of: 30, seen: 10, right: 9, first: 9 });
  assert.deepEqual(me.coverage['linux-admin'], { of: 30, seen: 0, right: 0, first: 0 });
  assert.equal((await hub.me(B)).coverage['linux-cli'].seen, 0, 'each player has their own');
});
