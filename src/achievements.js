/*
 * RootTrainer achievements: Nexus Trivia's 120 definitions (30 Nov 2026), with the Magic categories' own
 * achievements replaced by four for each Work Trivia category and the Magic-flavoured names changed (112 in
 * src/achievements.json). Set up like Dandân's: earned and shown on the round's
 * result, listed on a profile tab, points beside names on the boards, and gold and mythic achievements
 * posted to Discord if a webhook is set (one post per round, never one per achievement).
 *
 * A definition is live only when all three hold:
 *   1. its mode exists (scored rounds and the daily challenge are 'core'; 'daily'; 'practice'). Duel,
 *      Survival and Party aren't built yet, so their 37 achievements stay hidden;
 *   2. its metric has an evaluator here (every metric for the live modes does);
 *   3. it can be reached: rounds are 10 questions of mixed difficulty, so "a perfect round of 20" or
 *      "a perfect round of all-hard questions" can't happen yet; and a "N questions in a category"
 *      threshold needs at least N reviewed questions there.
 * So the live set grows by itself as modes and questions are added. Earned achievements are never taken
 * away, even if the definition is later hidden.
 *
 * What's counted (hub.js calls these): every answer (noteAnswer) and every finished round (noteRound).
 * Only answers the server accepted, in rounds the player finished, count toward round achievements;
 * "distinct" counts use stable question ids; Practice never counts toward scores or perfect rounds.
 * Per player, under ach:<player>:
 *   q[questionId] = { c: category, d: difficulty, s: first seen, ok: first scored right answer,
 *                     f: 1 if their very first attempt was right (scored), m: 1 once ever missed,
 *                     mr: the round it was last missed in, lr: when its answer was last revealed,
 *                     rd: redeemed (right in a later scored round after a miss), d7/d30: right 7/30+ days
 *                     after the answer was last revealed, having been missed before, pc: right in Practice }
 *   c = round counters (see blank()), daily = { dates, perfect, accurate, hard }, earned = { id: time }.
 */
import DEFS from './achievements.json' with { type: 'json' };
import { CATEGORIES } from './questions.js';

export { DEFS };
export const POINTS = { bronze: 5, silver: 10, gold: 25, mythic: 50 };
export const ANNOUNCE = new Set(['gold', 'mythic']);
/**
 * The core categories (flagged core in questions.js: the four Linux and Ansible banks). The "every core category"
 * achievements count these. A new bank joins once it has its own mastery tiers and enough questions to reach them;
 * otherwise those achievements would become unreachable. (Named SIX in Nexus Trivia, where there were six.)
 */
export const SIX = CATEGORIES.filter(c => c.core).map(c => c.id);
export const LIVE_MODES = new Set(['core', 'daily', 'practice', 'duel']);   // duels from 1 Dec 2026
export const ROUND_SIZE = 10;
const DAY_MS = 864e5;

export const blank = () => ({
  rounds: 0, bestPerfect: 0, bestStreak: 0, perfectHard: 0, hiAcc: 0, perfectCats: [], perfectDiff: {}, unseenMax: 0,
  perfectUnseenMax: 0, perfectUnseenRounds: 0, perfectAllSix: 0, balanced: 0, practiceRounds: 0
});
export const blankRecord = now => ({ v: 1, since: now, q: {}, c: blank(), daily: { dates: [], perfect: [], accurate: [], hard: [] }, earned: {}, backfilled: false });

/* ---------- what happened ---------- */

/**
 * One accepted answer. `scored` is false in Practice. `roundId` tells a later round from this one.
 * Returns whether the question was unseen before this answer (for the round's "unseen" achievements).
 */
