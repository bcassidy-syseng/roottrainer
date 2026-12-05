// The bundled question banks: every question is complete, served, sourced, and about Linux or Ansible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { POOL, CATEGORIES, valid } from '../src/questions.js';
import { ROUND } from '../src/hub.js';

const dir = new URL('../questions/curated/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.json'));
const all = files.flatMap(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).map(q => ({ ...q, file: f })));

test('one bank per category, each big enough for a round', () => {
  assert.deepEqual(files.map(f => f.replace(/\.json$/, '')).sort(), CATEGORIES.map(c => c.id).sort());
  for (const c of CATEGORIES) {
    if (c.comingSoon) { assert.ok(['itil', 'crucial-conversations'].includes(c.id)); assert.equal(POOL.byCategory[c.id].length, 0); }
    else assert.ok(POOL.byCategory[c.id].length >= ROUND, c.id + ' has ' + POOL.byCategory[c.id].length);
  }
});

test('every question is valid, served, in its own file’s category, with a unique id', () => {
  const ids = new Set();
  for (const q of all) {
    assert.ok(valid(q), q.id);
    assert.ok(POOL.byId[q.id], q.id + ' is served');
    assert.equal(q.file, q.category + '.json', q.id);
    assert.ok(!ids.has(q.id), 'duplicate id ' + q.id); ids.add(q.id);
  }
});

test('every question has a difficulty, an explanation and an https source', () => {
  for (const q of all) {
    assert.ok([1, 2, 3].includes(q.difficulty), q.id);
    assert.ok(typeof q.explain === 'string' && q.explain.length >= 20, q.id);
    assert.match(q.source, /^https:\/\/[^\s]+$/, q.id);
  }
});

test('each category has easy, medium and hard questions, so the daily mix can be met', () => {
  for (const c of CATEGORIES.filter(c => !c.comingSoon)) {
    const qs = all.filter(q => q.category === c.id);
    for (const d of [1, 2, 3]) assert.ok(qs.filter(q => q.difficulty === d).length >= 3, c.id + ' difficulty ' + d);
  }
});

test('no Magic: The Gathering left in the banks', () => {
  const words = /\b(magic|mtg|mana|planeswalker|commander|scryfall|wizards|card)\b/i;
  for (const q of all) assert.ok(!words.test(JSON.stringify({ q: q.q, code: q.code, answers: q.answers, explain: q.explain })), q.id);
});

test('the right answer isn’t given away by being the only long one', () => {
  // A light check: the right answer is the single longest in at most 60% of a category's questions.
  for (const c of CATEGORIES.filter(c => !c.comingSoon)) {
    const qs = all.filter(q => q.category === c.id);
    const longest = qs.filter(q => q.answers[0].length > Math.max(...q.answers.slice(1).map(a => a.length))).length;
    assert.ok(longest / qs.length <= 0.6, `${c.id}: the right answer is the longest in ${longest} of ${qs.length}`);
  }
});
