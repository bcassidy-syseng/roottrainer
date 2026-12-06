// Duels (NEX-199, 1 Dec 2026): the same 10 questions for two friends, 24 hours, hidden scores until you finish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, ROUND } from '../src/hub.js';
import { DUEL_HOURS, DUEL_MAX_PAIR } from '../src/duels.js';
import { makePool } from '../src/questions.js';
import { seeded } from './helpers/seeded.js';

const mem = () => { const m = new Map(); return { m, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k) }; };
const q = (id, category, difficulty = 1) => ({ id, category, difficulty, q: 'Question ' + id + '?', answers: ['right ' + id, 'w1', 'w2', 'w3'], reviewed: true });
const bank = (category, n) => Array.from({ length: n }, (_, i) => q(category + '-' + i, category, 1 + (i % 3)));
const A = '111111111111111111', B = '222222222222222222', C = '333333333333333333';
function setup() {
  let t = Date.UTC(2026, 11, 1, 17);
  const storage = mem(), dms = [], posts = [];
  const hub = new Hub({ storage, pool: makePool([bank('linux-cli', 40), bank('linux-admin', 40), bank('ansible-core', 40)]), rng: seeded(8), now: () => t,
    dm: async (id, text, button) => { dms.push({ id, text, button }); return true; }, announce: async x => { posts.push(x); return true; } });
  const players = async () => { await storage.put('players', [A, B, C]); for (const [id, name] of [[A, 'Bryan'], [B, 'John'], [C, 'Kris']]) await storage.put('p:' + id, { name, rounds: 0, answered: 0, right: 0, points: 0, best: {} }); };
  return { hub, storage, dms, posts, players, clock: { add: ms => { t += ms; }, now: () => t } };
}
const rightOf = question => question.answers.findIndex(a => a.startsWith('right '));
/** Plays one side: right(n) says whether question n is answered right. Stops after `upTo` answers. */
async function playSide(hub, clock, player, duelId, right, upTo = ROUND) {
  const s = await hub.start(player, 'x', 'duel', duelId);
  assert.ok(s.round, JSON.stringify(s));
  let question = s.question, last;
  for (let n = 0; n < upTo; n++) {
    clock.add(2000);
    last = await hub.answer(player, s.round, n, right(n) ? rightOf(question) : (rightOf(question) + 1) % 4);
    if (last.more) question = (await hub.ready(player, s.round)).question;
  }
  return { s, last };
}

test('a duel: one set of questions for both, shuffled separately; the other’s score hidden until you finish', async () => {
  const { hub, storage, dms, players, clock } = setup();
  await players();
  const made = await hub.createDuel(A, 'Bryan', B, 'linux-cli');
  const id = made.duel.id;
  assert.equal(made.duel.opponent.name, 'John');
  assert.equal(dms[0].id, B);
  assert.match(dms[0].text, /Bryan challenged you to a RootTrainer duel: Linux Command Line, 10 questions/);
  assert.equal(dms[0].button.url, '/#/duel/' + id);   // RootTrainer's own route, never Nexus
  const a = await playSide(hub, clock, A, id, n => n < 7);
  assert.equal(a.last.done.category, 'duel');
  assert.equal(a.last.done.duel.mine.done, true);
  assert.equal(a.last.done.duel.theirs.started, false);
  const midway = await playSide(hub, clock, B, id, () => true, 3);
  assert.equal((await hub.duel(B, id)).duel.theirs.score, undefined, 'John can’t see Bryan’s score yet');
  assert.ok((await hub.duel(A, id)).duel.theirs.score !== undefined, 'Bryan (finished) can see John’s so far');
  const rb = storage.m.get('round:' + midway.s.round), ra = storage.m.get('duel:' + id);
  assert.deepEqual(rb.ids, ra.ids, 'the same questions');
  assert.notDeepEqual(ra.order[A], ra.order[B], 'answers shuffled separately');
  let question = (await hub.ready(B, midway.s.round)).question, last;
  for (let n = 3; n < ROUND; n++) { clock.add(2000); last = await hub.answer(B, midway.s.round, n, rightOf(question)); if (last.more) question = (await hub.ready(B, midway.s.round)).question; }
  assert.equal(last.done.duel.status, 'done');
  assert.equal(last.done.duel.result.outcome, 'won');
  assert.equal((await hub.duel(A, id)).duel.result.outcome, 'lost');
  assert.ok(dms.some(d => d.id === A && /John won your RootTrainer duel/.test(d.text)), 'the one who was waiting hears how it went');
  assert.equal(dms.filter(d => d.id === B && /won|tie/.test(d.text)).length, 0, 'John was there: no DM');
  assert.deepEqual(storage.m.get('p:' + B).duelRecord, { w: 1, l: 0, t: 0 });
  assert.deepEqual(storage.m.get('p:' + A).duelRecord, { w: 0, l: 1, t: 0 });
  const earnedB = Object.keys(storage.m.get('ach:' + B).earned);
  for (const x of ['trivia-duel-first', 'trivia-duel-win', 'trivia-duel-accept', 'trivia-duel-perfect']) assert.ok(earnedB.includes(x), x);
  assert.ok(Object.keys(storage.m.get('ach:' + A).earned).includes('trivia-duel-first'));
  assert.deepEqual(storage.m.get('p:' + A).best, {}, 'no topic best from a duel');
});

