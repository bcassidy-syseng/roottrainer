import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,ADMIN,memoryStorage} from './helpers/worker-env.js';
import {encounterPolicyKey} from '../src/encounters.js';
import {TAUNTS,claimIntrusion,intrusionPreference,intrusionKey,selectTaunt,INTRUSION_COOLDOWN} from '../src/monster-intrusions.js';
const monday=Date.parse('2026-12-07T05:00:00Z'),acct={id:'a',team:'alpha'};
test('original dialogue catalog, context selection, no repeated recent lines or false rematches',()=>{
 for(const [monster,bank] of Object.entries(TAUNTS)){
  const lines=Object.values(bank).flat();assert.ok(lines.length>=50);assert.equal(new Set(lines).size,lines.length);assert.ok(lines.every(x=>x.length<=160));
  const e={monster,week:'2026-12-07',maxHp:1000,hp:1000,status:'active'};
  const saved={recent:[],lastWeek:'',farewellWeek:''};
  const intro=selectTaunt(e,'home',saved,()=>0);assert.match(intro.id,/:intro:/);
  const rematch=selectTaunt({...e,generation:1},'home',saved,()=>0);assert.match(rematch.id,/:rematch:/);
  saved.lastWeek=e.week;
  const ref=selectTaunt(e,'reference',saved,()=>0);assert.match(ref.id,/:reference:/);saved.recent=[ref.id];assert.notEqual(selectTaunt(e,'reference',saved,()=>0).id,ref.id);
  assert.match(selectTaunt({...e,hp:100},'playbooks',saved,()=>0).id,/:weak:/);
  const defeated={...e,hp:0,status:'defeated'};assert.match(selectTaunt(defeated,'home',saved,()=>0).id,/:defeated:/);saved.farewellWeek=e.week;assert.equal(selectTaunt(defeated,'home',saved,()=>0),null);
 }
});
test('account-wide cooldown, daily limit, weekly greeting, opt-out, team gate',async()=>{
 const s=memoryStorage(),claim=(at,context='home',player=acct)=>claimIntrusion(s,player,context,at,()=>0);
 assert.deepEqual(await claim(monday),{intrusion:null});
 await s.put(encounterPolicyKey('alpha'),{enabled:true,since:monday});
 assert.equal((await claim(monday,'quiz')).intrusion,null);
 const first=(await claim(monday)).intrusion;assert.ok(first);assert.equal((await claim(monday+INTRUSION_COOLDOWN-1)).intrusion,null);
 const second=(await claim(monday+INTRUSION_COOLDOWN,'reference')).intrusion;assert.ok(second);assert.notEqual(first.id,second.id);
 const third=(await claim(monday+2*INTRUSION_COOLDOWN,'playbooks')).intrusion;assert.ok(third);
 assert.equal((await claim(monday+3*INTRUSION_COOLDOWN)).intrusion,null);
 const next=monday+86400000;assert.ok((await claim(next)).intrusion);
 await intrusionPreference(s,acct,false);assert.equal((await claim(next+INTRUSION_COOLDOWN)).intrusion,null);
 await intrusionPreference(s,acct,true);assert.ok((await claim(next+INTRUSION_COOLDOWN)).intrusion);
 assert.equal((await claim(next+INTRUSION_COOLDOWN,'home',{id:'b',team:'beta'})).intrusion,null);
 await s.put(encounterPolicyKey('alpha'),{enabled:false,since:next});
 assert.equal((await claim(next+2*INTRUSION_COOLDOWN)).intrusion,null);
});
test('worker authenticates account preference, claims and ignores forged identity, CSRF, deletion',async()=>{
 const {call,join,hubs}=setup(),dev=await join('Developer','alpha'),a=await join('Alice','alpha'),b=await join('Bob','beta');
 const me=await (await call('/api/auth/me',{cookie:dev.cookie})).json();
 assert.equal((await call('/api/admin/developer?team=alpha',{body:{id:me.id,action:'grant'},headers:{Authorization:'Bearer '+ADMIN}})).status,200);
 const path='/api/encounters/intrusion',pref=path+'/preference';
 assert.equal((await call(path,{body:{context:'home'}})).status,401);
 assert.equal((await (await call(path,{cookie:a.cookie,body:{context:'home'}})).json()).intrusion,null);
 assert.equal((await call('/api/teams/encounters',{cookie:dev.cookie,body:{team:'alpha',enabled:true}})).status,200);
 assert.equal((await call(path,{cookie:a.cookie,body:{context:'quiz'}})).status,400);
 assert.equal((await call(pref,{cookie:a.cookie,body:{enabled:'false'}})).status,400);
 assert.equal((await call(pref,{cookie:a.cookie,body:{enabled:false},origin:'https://evil.example'})).status,403);
 const first=await (await call(path,{cookie:a.cookie,body:{context:'home',team:'beta',id:b.out.id}})).json();assert.ok(first.intrusion);assert.deepEqual(Object.keys(first.intrusion).sort(),['generation','id','line','monster','state','week']);
 assert.equal((await (await call(path,{cookie:a.cookie,body:{context:'home'}})).json()).intrusion,null);
 assert.equal((await (await call(path,{cookie:b.cookie,body:{context:'home'}})).json()).intrusion,null);
 await call(pref,{cookie:a.cookie,body:{enabled:false}});
 assert.equal((await (await call(pref,{cookie:a.cookie})).json()).enabled,false);
 assert.equal((await (await call(pref,{cookie:b.cookie})).json()).enabled,true);
 const alice=(await (await call('/api/auth/me',{cookie:a.cookie})).json()).id;
 assert.equal((await call('/api/auth/delete',{cookie:a.cookie,body:{confirm:'Alice'}})).status,200);
 assert.equal(await hubs.get('accounts:v1').accounts.storage.get(intrusionKey(alice)),undefined);
});
