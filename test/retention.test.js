import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recordRecall,dueItems,retentionSummary,INTERVALS,DAY,RETRY_WRONG,RETRY_UNSURE,shardOf} from '../src/retention.js';
import {Hub} from '../src/hub.js';
import {POOL} from '../src/questions.js';
import {memoryStorage,setup,ADMIN} from './helpers/worker-env.js';

test('server clock recall policy: no early advancement, no duplicate advancement, bounded spacing, uncertainty and lapse',()=>{
  let seq=0,now=1000;
  const event=(correct=true,guess=false)=>({now,correct,guess,receipt:'round:'+seq++});
  const first=recordRecall(undefined,event());
  assert.equal(first.dueAt,now+DAY);assert.equal(first.delayed,0);
  now+=1000;const early=recordRecall(first,event());assert.equal(early.dueAt,first.dueAt);assert.equal(early.stage,0);assert.equal(early.delayed,0);
  const repeated=event();const once=recordRecall(early,repeated);assert.equal(recordRecall(once,repeated),once);
  let entry=once;
  for(let i=1;i<=8;i++){now=entry.dueAt;entry=recordRecall(entry,event());assert.equal(entry.dueAt-now,INTERVALS[Math.min(i,5)]);}
  assert.equal(entry.stage,5);assert.equal(entry.delayed,8);
  const unsure=recordRecall(entry,event(true,true));assert.equal(unsure.stage,-1);assert.equal(unsure.dueAt-now,RETRY_UNSURE);
  const wrong=recordRecall(unsure,event(false));assert.equal(wrong.stage,-1);assert.equal(wrong.dueAt-now,RETRY_WRONG);
  now=wrong.dueAt;const recovered=recordRecall(wrong,event());assert.equal(recovered.stage,0);assert.equal(recovered.dueAt-now,DAY);
  const records=[{id:'b',entry:wrong},{id:'a',entry:wrong},{id:'c',entry:recovered}];
  assert.deepEqual(dueItems(records,now).map(r=>r.id),['a','b']);
  assert.equal(retentionSummary(records,now).due,2);
  assert.equal(retentionSummary(records,now).recalled,3);
  assert.equal(shardOf('ssh-troubleshooting-0001'),shardOf('ssh-troubleshooting-0001'));
});

test('actual round evidence, due-only review, receipt retries, resume, and isolation from prior progression',async()=>{
  let now=1000;const storage=memoryStorage(),hub=new Hub({storage,now:()=>now,rng:()=>0.4});
  const player='100000000000000001',other='100000000000000002';
  const initial=await hub.start(player,'Engineer','ssh-troubleshooting');
  assert.equal((await hub.retention(player)).tracked,0); // mere exposure does not count
  const raw=await storage.get('round:'+initial.round);
  for(let n=0;n<raw.ids.length;n++){
    const right=raw.order[n].indexOf(0),choice=n<2?(right+1)%4:right;
    const res=await hub.answer(player,initial.round,n,choice,n===2);
    if(n===0){const retry=await hub.answer(player,initial.round,n,choice,false);assert.equal(retry.repeat,true);}
    if(res.more)await hub.ready(player,initial.round);
  }
  const before=await hub.retention(player);
  assert.equal(before.tracked,10);assert.equal(before.due,0);assert.equal(before.recalled,0);
  assert.equal((await hub.retention(other)).tracked,0);
  assert.match((await hub.start(player,'Engineer','practice','retention')).error,/No questions are due/);
  now+=RETRY_WRONG;
  assert.equal((await hub.retention(player)).due,2);
  const oldProgress=await Promise.all(['p:','ach:','prestige:','miss:','seen:'].map(k=>storage.get(k+player)));
  const review=await hub.start(player,'Engineer','practice','retention');
  assert.equal(review.practice,true);assert.equal(review.total,2);assert.equal(review.question.retention,true);assert.equal(review.question.seconds,null);
  const rawReview=await storage.get('round:'+review.round);
  assert.deepEqual(new Set(rawReview.ids),new Set(raw.ids.slice(0,2)));
  assert.equal((await hub.start(player,'Engineer','practice','retention')).resume,true);
  const first=await hub.answer(player,review.round,0,rawReview.order[0].indexOf(0),false);
  assert.equal(first.points,0);
  const resumed=await hub.resume(player);assert.equal(resumed.from,'retention');assert.equal(resumed.feedback.question.retention,true);
  assert.deepEqual((await hub.retention(player)).resume,{answered:1,total:2});
  const retry=await hub.answer(player,review.round,0,rawReview.order[0].indexOf(0),false);assert.equal(retry.repeat,true);
  assert.equal((await hub.retention(player)).recalled,1);
  await hub.ready(player,review.round);
  const last=await hub.answer(player,review.round,1,rawReview.order[1].indexOf(0),false);
  assert.equal(last.done.score,0);assert.deepEqual(last.done.achievements,[]);assert.equal(last.done.categoryName,'Knowledge review');
  assert.deepEqual(await Promise.all(['p:','ach:','prestige:','miss:','seen:'].map(k=>storage.get(k+player))),oldProgress);
  assert.equal((await hub.retention(player)).recalled,2);assert.equal((await hub.retention(player)).resume,null);
  await storage.put('pulled',[raw.ids[2]]);assert.equal((await hub.retention(player)).tracked,9);
  await hub.forget(player);assert.equal((await storage.list({prefix:'recall:'+player+':'})).size,0);
});

test('real API: team/account isolation, policy gate, no foreign IDs, private summary',async()=>{
  const {call,join,hubs}=setup();
  const a=await join('Alice','alpha'),b=await join('Bob','alpha'),c=await join('Carol','beta');
  const me=async cookie=>(await (await call('/api/auth/me',{cookie})).json());
  const id=(await me(a.cookie)).id;
  const data=async cookie=>(await (await call('/api/retention',{cookie})).json());
  assert.equal((await data(a.cookie)).tracked,0);
  const h=hubs.get('team:alpha').hub,q=POOL.byId[POOL.byCategory['ssh-troubleshooting'][0]];
  await h.noteRecall(id,q,{now:Date.now()-DAY,receipt:'fixture:0',correct:false,guess:false});
  assert.equal((await data(a.cookie)).due,1);
  assert.equal((await data(b.cookie)).tracked,0);assert.equal((await data(c.cookie)).tracked,0);
  assert.equal((await (await call('/api/retention?id='+id,{cookie:b.cookie})).json()).tracked,0);
  const start=await call('/api/rounds',{cookie:b.cookie,body:{category:'practice',from:'retention',ids:[q.id],player:id}});
  assert.equal(start.status,400);
  const personal=await (await call('/api/me',{cookie:a.cookie})).json();assert.equal(personal.retention.due,1);
  const board=await (await call('/api/boards',{cookie:a.cookie})).json();assert.equal(Object.hasOwn(board,'retention'),false);
  assert.equal((await call('/api/retention')).status,401);
  assert.equal((await call('/api/admin/developer?team=alpha',{body:{id,action:'grant'},headers:{Authorization:'Bearer '+ADMIN}})).status,200);
  assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['quiz']}})).status,200);
  assert.equal((await call('/api/retention',{cookie:a.cookie})).status,403);
  assert.equal((await call('/api/rounds',{cookie:a.cookie,body:{category:'practice',from:'retention'}})).status,403);
  assert.equal(Object.hasOwn(await (await call('/api/me',{cookie:a.cookie})).json(),'retention'),false);
});
