import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {CATEGORIES,POOL,valid,validCode} from '../src/questions.js';
const pending=new URL('../questions/pending/wave-2/',import.meta.url);
const curated=new URL('../questions/curated/',import.meta.url);
test('wave 2 candidates are structurally valid, unique and not yet served',()=>{
  const names=CATEGORIES.map(c=>c.id+'.json').sort();
  assert.deepEqual(readdirSync(pending).filter(f=>f.endsWith('.json')).sort(),names);
  const ids=new Set(Object.keys(POOL.byId));
  let total=0;
  for(const f of names){
    const old=JSON.parse(readFileSync(new URL(f,curated),'utf8'));
    const qs=JSON.parse(readFileSync(new URL(f,pending),'utf8'));
    assert.equal(qs.length,20,f);
    assert.deepEqual([1,2,3].map(d=>qs.filter(q=>q.difficulty===d).length),[8,8,4],f);
    const prompts=new Set(old.map(q=>q.q.trim().toLowerCase()+'\n'+(q.code||'')));
    for(const q of qs){
      assert.equal(q.category,f.slice(0,-5),q.id);
      assert.equal(q.reviewed,false,q.id);
      assert.ok(!valid(q),q.id+' must remain unserved');
      assert.ok(valid({...q,reviewed:true}),q.id+' invalid candidate');
      assert.ok(validCode(q),q.id);
      assert.ok(q.answers.every(a=>typeof a==='string'&&a.trim()),q.id);
      assert.ok(typeof q.explain==='string'&&q.explain.length>=20,q.id);
      assert.match(q.source,/^https:\/\/[^\s]+$/,q.id);
      assert.ok(!ids.has(q.id),q.id+' duplicate');ids.add(q.id);
      const key=q.q.trim().toLowerCase()+'\n'+(q.code||'');
      assert.ok(!prompts.has(key),q.id+' duplicate prompt');prompts.add(key);
      total++;
    }
    const combined=[...old,...qs];
    const longest=combined.filter(q=>q.answers[0].length>Math.max(...q.answers.slice(1).map(a=>a.length))).length;
    assert.ok(longest/combined.length<=0.6,f+' answer length bias');
  }
  assert.equal(total,140);
});
