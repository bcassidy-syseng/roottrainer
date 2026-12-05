import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL,CATEGORIES} from '../src/questions.js';
import {Hub} from '../src/hub.js';
import {SIX} from '../src/achievements.js';
import {seeded} from './helpers/seeded.js';
const sections=['ssh-troubleshooting','log-collection','boot-recovery','network-troubleshooting'];
test('Ubuntu curriculum and troubleshooting sections are fully registered',()=>{
 for(const q of Object.values(POOL.byId)) {
  if(q.category==='itil') assert.equal(q.platform,'ITIL 4',q.id);
  else assert.equal(q.platform,'Ubuntu 24.04 LTS baseline',q.id);
 }
 for(const id of sections){
  const category=CATEGORIES.find(c=>c.id===id);
  assert.ok(category?.troubleshooting);
  assert.ok(!SIX.includes(id),'existing core achievements must not expand');
  const qs=POOL.byCategory[id].map(k=>POOL.byId[k]);
  assert.ok(qs.length>=18);
  for(const d of [1,2,3])assert.ok(qs.filter(q=>q.difficulty===d).length>=6);
 }
 assert.ok(!Object.values(POOL.byId).some(q=>/\b(RHEL|CentOS|dnf|setenforce|httpd)\b/i.test([q.q,q.code,q.answers[0]].join(' '))));
});
test('focused Ubuntu practice is exact tier and a complete short round',async()=>{
 const m=new Map();
 const hub=new Hub({storage:{get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),delete:async k=>m.delete(k)},rng:seeded(4)});
 for(const id of sections){
  const out=await hub.start('111111111111111111','Tester','practice',id,undefined,'advanced');
  assert.ok(out.round,JSON.stringify(out));
  const round=m.get('round:'+out.round);
  assert.equal(out.total,Math.min(10,POOL.byCategory[id].filter(k=>POOL.byId[k].difficulty===3).length));
  assert.ok(round.ids.every(k=>POOL.byId[k].category===id&&POOL.byId[k].difficulty===3));
 }
});
