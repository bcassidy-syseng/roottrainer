import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,ADMIN} from './helpers/worker-env.js';
const headers={Authorization:'Bearer '+ADMIN};
const action=(call,id,action,team='alpha',h=headers)=>call('/api/admin/incident/account?team='+team,{headers:h,body:{id,action}});
const identity=async(call,cookie)=>(await (await call('/api/auth/me',{cookie})).json()).id;
test('operator can contain a single compromised account without deleting progress',async()=>{
 const {call,join,hubs}=setup();
 const a=await join('Alice'),b=await join('Bob'),id=await identity(call,a.cookie);
 const st=hubs.get('accounts:v1').accounts.storage;
 await st.put('lesson-progress:'+id,{lessons:{synthetic:{completed:true}}});
 const link=await (await call('/api/auth/link',{cookie:a.cookie,body:{}})).json();
 assert.equal(link.ok,true);
 const recover=await call('/api/auth/recover',{body:{recovery:a.recovery}});
 assert.equal(recover.status,200);
 const second=recover.headers.get('Set-Cookie').split(';')[0];
 assert.equal((await call('/api/admin/developer?team=alpha',{headers,body:{id,action:'grant'}})).status,200);
 assert.equal((await action(call,id,'suspend','alpha',{})).status,403);
 assert.equal((await action(call,id,'suspend','beta')).status,404);
 assert.equal((await action(call,id,'suspend')).status,200);
 assert.equal((await action(call,id,'suspend')).status,200);
 assert.deepEqual(await (await action(call,id,'status')).json(),{ok:true,suspended:true});
 assert.equal((await call('/api/auth/me',{cookie:a.cookie})).status,401);
 assert.equal((await call('/api/auth/me',{cookie:second})).status,401);
 assert.equal((await call('/api/auth/recover',{body:{recovery:a.recovery}})).status,403);
 assert.notEqual((await call('/api/auth/link/claim',{body:{link:link.code}})).status,200);
 assert.equal((await call('/api/admin/developer?team=alpha',{headers,body:{id,action:'grant'}})).status,404);
 assert.equal((await st.get('lesson-progress:'+id)).lessons.synthetic.completed,true);
 assert.equal((await call('/api/auth/me',{cookie:b.cookie})).status,200);
 assert.equal((await action(call,id,'release')).status,200);
 // Simulates the owner having verified the old recovery factor is still safe.
 const next=await call('/api/auth/recover',{body:{recovery:a.recovery}});
 assert.equal(next.status,200);
 const cookie=next.headers.get('Set-Cookie').split(';')[0];
 assert.equal((await call('/api/teams',{cookie})).status,403);
 assert.equal((await call('/api/auth/me',{cookie:a.cookie})).status,401);
});
test('incident hold stops ordinary API and protected asset access, including recovery replay',async()=>{
 const {call,join,env}=setup();
 const a=await join('Alice'),id=await identity(call,a.cookie);
 env.ROOTTRAINER_INCIDENT_HOLD='1';
 for(const path of ['/api/auth/me','/api/progress','/lessons.mjs','/reference.mjs','/api/admin/members?team=alpha']){
  const res=await call(path,{cookie:a.cookie,headers});
  assert.equal(res.status,503,path);
  assert.equal(res.headers.get('Retry-After'),'300');
 }
 assert.equal((await call('/api/auth/join',{body:{name:'Test',invite:'bad'}})).status,503);
 assert.equal((await call('/api/health')).status,200);
 assert.equal((await action(call,id,'status','alpha',{})).status,403);
 assert.equal((await action(call,id,'suspend')).status,200);
 assert.equal((await call('/api/admin/recovery/reconcile?team=alpha',{headers,body:{id,requested:Date.now()}})).status,503);
 env.ROOTTRAINER_RECOVERY_HOLD='1';
 assert.equal((await call('/api/admin/recovery/reconcile?team=alpha',{headers,body:{id,requested:Date.now()}})).status,503);
 env.ROOTTRAINER_INCIDENT_HOLD='0';
 assert.equal((await call('/api/auth/me',{cookie:a.cookie})).status,503);
 env.ROOTTRAINER_RECOVERY_HOLD='0';
 assert.equal((await call('/api/auth/me',{cookie:a.cookie})).status,401);
});
