/*
 * RootTrainer's game engine (derived from Nexus Trivia's hub, with the Magic and Discord parts taken out). Solo rounds, without Cloudflare: the TriviaHub Durable Object (worker.js) wraps this, and
 * tests drive it with fake storage.
 *
 * A round is 10 questions from one category (or Mixed). The phone gets one question at a time,
 * with the answers shuffled and nothing saying which is right; the hub keeps the right one, runs
 * the clock, and scores each answer. So nobody can read the answers from the page or the network.
 *
 * Scoring (28 Nov 2026, no timeout): a right answer is always 100 points, plus a speed bonus of up
 * to 50 that shrinks to 0 over a window sized to how much there is to read (15–45 s). There's no
 * time limit: take as long as you need, it only costs the bonus. Wrong is 0. A round is at most 1,500.
 *
 * Storage keys: round:<id> (the open round, one per player), open:<player>, seen:<player> (the
 * last 300 questions they were asked, so rounds don't repeat), p:<player> (their totals and best
 * score per category), day:<player>:<date> (rounds started today), players (everyone who has
 * played, for the boards), records (the top score in each category).
 *
 * Phase 2 (NEX-198): the daily challenge. The same 10 mixed questions, in the same order, for
 * everyone each Eastern day; one attempt (starting it uses it). daily:<date> holds the day's
 * questions (fixed when the first person starts, so new questions mid-day don't change it), and
 * dscore:<date> everyone's score so far. Leaderboards: each category's best single round, and
 * Overall (the sum of your best round in each category, so it rewards range, not
 * playing the most). A new top score in a category, and each morning's daily result, are
 * passed to announce() (a no-op in RootTrainer: there is no Discord or webhook).
 *
 * The playful redesign (28 Nov 2026): Practice rounds (category 'practice', from one category or
 * 'missed'): no clock, no points, no boards. Every question you get wrong in a scored round goes
 * on miss:<player> (the last 200), and comes off when you get it right in Practice. Answers carry
 * a combo (right answers in a row). A right answer with "I guessed" ticked goes on miss: too (1 Dec 2026). The end of a round sends a full review (what you picked, the
 * right answer, why, the source). Anyone can report a question (wrong, unclear, out of date, bad
 * link); reports:<question id> keeps them, one per player, and the 'reports' list is the queue.
 */
import {syncRelics,publicRelics,spendRelic,relicKey,ROUND_RELICS,RELIC_IDS} from './relics.js';
import { POOL, CATEGORY, CATEGORIES } from './questions.js';
import { duelMethods } from './duels.js';
import { privateTeamProgress } from './competition.js';
import {recordRecall,dueItems,retentionSummary,shardOf,MAX_PER_SHARD,SHARDS} from './retention.js';
import { blankRecord, noteAnswer, noteRound, award, live, shown, pointsOf, DEFS, BY_ID, POINTS, ANNOUNCE, SIX, blocked } from './achievements.js';

/** Eastern time: the day (YYYY-MM-DD) of a moment. */
export function easternDay(at) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(at)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
/** The day before a YYYY-MM-DD day. */
export function dayBefore(day) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); }
/** A random source seeded from a word (the day), so everyone's daily challenge is the same. */
function seededFrom(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  let s = h >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}