test('a tie; and you can’t play your side twice', async () => {
  const { hub, players, clock, storage } = setup();
  await players();
  const id = (await hub.createDuel(A, 'Bryan', B, 'linux-admin')).duel.id;
  await playSide(hub, clock, A, id, n => n % 2 === 0);
  assert.equal((await hub.start(A, 'Bryan', 'duel', id)).played, true);
  await playSide(hub, clock, B, id, n => n % 2 === 0);
  const d = storage.m.get('duel:' + id);
  if (d.result.scores[A].score === d.result.scores[B].score) assert.equal((await hub.duel(A, id)).duel.result.outcome, 'tied');
  else assert.ok(['won', 'lost'].includes((await hub.duel(A, id)).duel.result.outcome), 'speed bonuses can still split equal right answers');
});

test('24 hours: if only one played, it expires with no result; if both started, scores so far decide it', async () => {
  const { hub, players, clock, storage } = setup();
  await players();
  const one = (await hub.createDuel(A, 'Bryan', B, 'linux-cli')).duel.id;
  const two = (await hub.createDuel(A, 'Bryan', C, 'ansible-core')).duel.id;
  await playSide(hub, clock, A, one, () => true);
  await playSide(hub, clock, A, two, () => false, ROUND);
  const half = await playSide(hub, clock, C, two, () => true, 4);
  clock.add(DUEL_HOURS * 3600e3);
  assert.equal((await hub.duel(B, one)).duel.status, 'expired');
  assert.equal(storage.m.get('p:' + A).duelRecord, undefined, 'no result, no record');
  const settled = (await hub.duel(C, two)).duel;
  assert.equal(settled.status, 'done');
  assert.equal(settled.result.outcome, 'won', 'Kris’s 4 right beat Bryan’s none');
  assert.equal((await hub.answer(C, half.s.round, 4, 0)).closed, true, 'the unfinished round is closed');
  assert.ok((await hub.start(B, 'John', 'duel', one)).closed);
});

test('declining, and the guards: no self-duels, only Trivia players, a cap between two people', async () => {
  const { hub, players, clock } = setup();
  assert.match((await hub.createDuel(A, 'Bryan', B, 'linux-cli')).error, /haven’t played RootTrainer/);
  await players();
  assert.match((await hub.createDuel(A, 'Bryan', A, 'linux-cli')).error, /yourself/);
  assert.match((await hub.createDuel(A, 'Bryan', B, 'nope')).error, /topic/);
  const id = (await hub.createDuel(A, 'Bryan', B, 'linux-cli')).duel.id;
  assert.ok((await hub.declineDuel(A, id)).error, 'only the challenged player');
  assert.equal((await hub.declineDuel(B, id)).duel.status, 'declined');
  assert.ok((await hub.start(A, 'Bryan', 'duel', id)).closed);
  assert.match((await hub.createDuel(A, 'Bryan', B, 'mixed')).error, /not available/);
  assert.equal((await hub.declineDuel(B,id)).duel.status,'declined');
  clock.add(24*3600e3);
  for (let i = 0; i < DUEL_MAX_PAIR; i++) assert.ok((await hub.createDuel(A, 'Bryan', B, 'mixed')).duel);
  assert.match((await hub.createDuel(B, 'John', A, 'mixed')).error, /not available/);
  assert.ok((await hub.createDuel(A, 'Bryan', C, 'mixed')).duel, 'someone else is fine');
  const list = await hub.duels(A);
  assert.equal(list.friends.map(f => f.name).join(','), 'John,Kris');
  assert.equal(list.duels.length, DUEL_MAX_PAIR + 2);
  assert.ok((await hub.duel(C, id)).gone, 'not Kris’s duel');
  clock.add(1);
});