export function noteAnswer(rec, { id, category, difficulty, correct, scored, roundId, now }) {
  let e = rec.q[id];
  const unseen = !e;
  if (!e) e = rec.q[id] = { c: category, d: difficulty || 1, s: now };
  if (correct) {
    if (scored) {
      if (!e.ok) e.ok = now;
      if (unseen) e.f = 1;
      if (e.m && e.mr !== roundId && !e.rd) e.rd = now;
    } else e.pc = 1;
    // Remembered after a gap: missed at some point, and right at least 7 (or 30) days after last seeing the answer.
    if (e.m && e.lr !== undefined && e.mr !== roundId) {
      if (now - e.lr >= 7 * DAY_MS) e.d7 = 1;
      if (now - e.lr >= 30 * DAY_MS) e.d30 = 1;
    }
  } else {
    // A miss anywhere (Practice too) makes a later right answer a redemption.
    e.m = 1; e.mr = roundId;
  }
  e.lr = now;   // every answer shows the right one
  return unseen;
}

/**
 * One finished round. answers: [{ id, category, difficulty, correct, unseen }]. kind: 'scored', 'daily' or
 * 'practice'. day: the daily challenge's date.
 */
export function noteRound(rec, { kind, answers, day }) {
  const c = rec.c, n = answers.length, right = answers.filter(a => a.correct).length;
  if (kind === 'practice') { if (n >= 5) c.practiceRounds++; return; }
  const perfect = n > 0 && right === n;
  let streak = 0, best = 0;
  for (const a of answers) { streak = a.correct ? streak + 1 : 0; best = Math.max(best, streak); }
  c.rounds++;
  c.bestStreak = Math.max(c.bestStreak, best);
  if (n >= 10 && right / n >= 0.9) c.hiAcc++;
  const hardRight = answers.filter(a => a.correct && a.difficulty === 3).length;
  const sixRight = new Set(answers.filter(a => a.correct && SIX.includes(a.category)).map(a => a.category));
  if (hardRight >= 1 && sixRight.size === SIX.length) c.balanced++;
  const unseenRight = answers.filter(a => a.correct && a.unseen).length;
  c.unseenMax = Math.max(c.unseenMax, unseenRight);
  if (perfect) {
    c.bestPerfect = Math.max(c.bestPerfect, n);
    c.perfectHard = Math.max(c.perfectHard, hardRight);
    const cats = new Set(answers.map(a => a.category)), diffs = new Set(answers.map(a => a.difficulty));
    if (n >= 10 && cats.size === 1 && SIX.includes(answers[0].category) && kind === 'scored' && !c.perfectCats.includes(answers[0].category)) c.perfectCats.push(answers[0].category);
    if (diffs.size === 1) { const d = answers[0].difficulty; c.perfectDiff[d] = Math.max(c.perfectDiff[d] || 0, n); }
    if (SIX.every(x => cats.has(x))) c.perfectAllSix++;
    if (answers.every(a => a.unseen)) { c.perfectUnseenMax = Math.max(c.perfectUnseenMax, n); if (n >= 10) c.perfectUnseenRounds++; }
  }
  if (kind === 'daily' && day) {
    const d = rec.daily, add = (list, x) => { if (!list.includes(x)) list.push(x); };
    add(d.dates, day);
    if (perfect) add(d.perfect, day);
    if (n && right / n >= 0.8) add(d.accurate, day);
    for (const a of answers) if (a.correct && a.difficulty === 3) add(d.hard, a.id);
  }
}

/* ---------- the numbers each metric reads ---------- */

/* ---------- duels (1 Dec 2026) ---------- */

export const blankDuel = () => ({ completed: 0, won: 0, tied: 0, received: 0, opp: {}, rematchWins: 0, comebacks: 0, perfect: 0, narrow: 0, sweeps: 0,
  streak: [], bestDistinctStreak: 0, coreWon: [], hardWins: 0, even: 0 });

/**
 * One resolved duel, from this player's side. r = { opponent, outcome: 'won' | 'lost' | 'tied', received, category, n,
 * myRight, oppRight, myBase, oppBase, hardRight, trailedBy (the most correct answers they were behind at the same
 * question), bothAccurate, rematchAfterLoss }.
 */
