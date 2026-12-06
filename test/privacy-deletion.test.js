import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,ADMIN} from './helpers/worker-env.js';
const headers={Authorization:'Bearer '+ADMIN};
const pending=(call,team='alpha')=>call('/api/admin/deletions?team='+team,{headers});
const retry=(call,id,team='alpha')=>call('/api/admin/members/remove?team='+team,{headers,body:{id}});
const identity=async(call,cookie)=>(await (await call('/api/auth/me',{cookie})).json()).id;

test('failed team cleanup stays pending, revokes access and can be retried safely by the operator',async()=>{
 const {call,join,hubs,env}=setup();
 const a=await join('Alice'), b=await join('Bob'), id=await identity(call,a.cookie), peer=await identity(call,b.cookie);
 await call('/api/progress',{cookie:a.cookie});
 const team=hubs.get('team:alpha'), ts=team.hub.storage, as=hubs.get('accounts:v1').accounts.storage;
 await ts.put('p:'+id,{name:'Alice',rounds:1});
 await ts.put('p:'+peer,{name:'Bob',rounds:2});
 await ts.put('round:orphan',{player:id});
 await ts.put('round:other',{player:peer});
 await ts.put('dscore:2026-01-01',{[id]:{name:'Alice',score:3},[peer]:{name:'Bob',score:4}});
 await ts.put('reports:question',[{player:id,note:'remove my note'},{player:peer,note:'keep this'}]);
 const original=env.HUB.get;
 let fail=true;
 env.HUB.get=n=>{
  const stub=original(n);
  return {fetch:(url,init)=>fail&&n==='team:alpha'&&new URL(url).pathname==='/forget'
    ?Promise.resolve(Response.json({error:'synthetic failure'},{status:503})):stub.fetch(url,init)};
 };
 const response=await call('/api/auth/delete',{cookie:a.cookie,body:{confirm:'Alice'}});
 assert.equal(response.status,202);
 assert.deepEqual(await response.json(),{ok:true,deleted:false,pending:true});
 assert.match(response.headers.get('Set-Cookie'),/Max-Age=0/);
 assert.equal(await as.get('acct:'+id),undefined);
 assert.equal((await call('/api/auth/me',{cookie:a.cookie})).status,401);
 assert.equal((await call('/api/auth/recover',{body:{recovery:a.recovery}})).status,403);
 assert.equal((await pending(call)).status,200);
 assert.equal((await (await pending(call)).json()).pending[0].id,id);
 assert.equal((await call('/api/admin/deletions?team=alpha')).status,403);
 assert.equal((await retry(call,id,'beta')).status,404);
 assert.ok(await ts.get('p:'+id),'team cleanup not yet done');
 fail=false;
 assert.equal((await retry(call,id)).status,200);
 assert.deepEqual((await (await pending(call)).json()).pending,[]);
 assert.equal(await ts.get('p:'+id),undefined);
 assert.equal(await ts.get('round:orphan'),undefined);
 assert.equal((await ts.get('round:other')).player,peer);
 assert.equal((await ts.get('p:'+peer)).rounds,2);
 assert.equal((await ts.get('dscore:2026-01-01'))[id].name,'Former player');
 assert.deepEqual(await ts.get('reports:question'),[{player:peer,note:'keep this'}]);
 const stale=await team.fetch(new Request('https://hub/start?id='+id,{method:'POST',body:JSON.stringify({category:'linux-cli'})}));
 assert.equal(stale.status,403);
 assert.equal((await retry(call,id)).status,200,'completed retry is harmless');
 assert.equal((await call('/api/auth/me',{cookie:b.cookie})).status,200);
});

test('large history is checkpointed rather than acknowledged before completion',async()=>{
 const {call,join,hubs}=setup();
 const a=await join('Alice'), id=await identity(call,a.cookie);
 await call('/api/progress',{cookie:a.cookie});
 const ts=hubs.get('team:alpha').hub.storage;
 for(let i=0;i<600;i++)await ts.put('dscore:'+String(i).padStart(4,'0'),{[id]:{name:'Alice',score:i}});
 const response=await call('/api/auth/delete',{cookie:a.cookie,body:{confirm:'Alice'}});
 assert.equal(response.status,202);
 assert.ok((await (await pending(call)).json()).pending.length);
 let status=202;
 for(let i=0;i<5&&status===202;i++)status=(await retry(call,id)).status;
 assert.equal(status,200);
 assert.equal((await ts.get('dscore:0599'))[id].name,'Former player');
 assert.deepEqual((await (await pending(call)).json()).pending,[]);
});
