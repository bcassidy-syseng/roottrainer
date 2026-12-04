// Nexus Trivia phase 2 (NEX-198): the daily challenge, the leaderboards, records and the Discord posts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND, easternDay, dayBefore } from '../src/hub.js';
import { makePool } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';
import worker, { post } from '../src/worker.js';

const mem = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; };
const q = (id, category) => ({ id, category, difficulty: 1, q: 'Question ' + id + '?', answers: ['right ' + id, 'w1', 'w2', 'w3'], explain: 'Because.', reviewed: true });
const bank = (category, n) => Array.from({ length: n }, (_, i) => q(category + '-' + i, category));
const A = '111111111111111111', B = '222222222222222222', C = '333333333333333333';
const NOON = Date.UTC(2026, 10, 28, 17);   // 12 PM Eastern, 28 Nov

function setup(seed = 3) {
  let t = NOON;
  const clock = { now: () => t, add: ms => { t += ms; }, set: v => { t = v; } };
  const storage = mem(), posts = [];
  const pool = makePool([bank('linux-cli', 30), bank('ansible-playbooks', 30), bank('linux-admin', 30)]);
  const hub = new Hub({ storage, pool, rng: seeded(seed), now: clock.now, announce: async text => { posts.push(text); } });
  return { hub, storage, clock, posts, pool };
}
const rightOf = question => question.answers.findIndex(a => a.startsWith('right '));
/** Plays a whole round: `rights` right answers first, then wrong ones; 2 s per answer. */
async function playRound(hub, clock, player, name, category, rights) {
  const out = await hub.start(player, name, category);
  assert.ok(out.round, JSON.stringify(out));
  let question = out.question, last;
  for (let n = 0; n < ROUND; n++) {
    clock.add(2000);
    last = await hub.answer(player, out.round, n, n < rights ? rightOf(question) : (rightOf(question) + 1) % 4);
    if (last.more) question = (await hub.ready(player, out.round)).question;
  }
  return { start: out, done: last.done };
}

test('Eastern days: midnight Eastern is the line, not midnight UTC', () => {
  assert.equal(easternDay(Date.UTC(2026, 10, 28, 4, 59)), '2026-11-27');   // 11:59 PM Eastern
  assert.equal(easternDay(Date.UTC(2026, 10, 28, 5, 0)), '2026-11-28');
  assert.equal(dayBefore('2026-12-01'), '2026-11-30');
  assert.equal(dayBefore('2027-01-01'), '2026-12-31');
});

test('the daily challenge: the same questions in the same order for everyone, spread over categories', async () => {
  const { hub, clock } = setup();
  const a = await hub.start(A, 'Bryan', 'daily'), b = await hub.start(B, 'John', 'daily');
  assert.equal(a.question.q, b.question.q);
  assert.deepEqual(a.question.answers, b.question.answers);
  assert.equal(a.question.daily, '2026-11-28');
  const ids = (await hub.storage.get('daily:2026-11-28')).ids;
  assert.equal(ids.length, ROUND);
  assert.equal(new Set(ids.map(id => id.replace(/-\d+$/, ''))).size, 3);
  // A different hub (a fresh Worker) on the same day gives the same challenge, even before it's stored.
  const other = setup(99);
  assert.deepEqual((await other.hub.daily('2026-11-28')).ids, ids);
  assert.notDeepEqual((await other.hub.daily('2026-11-29')).ids, ids, 'a new day, new questions');
  clock.add(1);
});

test('one attempt a day: starting uses it; you can carry on, not restart', async () => {
  const { hub, clock } = setup();
  const first = await hub.start(A, 'Bryan', 'daily');
  const again = await hub.start(A, 'Bryan', 'daily');
  assert.ok(again.resume && /carry on/.test(again.error));
  assert.ok((await hub.start(A, 'Bryan', 'linux-cli')).dailyOpen, 'a solo round can’t throw the daily away');
  await hub.storage.delete('round:' + first.round); await hub.storage.delete('open:' + A);   // (say it ended some other way)
  const third = await hub.start(A, 'Bryan', 'daily');
  assert.ok(third.played, 'no second go');
  const me = await hub.me(A);
  assert.ok(me.daily.played); assert.equal(me.daily.score, 0); assert.equal(me.daily.streak, 1);
  // Next day: a new challenge.
  clock.set(NOON + 24 * 3600 * 1000);
  assert.ok((await hub.start(A, 'Bryan', 'daily')).round);
  assert.notEqual(first.round, null);
});

test('daily streaks: days in a row; a missed day resets', async () => {
  const { hub, clock } = setup();
  const day = d => clock.set(NOON + d * 24 * 3600 * 1000);
  for (const d of [0, 1, 2]) { day(d); await hub.start(A, 'Bryan', 'daily'); }
  assert.equal((await hub.me(A)).daily.streak, 3);
  day(4);
  assert.equal((await hub.me(A)).daily.streak, 0, 'missed day 3: shown as broken');
  await hub.start(A, 'Bryan', 'daily');
  const me = await hub.me(A);
  assert.equal(me.daily.streak, 1); assert.equal(me.daily.bestStreak, 3);
});

test('the daily board fills in as people play; the finish says your rank', async () => {
  const { hub, clock } = setup();
  const a = await playRound(hub, clock, A, 'Bryan', 'daily', 8);
  const b = await playRound(hub, clock, B, 'John', 'daily', 5);
  assert.equal(a.done.categoryName, 'Daily challenge');
  assert.deepEqual(a.done.daily, { rank: 1, of: 1, streak: 1 });
  assert.equal(b.done.daily.rank, 2); assert.equal(b.done.daily.of, 2);
  const board = await hub.dailyBoard('2026-11-28');
  assert.deepEqual(board.map(r => [r.name, r.right, r.done]), [['Bryan', 8, true], ['John', 5, true]]);
  await hub.start(C, 'Sam', 'daily');
  assert.equal((await hub.dailyBoard('2026-11-28')).length, 3, 'started counts, at its score so far');
});

