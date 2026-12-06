import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,ADMIN} from './helpers/worker-env.js';

test('administration API denies ordinary members and revoked grants, without blocking personal account policy',async()=>{
 const {call,join}=setup();
 const dev=await join('Developer','alpha'),member=await join('Member','alpha'),other=await join('Other','beta');
 const get=async cookie=>{const r=await call('/api/auth/me',{cookie});assert.equal(r.status,200);return r.json();};
 const id=(await get(dev.cookie)).id;
 const endpoints=[
  ['/api/teams'],['/api/teams/members?team=beta'],
  ['/api/teams/create',{name:'Unauthorized team',developer:true}],
  ['/api/teams/update',{team:'beta',name:'Unauthorized rename'}],
  ['/api/teams/features',{team:'beta',enabled:[]}],
  ['/api/teams/encounters',{team:'beta',enabled:true}],
  ['/api/teams/competition',{team:'beta',mode:'competitive'}],
  ['/api/invites/teams'],['/api/invites?team=beta'],
  ['/api/invites',{kind:'personal',team:'beta',owner:true}],
  ['/api/invites/revoke',{team:'beta',iid:'bogus'}]
 ];
 const assertDenied=async(cookie,status)=>{for(const [path,body] of endpoints){const r=await call(path,{cookie,body});assert.equal(r.status,status,path);const data=await r.json();assert.ok(!data.teams&&!data.members&&!data.invites&&!data.code,path);}};
 await assertDenied('',401);await assertDenied(member.cookie,403);await assertDenied(other.cookie,403);await assertDenied(dev.cookie,403);
 const grant=action=>call('/api/admin/developer?team=alpha',{body:{id,action},headers:{Authorization:'Bearer '+ADMIN}});
 assert.equal((await grant('grant')).status,200);
 assert.equal((await call('/api/teams',{cookie:dev.cookie})).status,200);
 assert.equal((await call('/api/invites/teams',{cookie:dev.cookie})).status,200);
 assert.equal((await call('/api/teams/competition',{cookie:dev.cookie,body:{team:'alpha',mode:'friendly'}})).status,200);
 assert.equal((await call('/api/teams/features',{cookie:dev.cookie,body:{team:'alpha',enabled:['practice','lessons']}})).status,200);
 const policy=await get(member.cookie);
 assert.equal(policy.competitionMode,'friendly');assert.equal(policy.features.practice,true);assert.equal(policy.features.duels,false);assert.equal(policy.developer,undefined);
 assert.equal((await get(other.cookie)).competitionMode,'competitive');
 assert.equal((await call('/api/teams/features',{cookie:dev.cookie,origin:'https://evil.example',body:{team:'alpha',enabled:[]}})).status,403);
 assert.equal((await grant('revoke')).status,200);
 await assertDenied(dev.cookie,403);
 assert.equal((await get(dev.cookie)).developer,undefined);
 assert.equal((await get(dev.cookie)).competitionMode,'friendly');
 assert.equal((await call('/api/auth/passkeys',{cookie:dev.cookie})).status,200);
 assert.equal((await call('/api/auth/link',{cookie:dev.cookie,body:{}})).status,200);
});