test('the set favours questions neither player has seen', async () => {
  const { hub, players, storage } = setup();
  await players();
  const lore = Array.from({ length: 40 }, (_, i) => 'linux-cli-' + i);
  await storage.put('seen:' + A, lore.slice(0, 20));
  await storage.put('seen:' + B, lore.slice(10, 28));
  const d = storage.m.get('duel:' + (await hub.createDuel(A, 'Bryan', B, 'linux-cli')).duel.id);
  assert.ok(d.ids.every(id => Number(id.split('-').pop()) >= 28), 'all ten from the 12 neither has seen: ' + d.ids);
});

test('a rematch won after losing is a Revenge Arc; home counts duels waiting on you', async () => {
  const { hub, players, clock, storage } = setup();
  await players();
  const first = (await hub.createDuel(A, 'Bryan', B, 'linux-cli')).duel.id;
  assert.equal((await hub.me(B)).duels.yourTurn, 1);
  await playSide(hub, clock, A, first, () => false);
  assert.equal((await hub.me(A)).duels.waiting, 1);
  await playSide(hub, clock, B, first, () => true);
  const again = (await hub.createDuel(A, 'Bryan', B, 'linux-cli', first)).duel;
  assert.equal(again.rematchOf, first);
  await playSide(hub, clock, A, again.id, () => true);
  await playSide(hub, clock, B, again.id, () => false);
  assert.ok(Object.keys(storage.m.get('ach:' + A).earned).includes('trivia-duel-rematch'));
});

test('private participation, cooldown, no decline penalty and no rejected notification',async()=>{
 const {hub,storage,dms,players,clock,posts}=setup();await players();
 assert.deepEqual(await hub.duelPreference(B),{enabled:true});
 await hub.duelPreference(B,false);
 const directory=await hub.duels(A);
 assert.deepEqual(directory.friends.map(x=>Object.keys(x).sort()),[['id','name'],['id','name']]);
 assert.deepEqual(directory.preference,{enabled:true});
 const unavailable=await hub.createDuel(A,'Bryan',B,'mixed');
 assert.ok(unavailable.error);assert.equal(dms.length,0);
 assert.deepEqual(await hub.createDuel(B,'John',A,'mixed'),unavailable);
 await hub.duelPreference(B,true);
 const d=(await hub.createDuel(A,'Bryan',B,'mixed')).duel;
 assert.equal(dms.length,1);
 assert.deepEqual(await hub.createDuel(A,'Bryan',B,'mixed'),unavailable);
 const before=structuredClone(storage.m.get('p:'+B));
 await hub.duelPreference(B,false);
 assert.equal((await hub.duel(B,d.id)).duel.canDecline,true);
 assert.equal((await hub.declineDuel(C,d.id)).gone,true);
 assert.equal((await hub.declineDuel(B,d.id)).duel.status,'declined');
 const ended=storage.m.get('duel:'+d.id).ended;
 clock.add(1000);
 assert.equal((await hub.declineDuel(B,d.id)).duel.status,'declined');
 assert.equal(storage.m.get('duel:'+d.id).ended,ended);
 assert.deepEqual(storage.m.get('p:'+B),before);
 assert.equal(storage.m.has('ach:'+B),false);
 assert.equal(posts.length,0);
 await hub.duelPreference(B,true);
 assert.deepEqual(await hub.createDuel(A,'Bryan',B,'mixed',d.id),unavailable);
 // A recipient's own choice to invite is not restricted by a decline.
 const reverse=(await hub.createDuel(B,'John',A,'mixed')).duel;assert.ok(reverse.id);
 await hub.declineDuel(A,reverse.id);
 clock.add(24*3600e3);
 assert.ok((await hub.createDuel(A,'Bryan',B,'mixed')).duel);
});
test('sender rolling-day cap and expired invitations cannot be bypassed with rematches or old visible history',async()=>{
 const {hub,storage,players,clock,dms}=setup();await players();
 const first=(await hub.createDuel(A,'Bryan',B,'mixed')).duel;
 clock.add(24*3600e3);
 assert.ok((await hub.createDuel(A,'Bryan',B,'mixed')).error);
 await hub.duel(B,first.id);
 assert.ok((await hub.createDuel(A,'Bryan',B,'mixed')).error);
 await storage.put('duels:'+A,[]);
 assert.ok((await hub.createDuel(A,'Bryan',B,'mixed')).error,'directional pointer survives history pruning');
 clock.add(24*3600e3);
 for(let i=0;i<10;i++){
  const id=String(444444444444444444n+BigInt(i));
  assert.ok((await hub.createDuel(A,'Bryan',id,'mixed',null,{id,name:'Member '+i})).duel);
 }
 const extra='555555555555555555',before=dms.length;
 assert.ok((await hub.createDuel(A,'Bryan',extra,'mixed',null,{id:extra,name:'Extra'})).error);
 assert.equal(dms.length,before);
});
