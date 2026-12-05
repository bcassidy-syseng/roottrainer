import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POOL } from '../src/questions.js';
const read = n => JSON.parse(readFileSync(new URL('../questions/pending/itil/wave-' + n + '.json', import.meta.url), 'utf8'));
const qs = read(2), all = [...read(1), ...qs];
const norm = s => s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
test('ITIL wave 2 has 25 pending candidates without duplicate IDs or stems across waves', () => {
  assert.equal(qs.length,25);
  assert.equal(all.length,50);
  assert.equal(new Set(all.map(q=>q.id)).size,50);
  assert.equal(new Set(all.map(q=>norm(q.q))).size,50);
  for (const [i,q] of qs.entries()) {
    assert.deepEqual(Object.keys(q).sort(),["answers","category","difficulty","explain","id","platform","q","reviewed","source"]);
    assert.equal(q.id,'itil-'+String(i+26).padStart(4,'0'));
    assert.equal(q.category,'itil');
    assert.equal(q.platform,'ITIL 4');
    assert.equal(q.reviewed,false);
    assert.ok(!POOL.byId[q.id]);
    assert.ok([1,2,3].includes(q.difficulty));
    assert.equal(q.answers.length,4);
    assert.equal(new Set(q.answers.map(norm)).size,4);
    assert.match(q.source,/^https:\/\/[^\s]+$/);
    assert.ok(q.explain.length>=20);
  }
  const check = list => {
    const longest = list.filter(q=>q.answers[0].length>Math.max(...q.answers.slice(1).map(a=>a.length))).length;
    const shortest = list.filter(q=>q.answers[0].length<Math.min(...q.answers.slice(1).map(a=>a.length))).length;
    assert.ok(longest/list.length<=.3);
    assert.ok(shortest/list.length<=.3);
  };
  check(qs);
  for(const [i,n] of [10,10,5].entries()){
    const tier=qs.filter(q=>q.difficulty===i+1);assert.equal(tier.length,n);check(tier);
  }
  check(all);
  for(const [i,n] of [20,20,10].entries()){
    const tier=all.filter(q=>q.difficulty===i+1);assert.equal(tier.length,n);check(tier);
  }
});
