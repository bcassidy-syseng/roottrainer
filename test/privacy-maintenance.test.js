import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,ADMIN} from './helpers/worker-env.js';
const headers={Authorization:'Bearer '+ADMIN}, DAY=86400000;
const admin=(call,path,body)=>call('/api/admin/'+path+'?team=alpha',{headers,...(body!==undefined?{body}:{})});
const idFor=async(call,cookie)=>(await (await call('/api/auth/me',{cookie})).json()).id;

test('expiry preview is read-only and persisted sweep advances beyond a full first page',async()=>{
 const {call,join,hubs}=setup();
 const a=await join('Alice'),id=await idFor(call,a.cookie);
 const account=hubs.get('accounts:v1').accounts,st=account.storage;
 const now=Date.now()+DAY;
 account.now=()=>now;
 for(let i=0;i<64;i++)await st.put('fail:'+String(i).padStart(3,'0'),{until:now+DAY,count:1});
 await st.put('fail:999',{until:now-1,count:1});
 await st.put('invite:old',{team:'alpha',expires:now-31*DAY});
 await st.put('invites:alpha',['old']);
 await st.put('lesson-progress:'+id,{lessons:{saved:{completed:true}}});
 const before=structuredClone(st.m);
 const preview=await admin(call,'maintenance/preview');
 assert.equal(preview.status,200);
 assert.equal((await preview.json()).sample['fail:'].more,true);
 assert.deepEqual(st.m,before,'preview must not mutate storage');
 assert.equal((await call('/api/admin/maintenance/run?team=alpha',{body:{}})).status,403);
 assert.equal((await admin(call,'maintenance/run',{})).status,200);
 assert.ok(await st.get('fail:999'),'first page did not reach later key');
 assert.equal(await st.get('invite:old'),undefined);
 assert.deepEqual(await st.get('invites:alpha'),[]);
 assert.equal((await admin(call,'maintenance/run',{})).status,200);
 assert.equal(await st.get('fail:999'),undefined);
 assert.ok(await st.get('fail:000'),'unexpired rows preserved');
 assert.ok(await st.get('lesson-progress:'+id),'learning records have no new TTL');
});

test('authenticated account activity retries pending deletion without a cron; throttle persists',async()=>{
 const {call,join,hubs,env}=setup();
 const a=await join('Alice'),b=await join('Bob'),id=await idFor(call,a.cookie);
 await call('/api/progress',{cookie:a.cookie});
 const ts=hubs.get('team:alpha').hub.storage;
 await ts.put('p:'+id,{name:'Alice'});
 const get=env.HUB.get;
 let fail=true;
 env.HUB.get=n=>{const stub=get(n);return {fetch:(url,init)=>fail&&n==='team:alpha'&&new URL(url).pathname==='/forget'?Promise.resolve(Response.json({ok:false},{status:503})):stub.fetch(url,init)};};
 assert.equal((await call('/api/auth/delete',{cookie:a.cookie,body:{confirm:'Alice'}})).status,202);
 fail=false;
 const work=[],context={waitUntil:p=>work.push(p)};
 assert.equal((await call('/api/auth/me',{cookie:b.cookie,context})).status,200);
 assert.equal(work.length,1);await Promise.all(work);
 assert.equal(await ts.get('p:'+id),undefined);
 assert.deepEqual((await (await admin(call,'deletions')).json()).pending,[]);
 const account=hubs.get('accounts:v1').accounts;
 assert.deepEqual(await account.maintenanceClaim(),{ok:true,skipped:true});
});

test('recovery ledger and hold protect a simulated restored account and team',async()=>{
 const {call,join,hubs,env}=setup();
 const a=await join('Alice'),id=await idFor(call,a.cookie);
 await call('/api/progress',{cookie:a.cookie});
 const as=hubs.get('accounts:v1').accounts.storage,ts=hubs.get('team:alpha').hub.storage;
 const acct=await as.get('acct:'+id),session=await as.get('session:'+acct.sessions[0]);
 assert.equal((await call('/api/auth/delete',{cookie:a.cookie,body:{confirm:'Alice'}})).status,200);
 const ledger=await (await admin(call,'recovery/ledger')).json();
 assert.equal(ledger.entries[0].id,id);
 assert.equal((await admin(call,'recovery/reconcile',ledger.entries[0])).status,409);
 // Simulate records from a restore; the independent saved ledger is the source.
 await as.delete('deleted:'+id);
 await as.put('acct:'+id,acct);
 await as.put('session:'+acct.sessions[0],session);
 await ts.put('p:'+id,{name:'Alice'});
 env.ROOTTRAINER_RECOVERY_HOLD='1';
 assert.equal((await call('/api/auth/me',{cookie:a.cookie})).status,503);
 assert.equal((await call('/api/auth/join',{body:{name:'Someone',invite:'x'}})).status,503);
 assert.equal((await call('/api/admin/recovery/ledger?team=alpha')).status,403);
 assert.equal((await admin(call,'recovery/reconcile',ledger.entries[0])).status,200);
 assert.equal(await as.get('acct:'+id),undefined);
 assert.equal(await ts.get('p:'+id),undefined);
 env.ROOTTRAINER_RECOVERY_HOLD='0';
 assert.equal((await call('/api/auth/me',{cookie:a.cookie})).status,401);
});
