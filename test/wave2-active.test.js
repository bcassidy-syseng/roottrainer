import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL, valid} from '../src/questions.js';
test('Wave 2 IDs are available in the active pool',()=>{
 for(const [category,prefix,start] of [['linux-cli','cli',26],['linux-admin','adm',26],['ansible-core','ans',26],['ansible-playbooks','pb',26],['networking-dns','networking-dns',13],['incident-response','incident-response',13],['spot-the-bug','spot-the-bug',13]]){
  const qs=Array.from({length:20},(_,i)=>POOL.byId[prefix+'-'+String(start+i).padStart(4,'0')]);
  for(const q of qs){assert.ok(q);assert.ok(valid(q));assert.equal(q.category,category);assert.ok(POOL.byCategory[category].includes(q.id));}
  assert.deepEqual([1,2,3].map(d=>qs.filter(q=>q.difficulty===d).length),[8,8,4]);
 }
});