export function noteDuel(rec, r) {
  const d = rec.duel || (rec.duel = blankDuel());
  const won = r.outcome === 'won';
  d.completed++;
  if (won) d.won++;
  if (r.outcome === 'tied') d.tied++;
  if (r.received) d.received++;
  const o = d.opp[r.opponent] || (d.opp[r.opponent] = { n: 0, w: 0, l: 0 });
  o.n++; if (won) o.w++; if (r.outcome === 'lost') o.l++;
  if (won && r.rematchAfterLoss) d.rematchWins++;
  if (won && r.trailedBy >= 3) d.comebacks++;
  if (won && r.n >= 10 && r.myRight === r.n) d.perfect++;
  if (won && r.myRight - r.oppRight === 1 && r.myBase > r.oppBase) d.narrow++;
  if (won && r.n >= 10 && r.myRight - r.oppRight >= 5) d.sweeps++;
  if (won && r.n >= 10 && SIX.includes(r.category) && !d.coreWon.includes(r.category)) d.coreWon.push(r.category);
  if (won && r.hardRight >= 5) d.hardWins++;
  if (r.n >= 10 && r.bothAccurate) d.even++;
  // Wins in a row against different opponents (a loss or a tie ends the run; a repeat opponent restarts it from them).
  if (!won) d.streak = [];
  else { const i = d.streak.indexOf(r.opponent); d.streak = i >= 0 ? d.streak.slice(i + 1) : d.streak; d.streak.push(r.opponent); }
  d.bestDistinctStreak = Math.max(d.bestDistinctStreak, d.streak.length);
}
const duelOf = rec => rec.duel || blankDuel();

const qs = rec => Object.values(rec.q);
const count = (rec, test) => qs(rec).filter(test).length;
const perSix = (rec, test) => Math.min(...SIX.map(cat => count(rec, e => e.c === cat && test(e))));
const sorted = list => list.slice().sort();
const dayNum = day => Math.round(Date.parse(day + 'T12:00:00Z') / DAY_MS);
function longestRun(days) {
  let best = 0, run = 0, prev = null;
  for (const n of sorted(days).map(dayNum)) { run = prev !== null && n === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = n; }
  return best;
}
function weekends(days) {
  const set = new Set(days);
  return days.filter(d => new Date(d + 'T12:00:00Z').getUTCDay() === 6 && set.has(new Date(Date.parse(d + 'T12:00:00Z') + DAY_MS).toISOString().slice(0, 10))).length;
}
function maxInMonth(days) {
  const m = {};
  for (const d of days) m[d.slice(0, 7)] = (m[d.slice(0, 7)] || 0) + 1;
  return Math.max(0, ...Object.values(m));
}
function returns(days, gap) {
  const n = sorted(days).map(dayNum);
  let k = 0;
  for (let i = 1; i < n.length; i++) if (n[i] - n[i - 1] >= gap) k++;
  return k;
}

/**
 * How far a player is toward one definition: a number to compare with its threshold. null when this
 * module can't measure it (the mode isn't built).
 */