/** "A", "A and B", "A, B and C". */
const names = list => list.length < 3 ? list.join(' and ') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
/** A name for a Discord post: no formatting or pings. */
const clean = name => String(name || 'Someone').replace(/[*_~`|>@]/g, '').slice(0, 40);

export const ROUND = 10;
export const BONUS_SCALE = 1.5;
const LEGACY_BONUS_MIN = 15, LEGACY_BONUS_MAX = 45;
export const BONUS_MIN = Math.round(LEGACY_BONUS_MIN * BONUS_SCALE), BONUS_MAX = Math.round(LEGACY_BONUS_MAX * BONUS_SCALE), BONUS = 50;
export const DAILY_ROUNDS = 100;
/** How far back an unvisited stretch of days is settled. */
export const SETTLE_DAYS = 14;
const SEEN = 300, MISSED = 200, PRACTICE_FROM = 'missed';
const PRACTICE_TIERS = ['all', 'foundation', 'applied', 'advanced'];
const tierMatches = (q, tier) => tier === 'all' || (q.difficulty || 1) === PRACTICE_TIERS.indexOf(tier);
/** The daily's mix (1 Dec 2026): 4 easy, 4 medium, 2 hard, when the pool allows. */
export const DAILY_MIX = { 1: 4, 2: 4, 3: 2 };
/** A topic joins the daily once it has this many questions (once at least three topics are that big). */
export const DAILY_MIN_TOPIC = 60;
/** Report DMs to the moderator: at most this many a day, so a burst can't flood them. */
export const REPORT_DMS_PER_DAY = 30;
const DUEL_CLOSED = { error: 'That duel has finished.', closed: true, gone: true };
const DAILY_CLOSED = { error: 'That daily challenge closed at midnight Eastern. Your personal score so far is retained.', closed: true, gone: true };
const DAILY_OPEN = { error: 'Finish today’s challenge first: you’re partway through it.', dailyOpen: true };
export const REPORT_REASONS = { wrong: 'The answer is wrong', unclear: 'The question is unclear', outdated: 'It’s out of date', link: 'The source link is broken or doesn’t back it up', other: 'Something else' };

/**
 * New scored rounds receive 1.5× the original reading window (rounded seconds, 23–68 s).
 * Code still receives additional reading time. Existing rounds, daily sets and duels retain their original scale.
 */
export const CODE_GRACE = 5;
export const bonusWindow = (q, scale = BONUS_SCALE) => {
  const chars = q.q.length + (q.answers || []).join(' ').length + (q.code ? 2 * q.code.length : 0);
  const original = Math.max(LEGACY_BONUS_MIN, Math.min(LEGACY_BONUS_MAX, Math.round(10 + chars / 15) + (q.code ? CODE_GRACE : 0)));
  return Math.round(original * scale);
};
const timeFor = (q, round) => round?.practice&&!round.enchanted ? null : bonusWindow(q, round?.bonusScale === BONUS_SCALE ? BONUS_SCALE : 1)+(round?.enchanted&&round.relic?.item==='wraith-lantern'?15:0);
const pts = (seconds, msLeft) => 100 + Math.round(BONUS * Math.max(0, Math.min(1, msLeft / (seconds * 1000))));
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

export class Hub {
  /** announce(text): a post for #game-tracker (a new category record, the morning's daily result). */
  /**
   * announce(text): a #game-tracker post; resolves false if it couldn't be sent.
   * dm(userId, text): a Discord DM through the Nexus bot (report alerts to the moderator); resolves true when sent.
   */
  constructor({ storage, pool = POOL, rng = Math.random, now = () => Date.now(), announce = async () => {}, dm = async () => false, bank = '' }) {
    this.storage = storage; this.pool = pool; this.rng = rng; this.now = now; this.announce = announce; this.dm = dm; this.bank = bank;
    this.bonusScale = BONUS_SCALE;
    this.liveDefs = live(pool);   // the achievements this game can award (see achievements.js)
  }

  /** The categories with how many questions each has (0 = coming soon), plus Mixed. */
  categories() {
    const counts = ids => Object.fromEntries(PRACTICE_TIERS.map(tier => [tier, ids.filter(id => tierMatches(this.pool.byId[id], tier)).length]));
    const list = CATEGORIES.map(c => ({ ...c, count: this.pool.byCategory[c.id].length, tiers: counts(this.pool.byCategory[c.id]) }));
    return [{ id: 'mixed', name: 'Mixed', blurb: 'A bit of everything', count: list.reduce((t, c) => t + c.count, 0), tiers: counts(Object.values(this.pool.byCategory).flat()) }, ...list];
  }

  shuffle(list, rng = this.rng) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /** Ten questions spread across the categories, round-robin, from `ids` in the order given. */
  spread(ids, rng, limit = ROUND) {
    const by = {};
    for (const id of ids) (by[this.pool.byId[id].category] = by[this.pool.byId[id].category] || []).push(id);
    const lanes = this.shuffle(Object.values(by), rng), out = [];
    while (out.length < limit && lanes.some(l => l.length)) for (const l of lanes) if (l.length && out.length < limit) out.push(l.shift());
    return out;
  }

  /** Questions the moderator has pulled (from the Admin app): never picked again, but still answerable in a round already open. */
  async pulled() { return new Set((await this.storage.get('pulled')) || []); }

  /**
   * Snapshots (design review PR 2, 1 Dec 2026): each round and each day's challenge keeps its own copy of
   * its questions (qs, next to ids), so a deploy that edits, re-generates or drops a question never changes
   * or breaks a game already under way (an edited or removed question). Older rounds and
   * dailies made before this get their copy the first time they're touched; a question already gone from
   * the bank by then is swapped for another from the same topic (same position), so the round can finish.
   * Returns true when it changed the container (the caller saves it).
   */
  async hydrate(c) {
    if (Array.isArray(c.qs) && c.qs.length === c.ids.length) return false;
    const pulled = await this.pulled(), used = new Set(c.ids);
    const byPrefix = id => String(id).replace(/-[^-]*$/, '').replace(/-[0-9a-f]{8}-.*$/, '');
    c.qs = c.ids.map(id => {
      const q = this.pool.byId[id];
      if (q) return structuredClone(q);
      const family = byPrefix(id), all = Object.keys(this.pool.byId).sort();
      const swap = all.find(x => !used.has(x) && !pulled.has(x) && byPrefix(x) === family) || all.find(x => !used.has(x) && !pulled.has(x));
      used.add(swap);
      return structuredClone(this.pool.byId[swap]);
    });
    c.ids = c.qs.map(q => q.id);
    if (this.bank && !c.bank) c.bank = this.bank;
    return true;
  }
  /** A question of a round (its own copy), by position. */
  qAt(round, n = round.n) { return (round.qs && round.qs[n]) || this.pool.byId[round.ids[n]]; }

  // Prestige is independent of achievements and recent-question repetition.
  // Real Durable Object storage transactions serialize claim/read/answer changes to this key.
  async prestigeTxn(player, fn) {
    const key = 'prestige:' + player;
    const run = async st => {
      const rec = await this.prestigeLoad(st, player);
      const pulled = new Set((await st.get('pulled')) || []);
      const active = Object.fromEntries(Object.entries(this.pool.byCategory).map(([cat, ids]) => [cat, ids.filter(id => !pulled.has(id))]));
      const latch = () => {
        for (const [cat, ids] of Object.entries(active)) {
          const c = rec.categories[cat];
          if (c && ids.length && ids.every(id => Object.hasOwn(c.seen, id))) c.ready = true;
        }
      };
      latch();
      const result = await fn(rec, active, st, latch);
      await st.put(key, rec);
      return result;
    };
    return typeof this.storage.transaction === 'function' ? this.storage.transaction(run) : run(this.storage);
  }

  /** A player's Prestige record, or a new one backfilled from their answered questions. Reads only. */
  async prestigeLoad(st, player) {
    const stored = await st.get('prestige:' + player);
    if (stored) return stored;
    const rec = { categories: {}, equipped: null };
    const ach = await st.get('ach:' + player);
    for (const [id, entry] of Object.entries(ach?.q || {})) {
      const q = this.pool.byId[id];
      // Legacy backfill entries without an answer timestamp are not proof of an answer.
      if (!q || !entry.s || entry.lr === undefined) continue;
      const c = rec.categories[q.category] ||= { rank: 0, seen: {}, ready: false };
      c.seen[id] = !!entry.ok;
    }
    return rec;
  }

  prestigeView(rec, active) {
    const categories = {};
    for (const [cat, ids] of Object.entries(active)) {
      const c = rec.categories[cat] || { rank: 0, seen: {}, ready: false };
      if (!ids.length && !c.rank && !c.ready) continue;
      categories[cat] = { rank: c.rank, seen: ids.filter(id => Object.hasOwn(c.seen, id)).length,
        right: ids.filter(id => c.seen[id] === true).length, of: ids.length, ready: !!c.ready };
    }
    const total = Object.values(rec.categories).reduce((n, c) => n + c.rank, 0);
    return { categories, total, equipped: rec.equipped || null };
  }

  async prestige(player) {
    return this.prestigeTxn(player, (rec, active) => this.prestigeView(rec, active));
  }

  async prestigeAnswer(player, q, correct) {
    return this.prestigeTxn(player, (rec, active, st, latch) => {
      if (!active[q.category]?.includes(q.id)) return;
      const c = rec.categories[q.category] ||= { rank: 0, seen: {}, ready: false };
      c.seen[q.id] = c.seen[q.id] === true || !!correct;
      latch();
    });
  }

  async claimPrestige(player, category, expectedRank) {
    if (!CATEGORY[category] || !Number.isSafeInteger(expectedRank) || expectedRank < 0) return { error: 'Invalid Prestige request.' };
    return this.prestigeTxn(player, async (rec, active, st) => {
      const c = rec.categories[category];
      if (!c) return { error: 'Complete the category first.' };
      // Compare-and-increment makes retries safe, including after the next cycle is complete.
      if (c.rank === expectedRank + 1) return { ok: true, repeat: true, prestige: this.prestigeView(rec, active) };
      if (c.rank !== expectedRank || !c.ready) return { error: 'Prestige is not ready. Refresh your progress.' };
      const open = await st.get('open:' + player);
      if (open && await st.get('round:' + open)) return { error: 'Finish your current round before entering Prestige.' };
      c.rank++; c.seen = {}; c.ready = false;
      rec.equipped = { category, rank: c.rank };
      return { ok: true, prestige: this.prestigeView(rec, active) };
    });
  }

  async equipPrestige(player, category, rank) {
    if (!CATEGORY[category] || !Number.isSafeInteger(rank) || rank < 1) return { error: 'Invalid emblem.' };
    return this.prestigeTxn(player, (rec, active) => {
      if ((rec.categories[category]?.rank || 0) < rank) return { error: 'You have not earned that emblem.' };
      rec.equipped = { category, rank };
      return { ok: true, prestige: this.prestigeView(rec, active) };
    });
  }

  /** Ten questions for this player: unseen this cycle first, then recent history. */
  async pick(player, category, tier = 'all') {
    const seen = new Set((await this.storage.get('seen:' + player)) || []), pulled = await this.pulled();
    const ids = (category === 'mixed' ? Object.values(this.pool.byCategory).flat() : this.pool.byCategory[category] || []).filter(id => !pulled.has(id) && tierMatches(this.pool.byId[id], tier));
    // Read only: starting a round doesn't write the Prestige record.
    const rec = await this.prestigeLoad(this.storage, player);
    const cycleSeen = id => Object.hasOwn(rec.categories[this.pool.byId[id].category]?.seen || {}, id);
    // Unanswered this cycle first, but within that, ones not shown lately (a round you walked away from
    // shouldn't hand you the same questions straight back); then this cycle's repeats, least recent first.
    const order = list => this.shuffle(list.filter(id => !seen.has(id))).concat(this.shuffle(list.filter(id => seen.has(id))));
    const fresh = order(ids.filter(id => !cycleSeen(id)));
    const repeats = order(ids.filter(id => cycleSeen(id)));
    if (category === 'mixed') {
      const first = this.spread(fresh);
      return first.concat(this.spread(repeats, this.rng, ROUND - first.length));
    }
    return fresh.concat(repeats).slice(0, ROUND);
  }

  /** The day's challenge: picked the first time anyone asks, then fixed for the day. */
  async daily(day) {
    const have = await this.storage.get('daily:' + day);
    if (have) { if (await this.hydrate(have)) await this.storage.put('daily:' + day, have); return have; }
    const rng = seededFrom('roottrainer:' + day), pulled = await this.pulled();
    // Topics too small to keep a daily fresh wait until they reach DAILY_MIN_TOPIC (until three topics do, every topic counts).
    const big = Object.entries(this.pool.byCategory).filter(([, ids]) => ids.length >= DAILY_MIN_TOPIC);
    const all = (big.length >= 3 ? big : Object.entries(this.pool.byCategory)).flatMap(([, ids]) => ids).filter(id => !pulled.has(id)).sort();   // (a tiny test pool: every topic)
    const spread = this.spread(this.shuffle(all, rng), rng, Infinity);
    // The mix: walk the spread (so topics stay varied) taking each difficulty until its share is full,
    // then fill any gap from what's left, so a thin pool still makes a daily.
    const want = { ...DAILY_MIX }, ids = [];
    for (const id of spread) { const d = this.pool.byId[id].difficulty || 1; if (ids.length < ROUND && want[d] > 0) { want[d]--; ids.push(id); } }
    for (const id of spread) if (ids.length < ROUND && !ids.includes(id)) ids.push(id);
    if (ids.length < ROUND) return null;
    const d = { day, bonusScale: BONUS_SCALE, ids, order: ids.map(() => this.shuffle([0, 1, 2, 3], rng)) };
    await this.hydrate(d);
    await this.storage.put('daily:' + day, d);
    return d;
  }

  /**
   * Starting something new while a round is under way (design review PR 3, 1 Dec 2026): it's only thrown
   * away when the page confirms, naming that round (replace = its id). Otherwise the answer says what's
   * open, so the page can offer Carry on / Start new. A round with nothing answered yet just goes.
   * Returns null when it's fine to start (and the old round is gone), or the reply to send.
   */
  async guardOpen(player, replace) {
    const old = await this.storage.get('open:' + player), round = old && await this.storage.get('round:' + old);
    if (!round) { if (old) await this.storage.delete('open:' + player); return null; }
    if (round.n > 0 && replace !== round.id) {
      return { error: replace ? 'That round changed: have another look.' : 'You have a round in progress.', conflict: true, stale: !!replace,
        inProgress: { round: round.id, category: round.category, from: round.from || null, practice: !!round.practice, daily: round.daily || null, n: round.n, total: round.ids.length, score: round.score } };
    }
    await this.storage.delete('round:' + old);
    await this.storage.delete('open:' + player);
    return null;
  }

  /** Starts a round. category 'daily' is today's challenge. replace: the open round's id, to throw it away. */
  async start(player, name, category, from, replace, tier = 'all', reviewRound, enchanted=false, relicsEnabled=false) {
    if (!PRACTICE_TIERS.includes(tier)) return { error: 'Pick a valid difficulty.' };
    if (tier !== 'all' && category !== 'practice') return { error: 'Difficulty selection is available in Practice only.' };
    if (category === 'daily') return this.startDaily(player, name, replace,relicsEnabled);
    if (category === 'duel') return this.startDuel(player, name, from, replace);
    if (await this.dailyOpen(player)) return DAILY_OPEN;
    if (category === 'practice') return this.startPractice(player, name, from, replace, tier, reviewRound,enchanted&&relicsEnabled);
    if (category !== 'mixed' && !CATEGORY[category]) return { error: 'Pick a category.' };
    const day = easternDay(this.now()), dayKey = 'day:' + player + ':' + day;
    const today = (await this.storage.get(dayKey)) || 0;
    if (today >= DAILY_ROUNDS) return { error: `That’s ${DAILY_ROUNDS} rounds today. More tomorrow!` };
    const ids = await this.pick(player, category);
    if (ids.length < ROUND) return { error: 'This category doesn’t have enough questions yet. Try another one.', soon: true };
    const blocked = await this.guardOpen(player, replace);
    if (blocked) return blocked;
    const id = newId();
    const round = { id, player, name: String(name || '').slice(0, 40), category, bonusScale: BONUS_SCALE, ids, order: ids.map(() => this.shuffle([0, 1, 2, 3])), ...(this.bank ? { bank: this.bank } : {}),
      n: 0, asked: this.now(), score: 0, right: 0, combo: 0, bestCombo: 0, answers: [] };
    await this.hydrate(round);
    await this.storage.put('round:' + id, round);
    await this.storage.put('open:' + player, id);
    await this.storage.put(dayKey, today + 1);
    await this.achRecord(player);   // made (and back-filled) before these questions count as seen
    const seen = [...ids, ...((await this.storage.get('seen:' + player)) || [])].slice(0, SEEN);
    await this.storage.put('seen:' + player, seen);
    return { round: id, category, total: ROUND, question: this.ask(round) };
  }

  /** Today's challenge: one attempt each. Starting it uses the attempt (and counts toward the streak). */
  async startDaily(player, name, replace,relicsEnabled=false) {
    const day = easternDay(this.now());
    const scores = (await this.storage.get('dscore:' + day)) || {};
    if (scores[player]) {
      const open = await this.storage.get('open:' + player), round = open && await this.storage.get('round:' + open);
      if (round && round.daily === day) return { error: 'You’ve started today’s challenge: carry on with it.', resume: true };
      return { error: 'You’ve played today’s challenge. A new one starts at midnight Eastern.', played: true };
    }
    const d = await this.daily(day);
    if (!d) return { error: 'There aren’t enough questions for a daily challenge yet.', soon: true };
    const blocked = await this.guardOpen(player, replace);
    if (blocked) return blocked;
    const id = newId();
    const round = { id, player, name: String(name || '').slice(0, 40), category: 'daily', daily: day, bonusScale: d.bonusScale || 1, ids: d.ids, qs: d.qs, order: d.order, ...(d.bank ? { bank: d.bank } : {}), n: 0, asked: this.now(), score: 0, right: 0, combo: 0, bestCombo: 0, answers: [] };
    await this.storage.put('round:' + id, round);
    await this.storage.put('open:' + player, id);
    scores[player] = { name: round.name, score: 0, right: 0, n: 0, done: false, at: this.now() };
    await this.storage.put('dscore:' + day, scores);
    // The streak: days in a row with the daily challenge played.
    if(relicsEnabled)await this.freezeDaily(player,day);
    const p = await this.profile(player, round.name);
    p.daily = p.daily || { played: 0, streak: 0, best: 0, last: null, wins: 0 };
    p.daily.streak = p.daily.last === dayBefore(day)||(p.daily.freezeDay===dayBefore(day)&&p.daily.last===dayBefore(dayBefore(day))) ? p.daily.streak + 1 : 1;
    p.daily.best = Math.max(p.daily.best, p.daily.streak); p.daily.played++; p.daily.last = day;
    await this.storage.put('p:' + player, p);
    return { round: id, category: 'daily', total: ROUND, question: this.ask(round), streak: p.daily.streak };
  }

  /**
   * A daily challenge closes at midnight Eastern (1 Dec 2026): an unfinished one counts at its score so far,
   * and can't be answered after that. The round is cleared so it never blocks a new one.
   */
  async closedDaily(round) {
    if (!round.daily || round.daily === easternDay(this.now())) return false;
    await this.storage.delete('round:' + round.id);
    if ((await this.storage.get('open:' + round.player)) === round.id) await this.storage.delete('open:' + round.player);
    return true;
  }

  /** Today's challenge, started and not finished: starting anything else would throw it away. */
  async dailyOpen(player) {
    const id = await this.storage.get('open:' + player), round = id && await this.storage.get('round:' + id);
    return !!(round && round.daily && round.daily === easternDay(this.now()) && round.n < round.ids.length);
  }

  // Private account state in its existing team DO. Bounded shards keep values
  // comfortably below storage limits; no per-answer history or scheduled jobs.
  async noteRecall(player,q,event) {
    if(!Object.hasOwn(this.pool.byId,q.id))return;
    const key='recall:'+player+':'+shardOf(q.id);
    const run=async st=>{
      const shard=(await st.get(key))||{};
      const old=Object.hasOwn(shard,q.id)?shard[q.id]:undefined;
      const entry=recordRecall(old,event);
      if(entry===old)return;
      shard[q.id]=entry;
      for(const id of Object.keys(shard))if(!Object.hasOwn(this.pool.byId,id))delete shard[id];
      const keys=Object.keys(shard).sort((a,b)=>shard[b].lastAt-shard[a].lastAt || (a<b?-1:a>b?1:0));
      for(const id of keys.slice(MAX_PER_SHARD))delete shard[id];
      await st.put(key,shard);
    };
    if(typeof this.storage.transaction==='function')await this.storage.transaction(run);else await run(this.storage);
  }

  async recallRecords(player) {
    const prefix='recall:'+player+':';
    const shards=typeof this.storage.list==='function' ? [...(await this.storage.list({prefix})).values()] :
      await Promise.all(Array.from({length:SHARDS},(_,i)=>this.storage.get(prefix+i)));
    const pulled=await this.pulled(), records=[];
    for(const shard of shards)for(const [id,entry] of Object.entries(shard||{})){
      if(Object.hasOwn(this.pool.byId,id)&&!pulled.has(id)&&Number.isFinite(entry?.dueAt))records.push({id,entry});
    }
    return records;
  }

  async retention(player) {
    const now=this.now(), records=await this.recallRecords(player),summary=retentionSummary(records,now);
    const openId=await this.storage.get('open:'+player),open=openId&&await this.storage.get('round:'+openId);
    const resume=open?.player===player&&open.practice&&open.from==='retention'?{answered:open.n,total:open.ids.length}:null;
    const topics={};
    for(const item of dueItems(records,now,records.length)){
      const cat=this.pool.byId[item.id].category;
      topics[cat]=(topics[cat]||0)+1;
    }
    return {...summary,resume,topics};
  }

  /** Practice: untimed, unscored; recent review and spaced-review queues use server-owned IDs. */
  async startPractice(player, name, from, replace, tier = 'all', reviewRound,enchanted=false) {
    if (!PRACTICE_TIERS.includes(tier)) return { error: 'Pick a valid difficulty.' };
    if (await this.dailyOpen(player)) return DAILY_OPEN;
    from = String(from || PRACTICE_FROM);
    if(enchanted&&['retention','review','missed'].includes(from))return {error:'Enchanted rounds are available for topic practice only.'};
    const inventory=enchanted?syncRelics(await this.storage.get(relicKey(player)),{}):null;
    if(enchanted&&!publicRelics(inventory,ROUND_RELICS).some(x=>x.owned))return {error:'Earn a personal round relic before starting an enchanted round.'};
    let ids;
    if (from === 'retention') {
      if(tier!=='all')return {error:'Knowledge review includes all difficulty levels.'};
      const openId=await this.storage.get('open:'+player),open=openId&&await this.storage.get('round:'+openId);
      // Never replace an existing knowledge review from a stale or second device.
      if(open?.player===player&&open.practice&&open.from==='retention')return {error:'You have a knowledge review in progress. Resume it.',resume:true};
      ids=dueItems(await this.recallRecords(player),this.now(),ROUND).map(item=>item.id);
      if(!ids.length)return {error:'No questions are due for knowledge review right now.',soon:true};
    } else if (from === 'review') {
      if (tier !== 'all' || typeof reviewRound !== 'string' || !/^[a-f0-9]{24}$/.test(reviewRound)) return {error:'Select your latest completed round to practice.'};
      // Derive targets exclusively from this account's last completed receipt.
      // A stale tab or supplied foreign receipt cannot select another person's questions.
      const last = await this.storage.get('last:' + player);
      if (!last || last.round !== reviewRound || !Array.isArray(last.result?.done?.recap)) return {error:'Your latest round has changed. Open Review again to practice it.'};
      const pulled = await this.pulled();
      ids = [...new Set(last.result.done.recap.filter(a=>a && (a.correct === false || a.guess === true)).map(a=>a.id))]
        .filter(id=>typeof id==='string' && Object.hasOwn(this.pool.byId,id) && !pulled.has(id)).slice(0,ROUND);
      if (!ids.length) return {error:'No questions from that review are currently available for practice.',soon:true};
    } else if (from === 'missed') {
      if (tier !== 'all') return { error: 'Practice your misses includes all difficulty levels.' };
      const pulled = await this.pulled();
      ids = this.shuffle(((await this.storage.get('miss:' + player)) || []).filter(id => this.pool.byId[id] && !pulled.has(id))).slice(0, ROUND);
      if (!ids.length) return { error: 'No missed questions to practise. Nice!', soon: true };
    } else {
      if (from !== 'mixed' && !CATEGORY[from]) return { error: 'Pick a category.' };
      ids = await this.pick(player, from, tier);
      if (!ids.length || (tier === 'all' && ids.length < ROUND)) return { error: 'Not enough questions for this selection. Try another difficulty or topic.', soon: true };
    }
    const blocked = await this.guardOpen(player, replace);
    if (blocked) return blocked;
    const id = newId();
    const round = { id, player, name: String(name || '').slice(0, 40), category: 'practice', from, practice: true, ...(enchanted?{enchanted:true,relicCombo:0,relicCharges:publicRelics(inventory,ROUND_RELICS)}:{}), tier, ids, order: ids.map(() => this.shuffle([0, 1, 2, 3])), ...(this.bank ? { bank: this.bank } : {}),
      n: 0, asked: this.now(), score: 0, right: 0, combo: 0, bestCombo: 0, answers: [] };
    await this.hydrate(round);
    await this.storage.put('round:' + id, round);
    await this.storage.put('open:' + player, id);
    return { round: id, category: 'practice', from, practice: true, ...(enchanted?{enchanted:true}:{}), tier, total: ids.length, question: this.ask(round) };
  }

  /** The questions a player got wrong in scored rounds (newest first), and Practice clearing them. */
  async missed(player, id, wrong) {
    const list = ((await this.storage.get('miss:' + player)) || []).filter(x => x !== id);
    if (wrong) list.unshift(id);
    await this.storage.put('miss:' + player, list.slice(0, MISSED));
  }

  /** Takes a question off seen:, so the next rounds can pick it again (after a right guess). */
  async unsee(player, id) {
    const seen = (await this.storage.get('seen:' + player)) || [];
    if (seen.includes(id)) await this.storage.put('seen:' + player, seen.filter(x => x !== id));
  }

  /** A report on a question: one per player per question; the newest reports first in the queue. */
  async report(player, name, qid, reason, note) {
    const q = this.pool.byId[String(qid)];
    if (!q) return { error: 'That question doesn’t exist.' };
    if (!REPORT_REASONS[reason]) return { error: 'Pick a reason.' };
    // Only a question you've been asked (1 Dec 2026): nobody can report, and so look up, questions they haven't seen.
    const rec = await this.storage.get('ach:' + player);
    if (!rec || !rec.q || !rec.q[q.id]) return { error: 'You can report a question after it’s been asked to you.' };
    const key = 'reports:' + q.id, list = (await this.storage.get(key)) || [];
    if (list.some(r => r.player === player)) return { ok: true, already: true };
    list.push({ player, name: String(name || '').slice(0, 40), reason, note: String(note || '').replace(/\s+/g, ' ').trim().slice(0, 300), at: this.now() });
    await this.storage.put(key, list);
    const queue = ((await this.storage.get('reports')) || []).filter(x => x !== q.id);
    queue.unshift(q.id);
    await this.storage.put('reports', queue.slice(0, 500));
    await this.alertModerators(q, list[list.length - 1]);
    return { ok: true };
  }

  /** A DM to each moderator who turned report alerts on in the Admin app, at most REPORT_DMS_PER_DAY a day. */
  async alertModerators(q, r) {
    const to = (await this.storage.get('notify')) || [];
    if (!to.length) return;
    const key = 'dms:' + easternDay(this.now()), sent = (await this.storage.get(key)) || 0;
    if (sent >= REPORT_DMS_PER_DAY) return;
    await this.storage.put(key, sent + 1);
    const text = `⚑ New RootTrainer report from ${clean(r.name)}: ${REPORT_REASONS[r.reason]}.\n> ${String(q.q).slice(0, 180)}` +
      (r.note ? `\nNote: “${r.note.slice(0, 200)}”` : '') + `\n(${CATEGORY[q.category] ? CATEGORY[q.category].name : q.category} · ${q.id})`;
    for (const id of to) { try { await this.dm(id, text); } catch { /* the queue still has it */ } }
  }

  /** The moderator's view (Admin app only): the queue, plus pulled questions. */
  async adminReports() {
    const out = await this.reports(), pulled = [...(await this.pulled())];
    return { ...out, pulled: pulled.map(id => { const q = this.pool.byId[id]; return q ? { id, category: q.category, q: q.q, answer: q.answers[0] } : { id, gone: true }; }), notify: (await this.storage.get('notify')) || [] };
  }

  /** dismiss: clear a question's reports. pull: stop picking it (and clear). restore: pick it again. */
  async moderate(id, action) {
    id = String(id || '');
    if (!this.pool.byId[id] && action !== 'restore') return { error: 'That question doesn’t exist.' };
    const pulled = (await this.storage.get('pulled')) || [];
    if (action === 'dismiss' || action === 'pull') {
      await this.storage.delete('reports:' + id);
      await this.storage.put('reports', ((await this.storage.get('reports')) || []).filter(x => x !== id));
    }
    if (action === 'pull' && !pulled.includes(id)) await this.storage.put('pulled', [id, ...pulled]);
    if (action === 'restore') await this.storage.put('pulled', pulled.filter(x => x !== id));
    if (!['dismiss', 'pull', 'restore'].includes(action)) return { error: 'Unknown action.' };
    return { ok: true };
  }

  /** Report DMs on or off for one moderator (their Discord id comes from the Admin app's own sign-in check). */
  async setNotify(id, on) {
    id = String(id || '');
    if (!/^\d{17,20}$/.test(id)) return { error: 'A Discord id is needed.' };
    const list = ((await this.storage.get('notify')) || []).filter(x => x !== id);
    if (on) list.push(id);
    await this.storage.put('notify', list.slice(0, 5));
    return { ok: true, on: !!on };
  }

  /** The report queue: each reported question with its reports (names only, no Discord ids). */
  async reports() {
    const out = [];
    for (const id of (await this.storage.get('reports')) || []) {
      const q = this.pool.byId[id], list = (await this.storage.get('reports:' + id)) || [];
      if (!q || !list.length) continue;
      out.push({ id, category: q.category, q: q.q, answer: q.answers[0], source: q.source || '', reports: list.map(r => ({ name: r.name, reason: r.reason, note: r.note, at: r.at })) });
    }
    return { reasons: REPORT_REASONS, questions: out };
  }

  /** A player's saved totals (created on first use, and added to the players list for the boards). */
  async profile(player, name) {
    let p = await this.storage.get('p:' + player);
    if (!p) {
      p = { name: name || '', rounds: 0, answered: 0, right: 0, points: 0, best: {} };
      const all = (await this.storage.get('players')) || [];
      if (!all.includes(player)) { all.push(player); await this.storage.put('players', all); }
    }
    if (name) p.name = name;
    return p;
  }

  // Inventory and manual effects commit in the team DO with the current question.
  async relicInventory(player,loot,action){
    const run=async tx=>{
      const key=relicKey(player),r=syncRelics(await tx.get(key),loot,RELIC_IDS.filter(id=>id!=='devourer-seal'));
      if(action){
        if(!['kernel-crown','devourer-hourglass'].includes(action.id)||typeof action.enabled!=='boolean'||!r.seen[action.id])return {error:'Relic is unavailable.'};
        r.equipped[action.id]=action.enabled;
      }
      await tx.put(key,r);
      return {items:publicRelics(r,RELIC_IDS.filter(id=>id!=='devourer-seal'))};
    };
    return this.storage.transaction?this.storage.transaction(run):run(this.storage);
  }
  async freezeDaily(player,day){
    const run=async tx=>{
      const p=await tx.get('p:'+player),d=p?.daily;
      if(!d||d.last!==dayBefore(dayBefore(day))||d.freezeDay===dayBefore(day)||!(d.streak>0))return;
      const key=relicKey(player),r=syncRelics(await tx.get(key),{});
      if(!r.equipped['devourer-hourglass']||!spendRelic(r,'devourer-hourglass','freeze:'+dayBefore(day)))return;
      d.freezeDay=dayBefore(day);await tx.put('p:'+player,p);await tx.put(key,r);
    };
    return this.storage.transaction?this.storage.transaction(run):run(this.storage);
  }
  async activateRelic(player,id,n,item){
    const run=async tx=>{
      const key='round:'+id,round=await tx.get(key);
      if(!round||round.player!==player||!round.enchanted||round.n!==n||round.asked===null||round.retry)return {error:'This enchanted question is no longer available.'};
      if(!ROUND_RELICS.includes(item)||item==='kernel-crown')return {error:'Choose a valid question relic.'};
      if(round.relic){return round.relic.item===item?{round:id,score:round.score,question:this.ask(round)}:{error:'One manual relic per question.'};}
      const invKey=relicKey(player),r=syncRelics(await tx.get(invKey),{});
      if(!(r.charges[item]>0))return {error:'No charge available.'};
      const effect={item,n};
      if(item==='wraith-compass'||item==='wraith-lantern'){
        if(!spendRelic(r,item,id+':'+n+':'+item))return {error:'No charge available.'};
        if(item==='wraith-compass')effect.eliminated=round.order[n].findIndex(x=>x!==0);
      }
      round.relic=effect;round.relicCharges=publicRelics(r,ROUND_RELICS);
      await tx.put(invKey,r);await tx.put(key,round);
      return {round:id,score:round.score,question:this.ask(round)};
    };
    return this.storage.transaction?this.storage.transaction(run):run(this.storage);
  }
  async spendRoundRelic(round,item){
    const run=async tx=>{
      const key=relicKey(round.player),r=syncRelics(await tx.get(key),{});
      if(item==='kernel-crown'&&!r.equipped[item])return false;
      const ok=spendRelic(r,item,round.id+':'+round.n+':'+item);
      if(ok)await tx.put(key,r);
      round.relicCharges=publicRelics(r,ROUND_RELICS);return ok;
    };
    return this.storage.transaction?this.storage.transaction(run):run(this.storage);
  }

  /** What the phone sees of the current question: never which answer is right. Its clock is running. */
  ask(round) {
    const q = this.qAt(round);
    return { n: round.n, of: round.ids.length, category: q.category, categoryName: CATEGORY[q.category].name, ...(Number.isInteger(q.difficulty) && q.difficulty >= 1 && q.difficulty <= 3 ? { difficulty: q.difficulty } : {}), ...(typeof q.version === 'string' && q.version.trim() ? { version: q.version } : {}), ...(round.daily ? { daily: round.daily } : {}), ...(round.duel ? { duel: round.duel } : {}),
      q: q.q, ...(q.code ? { code: q.code } : {}), answers: round.order[round.n].map(i => q.answers[i]),
      ...(round.practice&&!round.enchanted ? { practice: true, ...(round.from==='retention'?{retention:true}:{}), tier: round.tier || 'all', seconds: null, deadline: null, left: null }
        : { seconds: timeFor(q,round), deadline: round.asked + timeFor(q,round) * 1000, left: Math.max(0, round.asked + timeFor(q,round) * 1000 - this.now()) }),
      ...(round.enchanted?{practice:true,enchanted:true,tier:round.tier||'all',relics:round.relicCharges||[],armed:round.relic?.item||null,eliminated:round.relic?.eliminated??null,retry:round.retry?{eliminated:round.retry.choice}:null}:{}),
      combo: round.enchanted?round.relicCombo||0:round.combo || 0 };
  }

  /**
   * An answer to question n: choice is 0–3 (as shown), or null for "time ran out". guess is the
   * "I guessed" box (1 Dec 2026): a right guess still scores in full, but the question goes on the
   * Practice list (like a miss) and off seen:, so it comes back soon instead of counting as known.
   * In Practice, a right guess doesn't clear it from the list. Achievements count it as right.
   */
  async answer(player, roundId, n, choice, guess = false,relicsEnabled=false) {
    const round = await this.storage.get('round:' + String(roundId));
    // Receipts (design review PR 3): the same answer sent again (a lost reply, a retry after reconnecting)
    // gets the same result back, never a second scoring, including for the round's last question.
    if (!round) {
      const last = await this.storage.get('last:' + player);
      if (last && last.round === String(roundId) && last.result.n === n && last.choice === choice) return { ...last.result, repeat: true };
      return { error: 'That round has ended. Start a new one.', gone: true };
    }
    if (round.player !== player) return { error: 'That round has ended. Start a new one.', gone: true };
    if (await this.closedDaily(round)) return DAILY_CLOSED;
    if (await this.closedDuel(round)) return DUEL_CLOSED;
    if (round.last && round.last.result.n === n && n === round.n - 1 && round.last.choice === choice) return { ...round.last.result, more: true, repeat: true };
    if (n !== round.n || round.asked === null) return { error: 'That question was already answered.', n: round.n, score: round.score };
    if (await this.hydrate(round)) await this.storage.put('round:' + round.id, round);   // (a round from before snapshots)
    const q = this.qAt(round);
    const now = this.now(), left = round.practice&&!round.enchanted ? Infinity : round.asked + timeFor(q,round) * 1000 - now;
    const order = round.order[round.n], rightShown = order.indexOf(0);
    const inTime = true, picked = Number.isInteger(choice) && choice >= 0 && choice < 4 ? choice : null;
    if(round.enchanted&&picked!==null&&picked===round.relic?.eliminated)return {error:'Choose a remaining answer.'};
    const item=round.relic?.item,allow=round.enchanted&&relicsEnabled;
    let used=[],retryCorrect;
    if(round.enchanted&&round.retry&&picked===round.retry.choice)return {retry:true,question:this.ask(round),score:round.score,correct:false};
    if(allow&&!round.retry&&item==='hydra-grimoire'&&picked!==null&&picked!==rightShown&&await this.spendRoundRelic(round,item)){
      // Persist the genuine first miss immediately; never reveal the answer before retry.
      round.retry={choice:picked,guess:!!guess};
      await this.missed(player,q.id,true);
      await this.noteRecall(player,q,{now,receipt:round.id+':'+n,correct:false,guess:!!guess});
      const rec=await this.achRecord(player);
      await this.prestigeAnswer(player,q,false);
      round.retry.unseen=noteAnswer(rec,{id:q.id,category:q.category,difficulty:q.difficulty||1,correct:false,scored:false,roundId:round.id,now});
      await this.storage.put('ach:'+player,rec);
      await this.storage.put('round:'+round.id,round);
      return {retry:true,question:this.ask(round),score:round.score,correct:false};
    }
    const firstPicked=round.retry?round.retry.choice:picked;
    const correct=inTime&&firstPicked===rightShown,guessed=round.retry?round.retry.guess:!!guess&&picked!==null;
    if(round.retry){retryCorrect=picked===rightShown;used.push('hydra-grimoire');}
    let points=correct&&!round.practice?pts(timeFor(q,round),Math.max(0,left)):0;
    if(round.enchanted){
      points=correct?100+Math.round(BONUS*Math.max(0,Math.min(1,left/(timeFor(q,round)*1000)))):retryCorrect?100:0;
      if(allow&&!correct&&item==='kernel-heart'&&await this.spendRoundRelic(round,item)){points++;used.push(item);}
      if(allow&&correct&&item==='hydra-staff'&&await this.spendRoundRelic(round,item))used.push(item);
      if(['wraith-compass','wraith-lantern'].includes(item))used.push(item);
      const protectedCombo=allow&&!correct&&round.relicCombo>0&&await this.spendRoundRelic(round,'kernel-crown');
      if(protectedCombo)used.push('kernel-crown');
      round.relicCombo=correct?(round.relicCombo||0)+1:protectedCombo?round.relicCombo:0;
    }
    round.score += points; if (correct) round.right++;
    round.combo = correct ? (round.combo || 0) + 1 : 0; round.bestCombo = Math.max(round.bestCombo || 0, round.combo);
    const spaced=round.practice&&round.from==='retention';
    // Separate recall from exposure and earned progression. Duplicate receipts
    // cannot advance the scheduler twice, including after a lost response.
    if(firstPicked!==null&&!round.retry)await this.noteRecall(player,q,{now,receipt:round.id+':'+n,correct,guess:guessed});
    let unseen=round.retry?.unseen||false;
    if(!spaced&&!round.retry){
      const rec = await this.achRecord(player);
      await this.prestigeAnswer(player, q, correct);
      unseen = noteAnswer(rec, { id: q.id, category: q.category, difficulty: q.difficulty || 1, correct, scored: !round.practice, roundId: round.id, now });
      await this.storage.put('ach:' + player, rec);
    }
    round.answers.push({ id: q.id, correct, points, ...(guessed ? { guess: true } : {}), q: q.q, answer: q.answers[0], picked: firstPicked === null ? null : q.answers[order[firstPicked]],
      explain: q.explain || '', source: q.source || '', category: q.category, difficulty: q.difficulty || 1, unseen,
      ...(typeof q.code === 'string' && q.code.length ? {code:q.code} : {}),
      ...(typeof q.version === 'string' && q.version.trim() ? {version:q.version} : {}) });
    if (!spaced && (round.enchanted || (round.practice ? correct && !guessed : !correct || guessed))) await this.missed(player, q.id, !correct || guessed);
    // Knowledge first (1 Dec 2026): a question you missed, or got right by guessing, comes back in your next rounds.
    if (!round.practice && (!correct || guessed)) await this.unsee(player, q.id);
    const shown = this.ask(round);   // the question as it was on their screen, for feedback after a reload
    const result = { n, id: q.id, correct,...(round.enchanted?{enchanted:true,relicUsed:used,firstPicked,...(round.retry?{retryCorrect}:{}),relicCombo:round.relicCombo||0}:{}), ...(guessed ? { guess: true } : {}), late: !inTime, right: rightShown, points, score: round.score, combo: round.combo, explain: q.explain || '', source: q.source || '', ...(q.version ? { version: q.version } : {}), ...((correct||(round.daily&&n+1===round.ids.length))?{encounterEvent:{kind:'answer',at:now,question:q.id,difficulty:q.difficulty||1,correct,guess:guessed,recall:spaced,...(used.includes('hydra-staff')?{relicDouble:true}:{}),dailyComplete:!!round.daily&&n+1===round.ids.length,day:round.daily||null}}:{}) };
    round.n++;
    if(round.enchanted){delete round.relic;delete round.retry;}
    if (round.daily) {   // the daily board shows scores as they're played
      const scores = (await this.storage.get('dscore:' + round.daily)) || {};
      scores[player] = { ...(scores[player] || {}), name: round.name, score: round.score, right: round.right, n: round.n, done: round.n >= round.ids.length, at: this.now() };
      await this.storage.put('dscore:' + round.daily, scores);
    }
    if (round.duel) await this.duelProgress(round, correct, points);   // the duel keeps the running score (and may be decided)
    if (round.n < round.ids.length) {
      // The next question isn't sent, and its clock doesn't start, until they tap Next (ready):
      // reading the explanation never costs them time, and nobody sees a question early.
      round.asked = null;
      round.last = { question: shown, result, choice };
      await this.storage.put('round:' + round.id, round);
      return { ...result, more: true };
    }
    const done = await this.finish(round);
    // The finished round's result is kept (the latest one per player) before the round goes, so a reload or a
    // lost reply still shows the results and the review.
    await this.storage.put('last:' + player, { round: round.id, at: this.now(), question: shown, result: { ...result, done }, choice });
    await this.storage.delete('round:' + round.id);
    await this.storage.delete('open:' + player);
    return { ...result, done };
  }

  /** The end of a round: totals, personal best, the category record, and (for the daily) today's rank. */
  async finish(round) {
    const review = round.answers.map(a => {
      // Do not backfill an older answer from a possibly rehydrated question
      // snapshot or live bank: only use the metadata saved when it was answered.
      const {code,version} = a;
      return { id: a.id, q: a.q, answer: a.answer, picked: a.picked === undefined ? null : a.picked, correct: a.correct, points: a.points || 0, ...(a.guess ? { guess: true } : {}),
        explain: a.explain || '', source: a.source || '', category: a.category || null,
        ...(typeof code === 'string' && code.length ? {code} : {}),
        ...(typeof version === 'string' && version.trim() ? {version} : {}) };
    });
    const achievements = round.practice&&round.from==='retention' ? [] : await this.achieveRound(round);
    if (round.practice) {
      const missed = ((await this.storage.get('miss:' + round.player)) || []).length;
      return { achievements, practice: true, ...(round.enchanted?{enchanted:true,enchantedScore:round.score}:{}), from: round.from, tier: round.tier || 'all', score: 0, right: round.right, of: round.ids.length, category: 'practice',
        categoryName: round.from === 'retention' ? 'Knowledge review' : round.from === 'review' ? 'Practice: recent review' : round.from === 'missed' ? 'Practice: your misses' : 'Practice: ' + (round.from === 'mixed' ? 'Mixed' : CATEGORY[round.from].name),
        bestCombo: round.bestCombo || 0, missed, recap: review, reviewRound: round.id };
    }
    if (round.duel) {   // duels keep their own record: no topic best, record or Overall
      const d = await this.storage.get('duel:' + round.duel);
      return { achievements, duel: d ? this.duelView(d, round.player) : null, score: round.score, right: round.right, of: round.ids.length, category: 'duel',
        categoryName: d ? 'Duel with ' + (d.from.id === round.player ? d.to.name : d.from.name) : 'Duel', bestCombo: round.bestCombo || 0, recap: review, reviewRound: round.id };
    }
    const key = 'p:' + round.player;
    const p = await this.profile(round.player, round.name);
    p.rounds++; p.answered += round.ids.length; p.right += round.right; p.points += round.score;
    const was = p.best[round.category];
    const best = !was || round.score > was.score;
    if (best) p.best[round.category] = { score: round.score, right: round.right, at: this.now() };
    await this.storage.put(key, p);
    const name = round.category === 'mixed' ? 'Mixed' : round.category === 'daily' ? 'Daily challenge' : CATEGORY[round.category].name;
    const out = { achievements, score: round.score, right: round.right, of: round.ids.length, category: round.category, categoryName: name,
      best, previousBest: was ? was.score : null, bestCombo: round.bestCombo || 0, recap: review, reviewRound: round.id };
    if (round.daily) {
      const board = await this.dailyBoard(round.daily);
      const me = board.find(r => r.id === round.player);
      out.daily = { rank: me ? me.rank : null, of: board.length, streak: p.daily ? p.daily.streak : 1 };
    } else {
      // A category record: the best single round anyone has played in it. Beating someone's record is announced.
      const records = (await this.storage.get('records')) || {};
      const rec = records[round.category];
      if (!rec || round.score > rec.score) {
        records[round.category] = { player: round.player, name: p.name, score: round.score, at: this.now() };
        await this.storage.put('records', records);
        out.record = true;
        if (rec && round.score > 0) {
          try { await this.announce(`🏆 **${clean(p.name)}** set a new RootTrainer record in **${name}**: ${round.score.toLocaleString('en-US')} points` +
            `${rec.player === round.player ? ' (beating their own ' : ` (beating ${clean(rec.name)}’s `}${rec.score.toLocaleString('en-US')}).`); } catch { /* the post is extra */ }
        }
      }
    }
    return out;
  }

  /* ---------- achievements (30 Nov 2026, see achievements.js) ---------- */

  /**
   * A player's achievement record. The first time, it's filled in only from records that prove it:
   * rounds finished, perfect 10/10 rounds (a personal best of 10 right), finished daily challenges and
   * their scores, and which questions they've already seen or missed. Distinct right answers start
   * counting now; nothing is invented. What that earns is granted quietly (no Discord post).
   */
  async achRecord(player) {
    const have = await this.storage.get('ach:' + player);
    if (have) return have;
    const now = this.now(), rec = blankRecord(now);
    const p = await this.storage.get('p:' + player);
    if (p) {
      rec.c.rounds = p.rounds || 0;
      for (const [cat, b] of Object.entries(p.best || {})) {
        if (b && b.right >= ROUND) {
          rec.c.bestPerfect = ROUND; rec.c.bestStreak = Math.max(rec.c.bestStreak, ROUND);
          if (SIX.includes(cat) && !rec.c.perfectCats.includes(cat)) rec.c.perfectCats.push(cat);
        }
      }
    }
    for (const id of (await this.storage.get('seen:' + player)) || []) {
      const q = this.pool.byId[id];
      if (q && !rec.q[id]) rec.q[id] = { c: q.category, d: q.difficulty || 1, s: 0 };
    }
    for (const id of (await this.storage.get('miss:' + player)) || []) {
      const q = this.pool.byId[id];
      if (!q) continue;
      const e = rec.q[id] || (rec.q[id] = { c: q.category, d: q.difficulty || 1, s: 0 });
      e.m = 1; e.mr = 'before'; e.lr = now;   // when they last saw the answer isn't known, so the clock starts now
    }
    if (typeof this.storage.list === 'function') {
      for (const [key, scores] of await this.storage.list({ prefix: 'dscore:' })) {
        const s = scores && scores[player], day = key.slice(7);
        if (!s || !s.done) continue;
        rec.daily.dates.push(day);
        if (s.right >= ROUND) rec.daily.perfect.push(day);
        if (s.right / ROUND >= 0.8) rec.daily.accurate.push(day);
      }
    }
    rec.backfilled = true;
    award(rec, this.liveDefs, now);
    await this.storage.put('ach:' + player, rec);
    return rec;
  }

  /** The end of a round for achievements: counters, then any newly earned. Gold and mythic are posted, once per round. */
  async achieveRound(round) {
    const rec = await this.achRecord(round.player), now = this.now();
    const answers = round.answers.map(a => ({ id: a.id, category: a.category, difficulty: a.difficulty || (this.pool.byId[a.id] || {}).difficulty || 1, correct: a.correct, unseen: !!a.unseen }));
    noteRound(rec, { kind: round.practice ? 'practice' : round.daily ? 'daily' : 'scored', answers, day: round.daily });
    const fresh = award(rec, this.liveDefs, now);
    await this.storage.put('ach:' + round.player, rec);
    const big = fresh.filter(d => ANNOUNCE.has(d.rarity));
    if (big.length) {
      const list = big.map(d => `**${d.name}** (${d.rarity === 'mythic' ? 'Platinum' : 'Gold'})`);
      try { await this.announce(`🏅 **${clean(round.name)}** earned ${big.length > 1 ? 'RootTrainer achievements' : 'a RootTrainer achievement'}: ${names(list)}. ${big.length === 1 ? big[0].description : ''}`.trim()); } catch { /* the post is extra */ }
    }
    return fresh.map(d => shown(d, rec));
  }

  /**
   * A player's achievements page: every live definition with progress, plus any earned ones that are now
   * hidden, and how many more are waiting on modes that aren't built yet. No internal metric names.
   */
  async achievements(player) {
    const rec = await this.achRecord(player);
    const fresh = award(rec, this.liveDefs, this.now());
    if (fresh.length) await this.storage.put('ach:' + player, rec);
    const liveIds = new Set(this.liveDefs.map(d => d.id));
    // Earned ones that can't be earned any more stay yours, marked retired (the Hall of Achievements).
    const list = this.liveDefs.map(d => shown(d, rec)).concat(Object.keys(rec.earned).filter(id => !liveIds.has(id) && BY_ID[id]).map(id => ({ ...shown(BY_ID[id], rec), retired: true })));
    // How many of the group have each one (by: n), so the Hall can say "Earned by 2 of 9". Counts only, no names.
    const everyone = (await this.storage.get('players')) || [], by = {};
    for (const id of everyone) { const r = id === player ? rec : await this.storage.get('ach:' + id); if (r && r.earned) for (const k of Object.keys(r.earned)) by[k] = (by[k] || 0) + 1; }
    for (const x of list) x.by = by[x.id] || 0;
    const waiting = {};
    for (const d of DEFS) if (!liveIds.has(d.id) && !rec.earned[d.id]) { const why = blocked(d, this.pool) || 'other'; const key = why === 'mode' ? d.requiresMode : why; waiting[key] = (waiting[key] || 0) + 1; }
    return { points: pointsOf(rec.earned), possible: this.liveDefs.reduce((t, d) => t + POINTS[d.rarity], 0), earned: Object.keys(rec.earned).length, of: this.liveDefs.length,
      list, waiting, since: rec.since, players: Math.max(everyone.length, 1) };
  }

  /** Achievement points for several players at once (for the boards). */
  async achPoints(ids) {
    const out = {};
    for (const id of ids) { const r = await this.storage.get('ach:' + id); out[id] = r ? pointsOf(r.earned) : 0; }
    return out;
  }

  /** The achievements board: everyone with points, most first. */
  async achievementBoard() {
    const rows = [];
    for (const id of (await this.storage.get('players')) || []) {
      const r = await this.storage.get('ach:' + id), p = await this.storage.get('p:' + id);
      if (r && Object.keys(r.earned).length) rows.push({ id, name: (p && p.name) || 'Someone', points: pointsOf(r.earned), count: Object.keys(r.earned).length });
    }
    return Hub.ranked(rows, 'points');
  }

  /* ---------- leaderboards (NEX-198) ---------- */

  async everyone() {
    const ids = (await this.storage.get('players')) || [], out = [];
    for (const id of ids) { const p = await this.storage.get('p:' + id); if (p) out.push({ id, ...p }); }
    return out;
  }
  static ranked(rows, key) {
    rows.sort((a, b) => b[key] - a[key] || (a.at || 0) - (b.at || 0) || String(a.name).localeCompare(String(b.name)));
    let rank = 0, last = null;
    return rows.map((r, i) => { if (r[key] !== last) { rank = i + 1; last = r[key]; } return { ...r, rank }; });
  }

  /** One category's board: everyone's best single round in it (Mixed included). */
  async categoryBoard(category) {
    const rows = (await this.everyone()).filter(p => p.best && p.best[category]).map(p => ({ id: p.id, name: p.name, score: p.best[category].score, right: p.best[category].right, at: p.best[category].at }));
    return Hub.ranked(rows, 'score');
  }

  /** Overall: the sum of each player's best round in each category (not Mixed or the daily). */
  async overallBoard() {
    const rows = (await this.everyone()).map(p => {
      const cats = CATEGORIES.filter(c => p.best && p.best[c.id]);
      return { id: p.id, name: p.name, score: cats.reduce((t, c) => t + p.best[c.id].score, 0), categories: cats.length, rounds: p.rounds };
    }).filter(r => r.categories > 0);
    return Hub.ranked(rows, 'score');
  }

  /** A day's challenge board: everyone who started it, by score (finished or not). */
  async dailyBoard(day) {
    const scores = (await this.storage.get('dscore:' + day)) || {};
    return Hub.ranked(Object.entries(scores).map(([id, s]) => ({ id, name: s.name, score: s.score, right: s.right, n: s.n, done: !!s.done, at: s.at })), 'score');
  }

  /** Monday through Sunday, Eastern dates, completed daily challenges only. */
  async weeklyBoard(day) {
    const date=new Date(day+'T12:00:00Z');
    const offset=(date.getUTCDay()+6)%7;
    let first=day;
    for(let i=0;i<offset;i++)first=dayBefore(first);
    const totals=new Map();
    for(let d=day;;d=dayBefore(d)){
      for(const r of await this.dailyBoard(d)){
        if(!r.done)continue;
        const p=totals.get(r.id)||{id:r.id,name:r.name,score:0,days:0};
        p.score+=r.score;p.days++;totals.set(r.id,p);
      }
      if(d===first)break;
    }
    return {start:first,rows:Hub.ranked([...totals.values()],'score')};
  }

  /** Every board at once (the page's Leaderboards), each row marked when it's `me`. Discord ids stay here. */
  // Compatibility endpoint: independent of every member's activity.
  async teamProgress() { return privateTeamProgress(); }

  async boards(me) {
    const ach = await this.achPoints((await this.storage.get('players')) || []);
    const badges = {};
    for (const id of (await this.storage.get('players')) || []) {
      const rec = await this.storage.get('prestige:' + id);
      if (rec) badges[id] = { total: Object.values(rec.categories).reduce((n,c) => n+c.rank, 0), equipped: rec.equipped || null };
    }
    const strip = rows => rows.map(({ id, ...r }) => ({ ...r, ach: ach[id] || 0, you: id === me, ...(badges[id] ? { prestige: badges[id] } : {}) }));
    const today = easternDay(this.now()), yesterday = dayBefore(today);
    const records = (await this.storage.get('records')) || {};
    const cats = {};
    for (const c of [{ id: 'mixed' }, ...CATEGORIES]) cats[c.id] = strip(await this.categoryBoard(c.id));
    const week=await this.weeklyBoard(today);
    return { today, yesterday, weeklyStart:week.start, weekly:strip(week.rows), daily: strip(await this.dailyBoard(today)), dailyYesterday: strip(await this.dailyBoard(yesterday)),
      overall: strip(await this.overallBoard()), categories: cats, achievements: strip(await this.achievementBoard()),
      records: Object.fromEntries(Object.entries(records).map(([k, r]) => [k, { name: r.name, score: r.score, you: r.player === me }])) };
  }

  /**
   * Settles finished daily challenges (no cron: the Worker calls this on the first request of each Eastern day).
   * Every unsettled day back to the last settled one is handled, up to SETTLE_DAYS, so a quiet weekend or a
   * holiday with no visits still credits each day's winner.
   */
  async morning() {
    const today = easternDay(this.now()), days = [];
    for (let d = dayBefore(today), i = 0; i < SETTLE_DAYS; i++, d = dayBefore(d)) { if (await this.storage.get('posted:' + d)) break; days.unshift(d); }
    if (!days.length) return { already: true };
    let out;
    for (const d of days) out = await this.settleDay(d);
    return out;
  }

  /** One day's result: daily wins counted once (final:), then the announcement (posted:). */
  async settleDay(day) {
    const board = (await this.dailyBoard(day)).filter(r => r.done || r.n > 0);
    if (!board.length) { await this.storage.put('posted:' + day, true); return { none: true }; }
    const top = board[0];
    const winners = board.filter(r => r.rank === 1);
    // Wins are counted once (final:), even if the post itself has to be tried again later in the morning.
    if (!(await this.storage.get('final:' + day))) for (const w of winners) {   // daily wins, for the page
      const p = await this.storage.get('p:' + w.id);
      if (p) { p.daily = p.daily || { played: 0, streak: 0, best: 0, last: null, wins: 0 }; p.daily.wins = (p.daily.wins || 0) + 1; await this.storage.put('p:' + w.id, p); }
    }
    const medal = ['🥇', '🥈', '🥉'];
    const lines = board.slice(0, 3).map(r => `${medal[r.rank - 1] || '·'} **${clean(r.name)}** ${r.score.toLocaleString('en-US')} (${r.right}/10)`);
    const text = `🧠 **Yesterday’s RootTrainer daily challenge:** ${winners.length > 1 ? 'a tie between ' + names(winners.map(w => '**' + clean(w.name) + '**')) : '**' + clean(top.name) + '** won'} ` +
      `with ${top.score.toLocaleString('en-US')} points. ${board.length} played.\n${lines.join('\n')}\nToday’s challenge is up in RootTrainer.`;
    await this.storage.put('final:' + day, true);
    let sent = false;
    try { sent = (await this.announce(text)) !== false; } catch { sent = false; }
    if (!sent) return { posted: false, retry: true, text };   // the second cron tries again
    await this.storage.put('posted:' + day, true);
    return { posted: true, text };
  }

  /** A player's totals, personal bests, and today's challenge (played? score, rank, streak). */
  // Private dashboard: read only the caller's records, with no peer lookup,
  // lazy award grants, Prestige claims, score mutations or exposure backfill.
  async personalProgress(player,includeRetention=false) {
    const [p,ach,prestige,pulled]=await Promise.all([
      this.storage.get('p:'+player),this.storage.get('ach:'+player),
      this.prestigeLoad(this.storage,player),this.pulled()
    ]);
    const entries=ach?.q||{}, topics=[];
    for(const [id,ids] of Object.entries(this.pool.byCategory)){
      const active=ids.filter(q=>!pulled.has(q));
      if(!active.length)continue;
      let seen=0,right=0,first=0;
      for(const q of active){
        const e=entries[q];if(!e)continue;
        seen++;if(e.ok)right++;if(e.f)first++;
      }
      topics.push({id,name:CATEGORY[id]?.name||id,of:active.length,seen,right,first});
    }
    const total=topics.reduce((sum,t)=>({of:sum.of+t.of,seen:sum.seen+t.seen,right:sum.right+t.right,first:sum.first+t.first}),{of:0,seen:0,right:0,first:0});
    const liveIds=new Set(this.liveDefs.map(d=>d.id));
    // Existing earned records only, including retired awards. Do not run
    // award() on a dashboard visit and never return peer counts or identities.
    const earned=Object.entries(ach?.earned||{}).filter(([id,at])=>Object.hasOwn(BY_ID,id)&&Number.isFinite(at)&&at>0)
      .map(([id,at])=>{
        const d=BY_ID[id];
        return {id,name:d.name,description:d.description,rarity:d.rarity,earned:at,retired:!liveIds.has(id)};
      }).sort((a,b)=>b.earned-a.earned||(a.id<b.id?-1:a.id>b.id?1:0));
    const ranks=Object.entries(prestige?.categories||{}).filter(([id,c])=>Object.hasOwn(CATEGORY,id)&&Number.isSafeInteger(c?.rank)&&c.rank>0)
      .map(([id,c])=>({id,name:CATEGORY[id].name,rank:c.rank})).sort((a,b)=>b.rank-a.rank||(a.id<b.id?-1:a.id>b.id?1:0));
    const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
    const answered=count(p?.answered),correct=Math.min(answered,count(p?.right));
    return {scored:{rounds:count(p?.rounds),answered,correct,points:count(p?.points)},coverage:{...total,topics},
      achievements:{count:earned.length,recent:earned.slice(0,5)},
      ...(ranks.length?{prestige:{total:ranks.reduce((sum,r)=>sum+r.rank,0),ranks}}:{}),
      ...(includeRetention?{retention:await this.retention(player)}:{})};
  }

  async me(player,includeRetention=false,relicsEnabled=false) {
    if(relicsEnabled)await this.freezeDaily(player,easternDay(this.now()));
    const p = (await this.storage.get('p:' + player)) || { rounds: 0, answered: 0, right: 0, points: 0, best: {} };
    const open = await this.storage.get('open:' + player);
    const today = easternDay(this.now()), board = await this.dailyBoard(today), mine = board.find(r => r.id === player);
    const d = p.daily || { played: 0, streak: 0, best: 0, last: null, wins: 0 };
    const streak = d.last === today || d.last === dayBefore(today) || (d.freezeDay===dayBefore(today)&&d.last===dayBefore(dayBefore(today))) ? d.streak : 0;   // a missed day breaks it
    const ready = !!(await this.storage.get('daily:' + today)) || Object.values(this.pool.byCategory).flat().length >= ROUND;
    const missed = ((await this.storage.get('miss:' + player)) || []).filter(id => this.pool.byId[id]).length;
    return { rounds: p.rounds, answered: p.answered, right: p.right, points: p.points, best: p.best, open: open || null, missed,
      daily: { today, ready, played: !!mine, done: mine ? mine.done : false, score: mine ? mine.score : null, right: mine ? mine.right : null, rank: mine ? mine.rank : null, of: board.length,
        streak, ...(d.freezeDay===dayBefore(today)?{freezeDay:d.freezeDay}:{}), bestStreak: d.best || 0, wins: d.wins || 0 },
      duels: await this.duelSummary(player), coverage: await this.coverage(player), prestige: await this.prestige(player), ...(includeRetention?{retention:await this.retention(player)}:{}) };
  }

  /**
   * Topic coverage (TR-14), from the answers the achievements already record: for each topic, how many of
   * its questions you've seen, got right (in a scored round) and got right first time. Only questions still
   * in the bank count, so it can't pass 100% when questions are retired.
   */
  async coverage(player) {
    const rec = await this.storage.get('ach:' + player), q = (rec && rec.q) || {}, out = {};
    for (const [cat, ids] of Object.entries(this.pool.byCategory)) {
      if (!ids.length) continue;
      let seen = 0, right = 0, first = 0;
      for (const id of ids) { const e = q[id]; if (!e) continue; seen++; if (e.ok) right++; if (e.f) first++; }
      out[cat] = { of: ids.length, seen, right, first };
    }
    return out;
  }

  /** For the home page: duels waiting on you, on them, and your won–lost. */
  async duelSummary(player) {
    const views = (await this.myDuels(player)).map(x => this.duelView(x, player)), p = (await this.storage.get('p:' + player)) || {};
    return { yourTurn: views.filter(v => v.canPlay && !v.mine.started).length + views.filter(v => v.canPlay && v.mine.started).length,
      waiting: views.filter(v => v.status === 'open' && v.mine.done).length, record: p.duelRecord || { w: 0, l: 0, t: 0 } };
  }

  /** The next question, after Next: its clock starts now (or keeps running if it already started). */
  async ready(player, roundId) {
    const round = await this.storage.get('round:' + String(roundId));
    if (!round || round.player !== player) return { error: 'That round has ended. Start a new one.', gone: true };
    if (await this.closedDaily(round)) return DAILY_CLOSED;
    if (await this.closedDuel(round)) return DUEL_CLOSED;
    const fresh = await this.hydrate(round);   // (a round from before snapshots)
    if (round.asked === null || fresh) { if (round.asked === null) round.asked = this.now(); await this.storage.put('round:' + round.id, round); }
    return { round: round.id, score: round.score, question: this.ask(round) };
  }

  /**
   * Deletes a player's game data from this team (account deletion or the admin removing a member).
   * Personal records go; shared history (daily boards, duels, records, reports) keeps its numbers but
   * loses the name, so other players' rankings and duel results don't change under them.
   */
  async forget(player) {
    player = String(player || '');
    if (!/^\d{17,20}$/.test(player)) return { error: 'Player id required.' };
    const GONE = 'Former player';
    const open = await this.storage.get('open:' + player);
    if (open) await this.storage.delete('round:' + open);
    for (const k of ['p:', 'ach:', 'prestige:', 'seen:', 'miss:', 'open:', 'last:', 'duels:', 'duel-pref:', 'duel-sent:', 'relics:']) await this.storage.delete(k + player);
    if (typeof this.storage.list === 'function') {
      for (const prefix of ['day:' + player + ':', 'duelDms:' + player + ':', 'recall:' + player + ':', 'duel-pair:' + player + ':', 'duel-last:' + player + ':']) {
        const keys = [...(await this.storage.list({ prefix })).keys()];
        for (let i = 0; i < keys.length; i += 128) await this.storage.delete(keys.slice(i, i + 128));
      }
      for(const prefix of ['duel-pair:','duel-last:'])for(const k of (await this.storage.list({prefix})).keys())if(k.endsWith(':'+player))await this.storage.delete(k);
      for (const [k, scores] of await this.storage.list({ prefix: 'dscore:' })) {
        if (scores && scores[player]) { scores[player] = { ...scores[player], name: GONE }; await this.storage.put(k, scores); }
      }
      for (const [k, d] of await this.storage.list({ prefix: 'duel:' })) {
        if (!d || ![d.from.id, d.to.id].includes(player)) continue;
        for (const side of [d.from, d.to]) if (side.id === player) side.name = GONE;
        if (d.status === 'open') { d.status = 'expired'; d.ended = this.now(); }
        await this.storage.put(k, d);
      }
      for (const [k, list] of await this.storage.list({ prefix: 'reports:' })) {
        if (Array.isArray(list) && list.some(r => r.player === player)) await this.storage.put(k, list.map(r => r.player === player ? { ...r, player: 'gone', name: GONE } : r));
      }
    }
    const records = (await this.storage.get('records')) || {};
    let changed = false;
    for (const r of Object.values(records)) if (r.player === player) { r.player = 'gone'; r.name = GONE; changed = true; }
    if (changed) await this.storage.put('records', records);
    const players = (await this.storage.get('players')) || [];
    if (players.includes(player)) await this.storage.put('players', players.filter(x => x !== player));
    return { ok: true };
  }

  /** The latest finished round's results and review (after a reload), or none. */
  async lastResult(player) {
    const last = await this.storage.get('last:' + player);
    return last ? { round: last.round, at: last.at, ...(last.result.encounterEvent?{encounterEvent:last.result.encounterEvent}:{}), done: last.result.done ? { ...last.result.done, reviewRound: last.round } : last.result.done } : { none: true };
  }

  /** An open round (after a reload): where it stands. Its current question comes from ready(). */
  async resume(player) {
    const id = await this.storage.get('open:' + player);
    const round = id && await this.storage.get('round:' + id);
    if (!round) return { none: true };
    if (await this.closedDaily(round) || await this.closedDuel(round)) return { none: true, closed: true };
    // Between questions (feedback showing, Next not tapped yet): the last answer's feedback comes back too.
    if (round.asked === null && round.last) return { round: round.id, category: round.category, practice: !!round.practice, ...(round.practice ? { tier: round.tier || 'all', from: round.from } : {}), total: round.ids.length, n: round.n, score: round.score, started: false, feedback: round.last };
    return { round: round.id, category: round.category, practice: !!round.practice, ...(round.practice ? { tier: round.tier || 'all', from: round.from } : {}), total: round.ids.length, n: round.n, score: round.score, started: round.asked !== null };
  }
}

Object.assign(Hub.prototype, duelMethods);   // duels.js (NEX-199)