test('leaderboards: each category’s best round, Overall sums your bests across categories', async () => {
  const { hub, clock } = setup();
  const a1 = await playRound(hub, clock, A, 'Bryan', 'linux-cli', 9);
  await playRound(hub, clock, A, 'Bryan', 'linux-cli', 2);   // a worse round doesn't lower the best
  const a2 = await playRound(hub, clock, A, 'Bryan', 'ansible-playbooks', 4);
  const b1 = await playRound(hub, clock, B, 'John', 'linux-cli', 10);
  await playRound(hub, clock, B, 'John', 'mixed', 10);   // Mixed has a board, but isn't in Overall
  const lore = await hub.categoryBoard('linux-cli');
  assert.deepEqual(lore.map(r => [r.name, r.rank]), [['John', 1], ['Bryan', 2]]);
  assert.equal(lore[1].score, a1.done.score);
  const overall = await hub.overallBoard();
  assert.equal(overall.find(r => r.name === 'Bryan').score, a1.done.score + a2.done.score);
  assert.equal(overall.find(r => r.name === 'John').score, b1.done.score);
  assert.equal(overall.find(r => r.name === 'Bryan').categories, 2);
  const all = await hub.boards(A);
  assert.ok(!JSON.stringify(all).includes(A) && !JSON.stringify(all).includes(B), 'no Discord ids on the boards');
  assert.ok(all.categories['linux-cli'].find(r => r.name === 'Bryan').you);
  assert.equal(all.records['linux-cli'].name, 'John');
  assert.equal((await hub.categoryBoard('mixed')).length, 1);
});

test('records: beating someone’s top score in a category is announced; the first score isn’t', async () => {
  const { hub, clock, posts } = setup();
  const first = await playRound(hub, clock, A, 'Bryan', 'linux-cli', 6);
  assert.ok(first.done.record);
  assert.equal(posts.length, 0, 'the first score in a category is a record, but not news');
  await playRound(hub, clock, B, 'John', 'linux-cli', 3);
  assert.equal(posts.length, 0, 'not a record');
  const beat = await playRound(hub, clock, B, 'J*o_hn', 'linux-cli', 10);
  assert.ok(beat.done.record);
  const records = posts.filter(t => t.startsWith('🏆'));   // a perfect round can also post an achievement (🏅)
  assert.equal(records.length, 1);
  assert.match(records[0], /🏆 \*\*John\*\* set a new Work Trivia record in \*\*Linux Command Line\*\*: [\d,]+ points \(beating Bryan’s [\d,]+\)\./);
  const daily = await playRound(hub, clock, C, 'Sam', 'daily', 10);
  assert.ok(!daily.done.record, 'the daily has its own board, not records');
});

test('the morning post: yesterday’s winner and top three, once', async () => {
  const { hub, clock, posts } = setup();
  await playRound(hub, clock, A, 'Bryan', 'daily', 9);
  await playRound(hub, clock, B, 'John', 'daily', 4);
  await playRound(hub, clock, C, 'Sam', 'daily', 6);
  clock.set(NOON + 21 * 3600 * 1000);   // 9 AM Eastern the next day
  const out = await hub.morning();
  assert.ok(out.posted);
  assert.match(posts[0], /Yesterday’s Work Trivia daily challenge:\*\* \*\*Bryan\*\* won with [\d,]+ points\. 3 played\./);
  assert.match(posts[0], /🥇 \*\*Bryan\*\*[\s\S]*🥈 \*\*Sam\*\*[\s\S]*🥉 \*\*John\*\*/);
  assert.ok((await hub.morning()).already, 'never twice');
  assert.equal(posts.length, 1);
  assert.equal((await hub.me(A)).daily.wins, 1);
  // A three-way tie.
  clock.set(NOON + 24 * 3600 * 1000);
  for (const [id, name] of [[A, 'Bryan'], [B, 'John'], [C, 'Sam']]) await playRound(hub, clock, id, name, 'daily', 0);
  clock.set(NOON + 45 * 3600 * 1000);
  await hub.morning();
  assert.match(posts[1], /a tie between \*\*Bryan\*\*, \*\*John\*\* and \*\*Sam\*\*/);
  // A day nobody played: no post.
  clock.set(NOON + 3 * 24 * 3600 * 1000);
  assert.ok((await hub.morning()).none);
});

test('the Worker: posts only to a Discord webhook, never pinging; the cron runs the morning post', async () => {
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, o) => { sent.push({ url: String(url), body: JSON.parse(o.body) }); return new Response(null, { status: 204 }); };
  try {
    assert.equal(await post({}, 'hi'), null, 'no webhook, no post (nothing to retry)');
    assert.equal(await post({ TRIVIA_DISCORD_WEBHOOK: 'https://evil.example/x' }, 'hi'), null);
    assert.equal(await post({ TRIVIA_DISCORD_WEBHOOK: 'https://discord.com/api/webhooks/1/abc' }, 'hello'), true);
    assert.deepEqual(sent[0].body.allowed_mentions, { parse: [] });
    assert.equal(sent[0].body.username, 'Nexus');
  } finally { globalThis.fetch = realFetch; }
  let asked = null;
  const env = { HUB: { idFromName: n => n, get: () => ({ fetch: async u => { asked = u; return Response.json({ posted: true }); } }) } };
  await worker.scheduled({}, env, { waitUntil: p => p });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(asked, 'https://hub/morning');
});
