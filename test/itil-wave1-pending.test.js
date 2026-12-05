import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POOL } from '../src/questions.js';
const qs = JSON.parse(readFileSync(new URL('../questions/pending/itil/wave-1.json', import.meta.url), 'utf8'));
test('ITIL wave 1 remains a validated, independently unapproved candidate bank', () => {
  assert.equal(qs.length, 25);
  assert.equal(new Set(qs.map(q => q.q.trim().toLowerCase())).size, 25);
  for (const [i,q] of qs.entries()) {
    assert.deepEqual(Object.keys(q).sort(), ["answers","category","difficulty","explain","id","platform","q","reviewed","source"]);
    assert.equal(q.id, 'itil-' + String(i+1).padStart(4,'0'));
    assert.equal(q.category,'itil'); assert.equal(q.platform,'ITIL 4');
    assert.equal(q.reviewed,false); assert.ok(!POOL.byId[q.id]);
    assert.ok([1,2,3].includes(q.difficulty));
    assert.equal(q.answers.length,4);
    assert.equal(new Set(q.answers.map(a=>a.trim().toLowerCase())).size,4);
    assert.match(q.source,/^https:\/\/[^\s]+$/);
    assert.ok(q.explain.length>=20);
  }
  const longest = list => list.filter(q => q.answers[0].length > Math.max(...q.answers.slice(1).map(a=>a.length))).length;
  const shortest = list => list.filter(q => q.answers[0].length < Math.min(...q.answers.slice(1).map(a=>a.length))).length;
  assert.ok(longest(qs)/qs.length<=.3);
  assert.ok(shortest(qs)/qs.length<=.3);
  for (const [i,count] of [10,10,5].entries()) {
    const tier=qs.filter(q=>q.difficulty===i+1);
    assert.equal(tier.length,count); assert.ok(longest(tier)/tier.length<=.3); assert.ok(shortest(tier)/tier.length<=.3);
  }
});