export function measure(def, rec) {
  const k = def.condition || {}, c = rec.c, d = rec.daily;
  const hard = e => e.d === 3;
  switch (k.metric) {
    case 'rounds_completed': return c.rounds;
    case 'unique_correct': return count(rec, e => e.ok);
    case 'category_unique_correct': {
      const n = count(rec, e => e.ok && e.c === k.category && (!k.difficulty || e.d === k.difficulty));
      if (k.minimumHardUniqueCorrect && count(rec, e => e.ok && e.c === k.category && hard(e)) < k.minimumHardUniqueCorrect) return Math.min(n, k.threshold - 1);
      return n;
    }
    case 'perfect_round_min_length': return c.bestPerfect;
    case 'max_round_correct_streak': return c.bestStreak;
    case 'perfect_round_hard_correct': return c.perfectHard;
    case 'high_accuracy_rounds': return c.hiAcc;
    case 'unique_redeemed': return count(rec, e => e.rd);
    case 'unique_hard_redeemed': return count(rec, e => e.rd && hard(e));
    case 'all_core_categories_unique_redeemed': return perSix(rec, e => e.rd);
    case 'unique_hard_correct': return count(rec, e => e.ok && hard(e));
    case 'unique_first_attempt_hard_correct': return count(rec, e => e.f && hard(e));
    case 'all_core_categories_unique_correct': return perSix(rec, e => e.ok);
    case 'minimum_unique_correct_per_category_difficulty': return Math.min(...[1, 2, 3].map(diff => perSix(rec, e => e.ok && e.d === diff)));
    case 'core_categories_with_perfect_round': return c.perfectCats.length;
    case 'all_core_category_gold_earned': return SIX.filter(cat => rec.earned['trivia-' + cat + '-3']).length;
    case 'round_unseen_correct_max': return c.unseenMax;
    case 'perfect_unseen_round_max_length': return c.perfectUnseenMax;
    case 'perfect_unseen_rounds': return c.perfectUnseenRounds;
    case 'perfect_all_hard_round_max_length': return c.perfectDiff[3] || 0;
    case 'perfect_single_difficulty_round_max_length': return c.perfectDiff[k.difficulty] || 0;
    case 'perfect_all_category_rounds': return c.perfectAllSix;
    case 'balanced_rounds': return c.balanced;
    case 'unique_delayed_redeemed': return count(rec, e => (k.minDelayDays >= 30 ? e.d30 : e.d7));
    case 'practice_rounds_completed': return c.practiceRounds;
    case 'practice_all_core_categories_unique_correct': return perSix(rec, e => e.pc);
    case 'daily_dates_completed': return d.dates.length;
    case 'longest_daily_streak': return longestRun(d.dates);
    case 'daily_perfect_dates': return d.perfect.length;
    case 'daily_complete_weekends': return weekends(d.dates);
    case 'daily_high_accuracy_dates': return d.accurate.length;
    case 'daily_unique_hard_correct': return d.hard.length;
    case 'daily_max_dates_in_month': return maxInMonth(d.dates);
    case 'daily_return_after_gap': return returns(d.dates, k.minGapDays || 7);
    case 'duels_completed': return duelOf(rec).completed;
    case 'duels_won': return duelOf(rec).won;
    case 'duels_tied': return duelOf(rec).tied;
    case 'received_duels_completed': return duelOf(rec).received;
    case 'distinct_opponents_defeated': return Object.values(duelOf(rec).opp).filter(o => o.w > 0).length;
    case 'distinct_duel_opponents': return Object.keys(duelOf(rec).opp).length;
    case 'duel_rival_matches': return Math.max(0, ...Object.values(duelOf(rec).opp).filter(o => o.w >= (k.minWins || 0) && o.l >= (k.minLosses || 0)).map(o => o.n));
    case 'rematch_wins_after_loss': return duelOf(rec).rematchWins;
    case 'comeback_wins': return duelOf(rec).comebacks;
    case 'duel_perfect_wins': return duelOf(rec).perfect;
    case 'duel_narrow_wins': return duelOf(rec).narrow;
    case 'duel_correct_margin_wins': return duelOf(rec).sweeps;
    case 'duel_distinct_win_streak': return duelOf(rec).bestDistinctStreak;
    case 'duel_core_categories_won': return duelOf(rec).coreWon.length;
    case 'duel_hard_wins': return duelOf(rec).hardWins;
    case 'duel_mutual_high_accuracy': return duelOf(rec).even;
    case 'other_achievements_earned': return Object.keys(rec.earned).filter(id => id !== def.id && BY_ID[id] && BY_ID[id].rarity === (k.requiredRarity || BY_ID[id].rarity)).length;
    default: return null;
  }
}
export const BY_ID = Object.fromEntries(DEFS.map(d => [d.id, d]));

