import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setup,ADMIN,memoryStorage} from './helpers/worker-env.js';
import {MONSTER_CATALOG,MONSTERS,monsterSettings,validateMonsterSettings} from '../src/monster-catalog.js';
import {encounterView,encounterAdminSummary,recordEncounter,encounterPolicyKey} from '../src/encounters.js';
import {ITEMS,dropFor} from '../src/encounter-rewards.js';
import {TAUNTS,claimIntrusion} from '../src/monster-intrusions.js';

const now=Date.parse('2026-12-07T05:00:00Z'),week=604800000,acct={id:'a',team:'alpha'};
const defaults=()=>monsterSettings();
test('eleven original sprite assets, matching stable IDs, dialogue and relic drops',()=>{
 assert.equal(MONSTERS.length,11);
 assert.ok(MONSTER_CATALOG.purrminator.cat);
 assert.match(MONSTER_CATALOG.purrminator.lines[3],/nap/i);
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 for(const [id,m] of Object.entries(MONSTER_CATALOG)){
  const asset=readFileSync(new URL('../public/assets/monsters/'+id+'.webp',import.meta.url));
  assert.equal(asset.toString('ascii',0,4),'RIFF',id);assert.equal(asset.toString('ascii',8,12),'WEBP',id);assert.ok(asset.length>10000&&asset.length<150000,id);
  assert.ok(app.includes('"'+id+'"')&&app.includes(m.name),id);
  assert.equal(m.lines.length,5);
  assert.ok(Object.values(TAUNTS[id]).flat().length>=50,id);
  for(const generation of [0,1])assert.ok(ITEMS[dropFor({monster:id,generation})],id);
 }
});
test('settings require valid roster, explicit types, bounded health, damage and taunts',()=>{
 const base=defaults();assert.deepEqual(validateMonsterSettings(base),base);
 for(const patch of [{roster:[]},{roster:['alien']},{roster:['purrminator','purrminator']},{roster:['purrminator'],nextMonster:'kernel-golem'},{fixedHp:299},{fixedHp:25001},{fixedHp:'1000'},{taunts:'true'},{cooldownMinutes:44},{dailyLimit:4},{personalCap:3001},{damage:{...base.damage,foundation:-1}}]){
  assert.equal(validateMonsterSettings({...base,...patch}),null,JSON.stringify(patch));
 }
});
test('developer preview has no side effects; queued cat starts once; active HP and damage snapshot stay fixed',async()=>{
 const s=memoryStorage(),key=encounterPolicyKey(acct.team);
 const settings={...defaults(),roster:['kernel-golem','purrminator'],nextMonster:'purrminator',hpMode:'fixed',fixedHp:500,rematches:false,personalCap:100,damage:{...defaults().damage,foundation:20}};
 await s.put(key,{enabled:true,since:now,settings});
 assert.equal((await encounterAdminSummary(s,acct.team)).current,null);
 assert.equal((await s.get(key)).settings.nextMonster,'purrminator');
 const first=await encounterView(s,acct,now);
 assert.equal(first.monster,'purrminator');assert.equal(first.hp,500);
 assert.equal((await s.get(key)).settings.nextMonster,'auto');
 const changed={...settings,nextMonster:'kernel-golem',fixedHp:900,damage:{...settings.damage,foundation:50}};
 await s.put(key,{enabled:true,since:now,settings:changed});
 const answer=(id,at)=>({kind:'answer',at,question:id,difficulty:1,correct:true});
 assert.equal(await recordEncounter(s,acct,[answer('q1',now)],now),20);
 assert.equal((await encounterView(s,acct,now)).hp,480);
 assert.equal(await recordEncounter(s,acct,[answer('q1',now)],now),0);
 assert.equal(await recordEncounter(s,acct,Array.from({length:10},(_,i)=>answer('q-'+i,now)),now),80);
 assert.equal((await encounterView(s,acct,now)).hp,400);
 assert.equal((await s.get(key)).settings.nextMonster,'kernel-golem');
 const second=await encounterView(s,acct,now+week);
 assert.equal(second.monster,'kernel-golem');assert.equal(second.hp,900);assert.equal(second.generation,0);
 assert.equal(second.history[0].monster,'purrminator');assert.equal(second.history[0].hp,400);
 assert.equal((await s.get(key)).settings.nextMonster,'auto');
 assert.equal(await recordEncounter(s,acct,[answer('q1',now+week)],now+week),50);
});
test('taunts respect team policy in addition to personal settings and never increase default frequency',async()=>{
 const s=memoryStorage(),key=encounterPolicyKey(acct.team),settings={...defaults(),taunts:false};
 await s.put(key,{enabled:true,since:now,settings});
 assert.equal((await claimIntrusion(s,acct,'home',now,()=>0)).intrusion,null);
 await s.put(key,{enabled:true,since:now,settings:{...settings,taunts:true,dailyLimit:1,cooldownMinutes:90,nextMonster:'purrminator'}});
 assert.equal((await claimIntrusion(s,acct,'home',now,()=>0)).intrusion.monster,'purrminator');
 assert.equal((await claimIntrusion(s,acct,'home',now+91*60000,()=>0)).intrusion,null);
});
test('portal API requires a current developer grant and preserves team isolation',async()=>{
 const {call,join}=setup();
 const dev=await join('Developer','alpha'),member=await join('Member','alpha'),other=await join('Other','beta');
 const id=(await (await call('/api/auth/me',{cookie:dev.cookie})).json()).id;
 const path='/api/teams/monsters',settings={...defaults(),nextMonster:'purrminator',hpMode:'fixed',fixedHp:500};
 const body={team:'alpha',enabled:true,settings};
 for(const cookie of [member.cookie,other.cookie,dev.cookie]){
  const response=await call(path,{cookie});assert.equal(response.status,403);assert.equal((await response.json()).catalog,undefined);
  assert.equal((await call(path,{cookie,body})).status,403);
 }
 assert.equal((await call(path)).status,401);
 const grant=action=>call('/api/admin/developer?team=alpha',{body:{id,action},headers:{Authorization:'Bearer '+ADMIN}});
 assert.equal((await grant('grant')).status,200);
 const before=await (await call(path,{cookie:dev.cookie})).json();assert.equal(Object.keys(before.catalog).length,11);assert.equal(before.teams.find(t=>t.id==='alpha').current,null);
 assert.equal((await call(path,{cookie:dev.cookie,body:{...body,settings:{...settings,roster:[]}}})).status,400);
 assert.equal((await call(path,{cookie:dev.cookie,body,origin:'https://evil.example'})).status,403);
 assert.equal((await call(path,{cookie:dev.cookie,body})).status,200);
 const saved=await (await call(path,{cookie:dev.cookie})).json();assert.equal(saved.teams.find(t=>t.id==='alpha').settings.nextMonster,'purrminator');assert.equal(saved.teams.find(t=>t.id==='beta').enabled,false);
 const board=await (await call('/api/boards',{cookie:member.cookie})).json();assert.equal(board.encounter.monster,'purrminator');assert.equal(board.encounter.maxHp,500);
 assert.equal((await (await call('/api/boards',{cookie:other.cookie})).json()).encounter,undefined);
 assert.equal((await grant('revoke')).status,200);
 assert.equal((await call(path,{cookie:dev.cookie})).status,403);assert.equal((await call(path,{cookie:dev.cookie,body})).status,403);
});
