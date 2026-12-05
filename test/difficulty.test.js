import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Hub, ROUND} from '../src/hub.js';
import {POOL, makePool} from '../src/questions.js';
import {seeded} from './helpers/seeded.js';
const A='111111111111111111', B='222222222222222222';
function setup(pool=POOL) {
 const map=new Map();
 const storage={get:async k=>structuredClone(map.get(k)),put:async(k,v)=>{map.set(k,structuredClone(v));},delete:async k=>map.delete(k)};
 return new Hub({storage,pool,rng:seeded(123),now:()=>Date.UTC(2026,11,4,17)});
}
test('each selected practice tier is exact, with no filler or duplicate IDs',async()=>{
 for(const cat of ['mixed',...Object.keys(POOL.byCategory).filter(cat=>POOL.byCategory[cat].length)]) for(const [tier,d] of [['foundation',1],['applied',2],['advanced',3]]){
  const hub=setup(); const start=await hub.start(A,'A','practice',cat,undefined,tier);
  assert.ok(start.round,JSON.stringify(start)); assert.equal(start.tier,tier);
  const round=await hub.storage.get('round:'+start.round);
  const eligible=(cat==='mixed'?Object.keys(POOL.byId):POOL.byCategory[cat]).filter(id=>POOL.byId[id].difficulty===d);
  assert.equal(start.total,Math.min(ROUND,eligible.length)); assert.equal(new Set(round.ids).size,start.total);
  assert.ok(round.ids.every(id=>eligible.includes(id))); assert.equal(start.question.difficulty,d);
  assert.equal(start.question.seconds,null); assert.equal(start.question.tier,tier);
 }
});
test('short advanced round completes unscored, preserves tier through resume and result',async()=>{
 const hard = POOL.byCategory['networking-dns'].map(id=>POOL.byId[id]).filter(q=>q.difficulty===3).slice(0,5);
 const hub=setup(makePool([hard]));const p=await hub.start(A,'A','practice','networking-dns',undefined,'advanced');
 assert.ok(p.total<ROUND);assert.equal((await hub.resume(A)).tier,'advanced');
 let q=p.question, res;
 for(let n=0;n<p.total;n++){
  const round=await hub.storage.get('round:'+p.round);
  res=await hub.answer(A,p.round,n,round.order[n].indexOf(0));
  assert.equal(res.points,0);
  if(res.more)q=(await hub.ready(A,p.round)).question;
 }
 assert.equal(res.done.tier,'advanced');assert.equal(res.done.score,0);assert.equal(res.done.right,p.total);
 assert.equal((await hub.me(A)).points,0);
 assert.equal((await hub.lastResult(A)).done.tier,'advanced');
});
test('invalid tiers, scored/duel/daily tier changes and filtered misses are rejected',async()=>{
 const hub=setup();
 for(const cat of ['mixed','linux-cli','daily','duel']) assert.ok((await hub.start(A,'A',cat,undefined,undefined,'foundation')).error);
 for(const tier of ['bogus',2,null,{}]) assert.ok((await hub.start(A,'A','practice','linux-cli',undefined,tier)).error);
 assert.ok((await hub.start(A,'A','practice','missed',undefined,'advanced')).error);
 const daily=await hub.start(A,'A','daily'); assert.ok(daily.round);
 assert.equal((await hub.start(A,'A','practice','mixed',undefined,'advanced')).dailyOpen,true);
});
test('empty tier or pulled questions never discard an open round',async()=>{
 const hub=setup();const original=await hub.start(A,'A','practice','linux-cli');
 const allHard=POOL.byCategory['linux-cli'].filter(id=>POOL.byId[id].difficulty===3);
 await hub.storage.put('pulled',allHard);
 assert.ok((await hub.start(A,'A','practice','linux-cli',undefined,'advanced')).error);
 assert.equal((await hub.resume(A)).round,original.round);
});
test('tier selection leaves standard pick and daily deterministic mix unchanged',async()=>{
 const h1=setup(),h2=setup();
 assert.deepEqual((await h1.start(A,'A','linux-cli')).question,(await h2.start(A,'A','linux-cli',undefined,undefined,'all')).question);
 const daily=await h1.start(B,'B','daily');const stored=await h1.storage.get('daily:'+daily.question.daily);
 assert.deepEqual([1,2,3].map(d=>stored.ids.filter(id=>POOL.byId[id].difficulty===d).length),[4,4,2]);
});
