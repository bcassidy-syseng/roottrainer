import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../src/hub.js';
import {POOL} from '../src/questions.js';
import {memoryStorage,setup,ADMIN} from './helpers/worker-env.js';

test('finished review preserves answered code and version, not the current bank; legacy metadata is omitted',async()=>{
  const player='100000000000000009',storage=memoryStorage(),hub=new Hub({storage,now:()=>1000,rng:()=>0.4});
  const started=await hub.start(player,'Engineer','ssh-troubleshooting');
  const key='round:'+started.round, raw=await storage.get(key);
  const code='  command: ssh -v ops@host\n  # original <literal>', version='Original Ubuntu version';
  raw.qs[0]={...raw.qs[0],code,version};
  raw.qs[1]={...raw.qs[1],code:'  legacy',version:'Legacy version'};
  await storage.put(key,raw);
  let last;
  for(let n=0;n<raw.ids.length;n++){
    const right=raw.order[n].indexOf(0);
    last=await hub.answer(player,started.round,n,n===0||n===2?(right+1)%4:right,n===1||n===2);
    if(n===1){
      const stored=await storage.get(key);
      delete stored.answers[1].code;delete stored.answers[1].version; // legacy in-flight answer
      await storage.put(key,stored);
    }
    if(n===2){
      const stored=await storage.get(key);
      stored.qs[0].code='changed';stored.qs[0].version='Changed version';
      await storage.put(key,stored);
    }
    if(last.more)await hub.ready(player,started.round);
  }
  assert.equal(last.done.reviewRound,started.round);
  assert.equal(last.done.recap[0].code,code);assert.equal(last.done.recap[0].version,version);
  assert.equal(Object.hasOwn(last.done.recap[1],'code'),false);
  assert.equal(Object.hasOwn(last.done.recap[1],'version'),false);
  assert.equal(last.done.recap[1].correct,true);assert.equal(last.done.recap[1].guess,true);
  assert.equal(last.done.recap[2].correct,false);assert.equal(last.done.recap[2].guess,true);
  assert.deepEqual((await hub.lastResult(player)).done,last.done);
  const next=await hub.start(player,'Engineer','practice','review',undefined,'all',started.round);
  assert.equal(next.practice,true);assert.equal(next.total,3);
  assert.deepEqual((await storage.get('round:'+next.round)).ids,raw.ids.slice(0,3));
  const resumed=await hub.resume(player);assert.equal(resumed.from,'review');
  const practiceRaw=await storage.get('round:'+next.round);
  for(let n=0;n<practiceRaw.ids.length;n++){
    last=await hub.answer(player,next.round,n,practiceRaw.order[n].indexOf(0),false);
    if(last.more)await hub.ready(player,next.round);
  }
  assert.equal(last.done.score,0);assert.equal(last.done.categoryName,'Practice: recent review');
  assert.equal(last.done.right,3);
  assert.match((await hub.start(player,'Engineer','practice','review',undefined,'all',started.round)).error,/latest round has changed/i);
});

test('review practice uses only the authenticated latest receipt, rejects foreign/stale IDs and skips pulled or missing content',async()=>{
  const {call,join,hubs}=setup();
  const a=await join('Alice','alpha'), b=await join('Bob','alpha'), c=await join('Carol','beta');
  const auth=async cookie=>(await (await call('/api/auth/me',{cookie})).json());
  const id=(await auth(a.cookie)).id;
  const team=hubs.get('team:alpha');
  if(!team)await call('/api/me',{cookie:a.cookie});
  const storage=hubs.get('team:alpha').hub.storage;
  const round='a'.repeat(24), other='b'.repeat(24);
  const [miss,uncertain,pulled,correct]=POOL.byCategory['ssh-troubleshooting'];
  const recap=[{id:miss,correct:false},{id:uncertain,correct:true,guess:true},{id:uncertain,correct:false,guess:true},{id:pulled,correct:false},{id:'not-in-bank',correct:false},{id:correct,correct:true}];
  await storage.put('last:'+id,{round,at:1,result:{done:{recap,of:6,right:2}}});
  await storage.put('pulled',[pulled]);
  const request=(cookie,reviewRound,extra={})=>call('/api/rounds',{cookie,body:{category:'practice',from:'review',reviewRound,...extra}});
  assert.equal((await request(b.cookie,round)).status,400);
  assert.equal((await request(c.cookie,round)).status,400);
  assert.equal((await request(a.cookie,other)).status,400);
  assert.equal((await request(a.cookie,round,{tier:'applied'})).status,400);
  const response=await request(a.cookie,round,{ids:[correct],player:(await auth(b.cookie)).id});
  assert.equal(response.status,201);
  const out=await response.json();assert.equal(out.total,2);
  assert.deepEqual((await storage.get('round:'+out.round)).ids,[miss,uncertain]);
  // Disable practice through the actual team-policy API.
  assert.equal((await call('/api/admin/developer?team=alpha',{body:{id,action:'grant'},headers:{Authorization:'Bearer '+ADMIN}})).status,200);
  assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['quiz']}})).status,200);
  assert.equal((await request(a.cookie,round)).status,403);
  assert.equal((await request('',round)).status,401);
});