/**
 * Can this definition be earned with today's game? `pool` is the question pool ({ byId, byCategory }).
 * Returns '' when live, or the reason it's hidden.
 */
export function blocked(def, pool) {
  const k = def.condition || {};
  if (!LIVE_MODES.has(def.requiresMode)) return 'mode';
  if (measure(def, blankRecord(0)) === null) return 'metric';
  // Round-shape limits: rounds are 10 questions, of mixed difficulty, with no difficulty filter.
  if (['perfect_round_min_length', 'max_round_correct_streak', 'perfect_unseen_round_max_length'].includes(k.metric) && k.threshold > ROUND_SIZE) return 'round';
  if (['perfect_all_hard_round_max_length', 'perfect_single_difficulty_round_max_length'].includes(k.metric)) return 'round';
  if (k.minQuestions && k.minQuestions > ROUND_SIZE) return 'round';
  // Enough reviewed questions to reach the number.
  const qs = Object.values(pool.byId);
  const has = test => qs.filter(test).length;
  const sixMin = test => Math.min(...SIX.map(cat => has(q => q.category === cat && test(q))));
  const need = {
    unique_correct: () => has(() => true),
    category_unique_correct: () => has(q => q.category === k.category && (!k.difficulty || (q.difficulty || 1) === k.difficulty)),
    unique_hard_correct: () => has(q => q.difficulty === 3), unique_first_attempt_hard_correct: () => has(q => q.difficulty === 3),
    unique_hard_redeemed: () => has(q => q.difficulty === 3), daily_unique_hard_correct: () => has(q => q.difficulty === 3),
    all_core_categories_unique_correct: () => sixMin(() => true), all_core_categories_unique_redeemed: () => sixMin(() => true),
    practice_all_core_categories_unique_correct: () => sixMin(() => true),
    minimum_unique_correct_per_category_difficulty: () => Math.min(...[1, 2, 3].map(d => sixMin(q => (q.difficulty || 1) === d)))
  }[k.metric];
  if (need && need() < k.threshold) return 'questions';
  if (k.minimumHardUniqueCorrect && has(q => q.category === k.category && q.difficulty === 3) < k.minimumHardUniqueCorrect) return 'questions';
  return '';
}

/** The live definitions for this pool, and the mythic count The Mythic Shelf can actually reach. */
export function live(pool) {
  const list = DEFS.filter(d => !blocked(d, pool));
  // The Mythic Shelf needs 10 other live mythics; with fewer it would be unreachable.
  const mythics = list.filter(d => d.rarity === 'mythic' && d.id !== 'trivia-mythic-shelf').length;
  return list.filter(d => d.id !== 'trivia-mythic-shelf' || mythics >= (d.condition.threshold || 10));
}

/**
 * Checks every live definition and grants the ones newly met. Returns them in order. Earned ones are
 * never removed. Runs twice so ones that depend on others (The Oracle, The Mythic Shelf) land together.
 */
export function award(rec, liveDefs, now) {
  const fresh = [];
  for (let pass = 0; pass < 2; pass++) {
    for (const d of liveDefs) {
      if (rec.earned[d.id]) continue;
      const v = measure(d, rec);
      if (v !== null && v >= d.condition.threshold) { rec.earned[d.id] = now; fresh.push(d); }
    }
  }
  return fresh;
}

export const pointsOf = earned => Object.keys(earned || {}).reduce((t, id) => t + (BY_ID[id] ? POINTS[BY_ID[id].rarity] || 0 : 0), 0);

/** A definition as the page shows it: no internal metric names. */
export const shown = (d, rec) => {
  const v = rec ? measure(d, rec) : null, need = d.condition.threshold;
  return { id: d.id, group: d.group, name: d.name, description: d.description, rarity: d.rarity, points: POINTS[d.rarity],
    earned: rec && rec.earned[d.id] ? rec.earned[d.id] : null, progress: v === null ? null : Math.min(v, need), need };
};
