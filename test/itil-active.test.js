import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POOL, CATEGORIES, valid } from '../src/questions.js';
import { setup } from './helpers/worker-env.js';

test('ITIL is playable with all 50 reviewed ITIL 4 questions and balanced tiers', () => {
  const ids = POOL.byCategory.itil;
  const qs = ids.map(id => POOL.byId[id]);
  assert.equal(ids.length,50);
  assert.equal(CATEGORIES.find(c=>c.id==='itil').comingSoon,undefined);
  assert.deepEqual(ids,Array.from({length:50},(_,i)=>'itil-'+String(i+1).padStart(4,'0')));
  const norm=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  assert.equal(new Set(qs.map(q=>norm(q.q))).size,50);
  for (const q of qs) {
    assert.ok(valid(q),q.id); assert.equal(q.platform,'ITIL 4'); assert.equal(q.version,'ITIL 4');
    assert.equal(q.reviewed,true); assert.match(q.source,/^https:\/\/[^\s]+$/);
    assert.equal(new Set(q.answers.map(norm)).size,4);
  }
  const check=list=>{
    const longest=list.filter(q=>q.answers[0].length>Math.max(...q.answers.slice(1).map(a=>a.length))).length;
    const shortest=list.filter(q=>q.answers[0].length<Math.min(...q.answers.slice(1).map(a=>a.length))).length;
    assert.ok(longest/list.length<=.3);assert.ok(shortest/list.length<=.3);
  };
  check(qs);
  for(const [i,n] of [20,20,10].entries()){
    const tier=qs.filter(q=>q.difficulty===i+1);assert.equal(tier.length,n);check(tier);
  }
});

test('ITIL is available to ordinary players for scored rounds and focused practice', async () => {
  const {join,call,playRound}=setup();
  const player=await join('ITIL learner','alpha');
  const cats=await (await call('/api/categories',{cookie:player.cookie})).json();
  const itil=cats.categories.find(c=>c.id==='itil');
  assert.equal(itil.count,50);
  assert.deepEqual(itil.tiers,{all:50,foundation:20,applied:20,advanced:10});
  const finished=await playRound(player.cookie,'itil');
  assert.equal(finished.done.recap.length,10);
  assert.equal(finished.done.categoryName,'ITIL');
  assert.ok(finished.done.recap.every(q=>q.category==='itil'));
  const started=await (await call('/api/rounds',{cookie:player.cookie,body:{category:'practice',from:'itil',tier:'advanced'}})).json();
  assert.ok(started.round,JSON.stringify(started));
  assert.equal(started.total,10);
  assert.equal(started.question.category,'itil');
  assert.equal(started.question.difficulty,3);
  assert.equal(started.question.practice,true);
  assert.equal(started.question.seconds,null);
  assert.ok(!Object.hasOwn(started.question,'right'));
  assert.ok(!Object.hasOwn(started.question,'explain'));
});
