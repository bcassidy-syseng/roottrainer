import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Hub} from '../src/hub.js';
import {POOL} from '../src/questions.js';
import {blankRecord,DEFS} from '../src/achievements.js';
import {LESSONS} from '../public/lessons.mjs';
import {lessonSummary} from '../src/lesson-progress.js';
import {memoryStorage,setup,ADMIN} from './helpers/worker-env.js';

test('dashboard reads existing coverage, earned and recall records without writing or reading peers',async()=>{
 const now=Date.UTC(2026,11,5),storage=memoryStorage(),hub=new Hub({storage,now:()=>now});
 const id='100000000000000001',peer='100000000000000002',topic='ssh-troubleshooting';
 const [q1,q2,q3]=POOL.byCategory[topic];
 const empty=await hub.personalProgress(id,true);
 assert.equal(empty.coverage.seen,0);assert.equal(empty.scored.answered,0);assert.equal(empty.achievements.count,0);assert.equal(empty.retention.tracked,0);assert.equal(Object.hasOwn(empty,'prestige'),false);
 assert.equal(storage.m.size,0);
 const ach=blankRecord(now-1000);
 ach.q={[q1]:{c:topic,ok:now,f:1,s:now,lr:now},[q2]:{c:topic,s:now},[q3]:{c:topic,ok:now,f:1,s:now,lr:now},retired:{ok:now,f:1}};
 ach.earned[DEFS[0].id]=now-100;
 ach.earned[DEFS[1].id]=now;
 await storage.put('ach:'+id,ach);
 await storage.put('p:'+id,{rounds:2,answered:20,right:14,points:1900,best:{},daily:{rank:1},duelRecord:{w:4}});
 await storage.put('prestige:'+id,{categories:{[topic]:{rank:2,seen:{},ready:false}},equipped:null});
 await storage.put('pulled',[q3]);
 await storage.put('players',[id,peer]);
 await storage.put('ach:'+peer,{earned:{[DEFS[2].id]:now},q:{}});
 await hub.noteRecall(id,POOL.byId[q1],{now:now-86400000,receipt:'one',correct:true,guess:false});
 await hub.noteRecall(id,POOL.byId[q1],{now,receipt:'two',correct:true,guess:false});
 const before=structuredClone(storage.m);
 const result=await hub.personalProgress(id,true);
 assert.deepEqual(storage.m,before);
 assert.deepEqual(result.scored,{rounds:2,answered:20,correct:14,points:1900});
 const row=result.coverage.topics.find(t=>t.id===topic);
 assert.equal(row.of,POOL.byCategory[topic].length-1);assert.equal(row.seen,2);assert.equal(row.right,1);assert.equal(row.first,1);
 assert.equal(result.coverage.seen,2);assert.equal(result.achievements.count,2);
 assert.deepEqual(result.achievements.recent.map(a=>a.id),[DEFS[1].id,DEFS[0].id]);
 assert.deepEqual(result.prestige.ranks.map(r=>[r.id,r.rank]),[[topic,2]]);
 assert.equal(result.retention.tracked,1);assert.equal(result.retention.recalled,1);
 assert.equal(Object.hasOwn(await hub.personalProgress(id,false),'retention'),false);
 assert.equal(JSON.stringify(result).includes(peer),false);
 for(const key of ['players','daily','duels','record','best'])assert.equal(Object.hasOwn(result,key),false);
 assert.equal(result.achievements.recent.some(a=>Object.hasOwn(a,'by')),false);
});

test('lesson summary counts completed and started separately, ignores unknown IDs and omits choices',()=>{
 const a=LESSONS[0],b=LESSONS[1];
 const out=lessonSummary({lessons:{[a.id]:{completed:true,order:1,revision:1},[b.id]:{completed:false,order:2,choice:0},unknown:{completed:true,order:3}}});
 assert.equal(out.total,LESSONS.length);assert.equal(out.completed,1);assert.equal(out.started,1);
 assert.equal(Object.values(out.topics).reduce((n,t)=>n+t.total,0),LESSONS.length);
 assert.equal(JSON.stringify(out).includes('choice'),false);
});

test('authenticated dashboard stays private across modes, feature changes, linked sessions and account deletion',async()=>{
 const {call,join,hubs,cookieOf}=setup();
 const a=await join('Alice','alpha'),b=await join('Bob','alpha'),c=await join('Carol','beta');
 const path='/api/progress';
 const me=async cookie=>(await (await call('/api/auth/me',{cookie})).json());
 const id=(await me(a.cookie)).id,bId=(await me(b.cookie)).id;
 const get=async(cookie,url=path)=>{const res=await call(url,{cookie});assert.equal(res.status,200);assert.equal(res.headers.get('Cache-Control'),'no-store');return res.json();};
 assert.equal((await call(path)).status,401);
 const first=await get(a.cookie);assert.equal(first.scored.answered,0);assert.equal(first.achievements.count,0);assert.equal(first.lessons.completed,0);
 const team=hubs.get('team:alpha').hub,storage=team.storage;
 await storage.put('p:'+id,{rounds:1,answered:10,right:7,points:1000});
 await storage.put('p:'+bId,{rounds:88,answered:880,right:800,points:99999});
 const ach=blankRecord(Date.now()-1000);ach.earned[DEFS[0].id]=Date.now();await storage.put('ach:'+id,ach);
 const lesson=LESSONS[0];
 const opened=await call('/api/lessons/progress',{cookie:a.cookie,body:{action:'open',lesson:lesson.id}});assert.equal(opened.status,200);
 const response=await call('/api/lessons/progress',{cookie:a.cookie,body:{action:'answer',lesson:lesson.id,choice:lesson.check.correct,revision:0}});assert.equal(response.status,200);
 const link=(await (await call('/api/auth/link',{cookie:a.cookie,body:{}})).json()).code;
 const claim=await call('/api/auth/link/claim',{body:{link}});assert.equal(claim.status,200);const other=cookieOf(claim);
 const grant=await call('/api/admin/developer?team=alpha',{body:{id,action:'grant'},headers:{Authorization:'Bearer '+ADMIN}});assert.equal(grant.status,200);
 for(const mode of ['collaborative','friendly','competitive']){
  assert.equal((await call('/api/teams/competition',{cookie:a.cookie,body:{team:'alpha',mode}})).status,200);
  const out=await get(other,path+'?id='+bId+'&team=beta&mode=competitive');
  assert.equal(out.competitionMode,mode);assert.equal(out.scored.answered,10);assert.equal(out.scored.points,1000);assert.equal(out.lessons.completed,1);assert.equal(out.achievements.count,1);
  assert.equal(JSON.stringify(out).includes('99999'),false);assert.equal(Object.hasOwn(out,'players'),false);
  assert.equal((await get(b.cookie)).scored.answered,880);assert.equal((await get(c.cookie)).scored.answered,0);
 }
 assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['reference']}})).status,200);
 const restricted=await get(other);
 assert.equal(Object.hasOwn(restricted,'retention'),false);assert.equal(Object.hasOwn(restricted,'lessons'),false);assert.equal(restricted.achievements.count,1);assert.equal(restricted.scored.points,1000);
 assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['practice','lessons']}})).status,200);
 assert.equal((await get(other)).lessons.completed,1);
 assert.equal((await call('/api/auth/delete',{cookie:a.cookie,body:{confirm:'Alice'}})).status,200);
 assert.equal((await call(path,{cookie:other})).status,401);
});
