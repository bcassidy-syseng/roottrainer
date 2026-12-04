// The no-cron settlement: what happens when nobody plays for several days.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, SETTLE_DAYS } from '../src/hub.js';
import { memoryStorage } from './helpers/worker-env.js';

const at = (day, hour = 12) => Date.parse(day + 'T' + String(hour + 5).padStart(2, '0') + ':00:00Z');   // noon Eastern (EST)

test('a quiet stretch with no visits still credits every unsettled day’s daily winner, once', async () => {
  const storage = memoryStorage();
  let now = at('2026-12-07');
  const hub = new Hub({ storage, now: () => now });
  await storage.put('p:a', { name: 'A', rounds: 1, answered: 10, right: 9, points: 1300, best: {} });
  await storage.put('p:b', { name: 'B', rounds: 1, answered: 10, right: 5, points: 700, best: {} });
  await storage.put('dscore:2026-12-07', { a: { name: 'A', score: 1300, right: 9, n: 10, done: true }, b: { name: 'B', score: 700, right: 5, n: 10, done: true } });
  await storage.put('dscore:2026-12-08', { b: { name: 'B', score: 900, right: 7, n: 10, done: true } });
  await storage.put('posted:2026-12-06', true);
  now = at('2026-12-11');   // nobody opened the app on the 8th, 9th or 10th
  await hub.morning();
  assert.equal((await storage.get('p:a')).daily.wins, 1, 'Monday’s winner credited');
  assert.equal((await storage.get('p:b')).daily.wins, 1, 'Tuesday’s winner credited');
  for (const d of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) assert.equal(await storage.get('posted:' + d), true, d);
  await hub.morning();
  assert.equal((await storage.get('p:a')).daily.wins, 1, 'never twice');
});

test('settlement looks back at most SETTLE_DAYS', async () => {
  const storage = memoryStorage();
  const hub = new Hub({ storage, now: () => at('2026-12-31') });
  await hub.morning();
  const posted = [...storage.m.keys()].filter(k => k.startsWith('posted:'));
  assert.equal(posted.length, SETTLE_DAYS);
});

test('the daily challenge day boundary is midnight Eastern across the DST change', async () => {
  const { easternDay } = await import('../src/hub.js');
  assert.equal(easternDay(Date.parse('2026-03-08T04:59:00Z')), '2026-03-07');   // 23:59 EST
  assert.equal(easternDay(Date.parse('2026-03-08T05:00:00Z')), '2026-03-08');   // 00:00 EST, DST starts at 02:00
  assert.equal(easternDay(Date.parse('2026-11-01T03:59:00Z')), '2026-10-31');   // 23:59 EDT
  assert.equal(easternDay(Date.parse('2026-11-01T04:00:00Z')), '2026-11-01');   // 00:00 EDT, the night clocks go back
  assert.equal(easternDay(Date.parse('2026-11-02T04:59:00Z')), '2026-11-01');   // 23:59 EST
});

test('weekly ranking: Monday–Sunday Eastern, ties share a rank, the week resets on Monday', async () => {
  const storage = memoryStorage();
  const hub = new Hub({ storage });
  await storage.put('dscore:2026-11-08', { a: { name: 'A', score: 999, done: true } });   // the Sunday before
  await storage.put('dscore:2026-11-09', { a: { name: 'A', score: 500, done: true }, b: { name: 'B', score: 500, done: true }, c: { name: 'C', score: 1400, done: false } });
  await storage.put('dscore:2026-11-15', { c: { name: 'C', score: 100, done: true } });
  const w = await hub.weeklyBoard('2026-11-15');
  assert.equal(w.start, '2026-11-09');
  assert.deepEqual(w.rows.map(r => [r.name, r.score, r.rank]), [['A', 500, 1], ['B', 500, 1], ['C', 100, 3]]);
  assert.equal((await hub.weeklyBoard('2026-11-16')).rows.length, 0, 'Monday starts a fresh week');
});
