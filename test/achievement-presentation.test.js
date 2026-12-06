import {test} from 'node:test';
import assert from 'node:assert/strict';
import {achievementPresentation,awardAvailable} from '../src/achievement-presentation.js';
import {BY_ID,DEFS,shown,blankRecord} from '../src/achievements.js';
import {setup,ADMIN} from './helpers/worker-env.js';

const all={quiz:true,practice:true,daily:true,duels:true};
const row=(id,progress,extra={})=>({...shown(BY_ID[id],null),progress,...extra});
test('optional milestones use actual progress, distinct goals and enabled features; preserve catalog and input',()=>{
 const list=[
  row('trivia-apprentice',24),row('trivia-adept',80),row('trivia-first-page',0),
  row('trivia-linux-cli-1',24),row('trivia-linux-admin-1',22),
  row('trivia-linux-cli-3',124),row('trivia-first-recovery',0),
  row('trivia-practice-first',0),row('trivia-daily-streak-seven',6),
  row('trivia-duel-win',0),row('trivia-fifty-recovery',null),
  row('trivia-linux-cli-2',74,{earned:1000,retired:true}),
 ];
 const raw={points:99,earned:1,list,waiting:{duel:2}};
 const before=structuredClone(raw),out=achievementPresentation(raw,all);
 assert.deepEqual(raw,before);
 assert.equal(out.list.length,list.length);
 assert.deepEqual(out.milestones,['trivia-apprentice','trivia-linux-cli-1','trivia-linux-admin-1'].sort((a,b)=>{
  const x=list.find(e=>e.id===a),y=list.find(e=>e.id===b);
  return y.progress/y.need-x.progress/x.need||(a<b?-1:1);
 }));
 assert.equal(out.list.find(a=>a.retired).earned,1000);
 assert.equal(out.list.find(a=>a.retired).available,false);
 assert.equal(out.points,99);
 const limited=achievementPresentation(raw,{practice:true});
 assert.deepEqual(limited.milestones,['trivia-practice-first']);
 assert.deepEqual(achievementPresentation(raw,{}).milestones,[]);
 for(const id of ['trivia-daily-streak-seven','trivia-duel-win','trivia-linux-cli-3'])assert.ok(!out.milestones.includes(id));
 assert.equal(awardAvailable(BY_ID['trivia-first-page'],{daily:true}),true);
 assert.equal(awardAvailable(BY_ID['trivia-practice-first'],{quiz:true}),false);
});
test('Worker achievement suggestions obey current policy across modes without altering earned records',async()=>{
 const {call,join,hubs}=setup(),a=await join('Alice','alpha'),b=await join('Bob','alpha');
 const id=(await (await call('/api/auth/me',{cookie:a.cookie})).json()).id;
 const peer=(await (await call('/api/auth/me',{cookie:b.cookie})).json()).id;
 // Team Durable Objects are instantiated lazily. Exercise an authenticated
 // read-only team route before seeding the isolated test fixture.
 assert.equal((await call('/api/progress',{cookie:a.cookie})).status,200);
 const team=hubs.get('team:alpha').hub,storage=team.storage;
 const own=blankRecord(Date.now()-10000),other=blankRecord(Date.now()-10000);
 own.backfilled=true;other.backfilled=true;
 own.earned['trivia-first-page']=Date.now()-1000;
 other.earned['trivia-apprentice']=Date.now()-1000;
 await storage.put('ach:'+id,own);await storage.put('ach:'+peer,other);await storage.put('players',[id,peer]);
 const get=async()=>{const r=await call('/api/achievements',{cookie:a.cookie});assert.equal(r.status,200);return r.json();};
 assert.equal((await call('/api/achievements')).status,401);
 assert.equal((await call('/api/admin/developer?team=alpha',{body:{id,action:'grant'},headers:{Authorization:'Bearer '+ADMIN}})).status,200);
 for(const mode of ['collaborative','friendly','competitive']){
  assert.equal((await call('/api/teams/competition',{cookie:a.cookie,body:{team:'alpha',mode}})).status,200);
  const data=await get();
  assert.equal(data.list.find(x=>x.id==='trivia-first-page').earned,own.earned['trivia-first-page']);
  assert.ok(!data.list.find(x=>x.id==='trivia-apprentice').earned);
  assert.ok(data.milestones.length<=3);assert.ok(data.milestones.every(id=>data.list.find(a=>a.id===id).available));
  if(mode!=='competitive'){assert.equal(Object.hasOwn(data,'players'),false);assert.ok(data.list.every(x=>!Object.hasOwn(x,'by')));}
 }
 assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['reference']}})).status,200);
 const restricted=await get();assert.deepEqual(restricted.milestones,[]);
 assert.equal(restricted.list.find(x=>x.id==='trivia-first-page').earned,own.earned['trivia-first-page']);
 assert.equal(restricted.list.find(x=>x.id==='trivia-first-page').available,false);
 assert.deepEqual((await storage.get('ach:'+id)).earned,own.earned);
 assert.deepEqual((await storage.get('ach:'+peer)).earned,other.earned);
});
