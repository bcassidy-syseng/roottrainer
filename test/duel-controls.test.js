import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,ADMIN} from './helpers/worker-env.js';
test('own participation is private across linked sessions, modes and team policy; declines remain available',async()=>{
 const {call,join,cookieOf,hubs}=setup();
 const a=await join('Alice','alpha'),b=await join('Bob','alpha'),c=await join('Carol','alpha'),outside=await join('Outside','beta');
 const read=async(path,cookie)=>{const r=await call(path,{cookie});assert.equal(r.status,200,path);assert.equal(r.headers.get('Cache-Control'),'no-store');return r.json();};
 const me=cookie=>read('/api/auth/me',cookie);
 const aId=(await me(a.cookie)).id,bId=(await me(b.cookie)).id,oId=(await me(outside.cookie)).id;
 const pref='/api/duels/preference';
 const save=async(cookie,enabled)=>{const r=await call(pref,{cookie,body:{enabled,id:aId}});assert.equal(r.status,200);return r.json();};
 const send=(cookie,to)=>call('/api/duels',{cookie,body:{to,category:'mixed',recipient:{id:to,name:'Spoof'},enabled:true}});
 assert.equal((await call(pref)).status,401);
 assert.equal((await call(pref,{cookie:b.cookie,body:{enabled:'false'}})).status,400);
 assert.equal((await call(pref,{cookie:b.cookie,body:{enabled:false},origin:'https://evil.example'})).status,403);
 assert.deepEqual(await read(pref,b.cookie),{enabled:true});
 const code=(await (await call('/api/auth/link',{cookie:b.cookie,body:{}})).json()).code;
 const claimed=await call('/api/auth/link/claim',{body:{link:code}});assert.equal(claimed.status,200);
 const linked=cookieOf(claimed);
 assert.equal((await call('/api/admin/developer?team=alpha',{body:{id:aId,action:'grant'},headers:{Authorization:'Bearer '+ADMIN}})).status,200);
 for(const mode of ['collaborative','friendly','competitive']){
  assert.equal((await call('/api/teams/competition',{cookie:a.cookie,body:{team:'alpha',mode}})).status,200);
  const before=await read('/api/duels',a.cookie);
  assert.ok(before.friends.some(x=>x.id===bId));
  assert.deepEqual(await save(linked,false),{enabled:false});
  assert.deepEqual(await read(pref,b.cookie),{enabled:false});
  assert.deepEqual(await read(pref+'?id='+bId,a.cookie),{enabled:true});
  assert.deepEqual((await read('/api/duels',a.cookie)).friends,before.friends);
  const denied=await send(a.cookie,bId),otherDenied=await send(a.cookie,oId);
  assert.equal(denied.status,400);assert.equal(otherDenied.status,400);
  assert.deepEqual(await denied.json(),await otherDenied.json());
  assert.deepEqual(await save(b.cookie,true),{enabled:true});
 }
 const created=await send(a.cookie,bId);assert.equal(created.status,201);
 const d=(await created.json()).duel;
 assert.equal(d.opponent.name,'Bob');
 for(const cookie of [c.cookie,outside.cookie]){
  assert.equal((await call('/api/duels/'+d.id,{cookie})).status,404);
  assert.equal((await call('/api/duels/'+d.id+'/decline',{cookie,body:{}})).status,404);
 }
 assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['practice']}})).status,200);
 assert.equal((await send(a.cookie,bId)).status,403);
 assert.equal((await call('/api/rounds',{cookie:b.cookie,body:{category:'duel',from:d.id}})).status,403);
 const history=await read('/api/duels',b.cookie);
 assert.equal(history.enabled,false);assert.deepEqual(history.friends,[]);assert.equal(history.duels[0].canPlay,false);assert.equal(history.duels[0].canDecline,true);
 assert.deepEqual(await save(b.cookie,false),{enabled:false});
 const decline=await call('/api/duels/'+d.id+'/decline',{cookie:b.cookie,body:{}});assert.equal(decline.status,200);assert.equal((await decline.json()).duel.status,'declined');
 const storage=hubs.get('team:alpha').hub.storage;
 assert.equal(await storage.get('duel-pref:'+bId),false);
 assert.equal((await call('/api/auth/delete',{cookie:b.cookie,body:{confirm:'Bob'}})).status,200);
 assert.equal(await storage.get('duel-pref:'+bId),undefined);
 assert.equal((await call(pref,{cookie:linked})).status,401);
});
