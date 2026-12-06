import {test} from 'node:test';
import assert from 'node:assert/strict';
import {REFERENCE_ENTRIES,REFERENCE_GROUPS,REFERENCE_ALIASES,REFERENCE_RECIPES,REFERENCE_TOPIC_LINKS,REFERENCE_LESSON_LINKS,findReferences,findRecipes} from '../public/reference.mjs';
import {LESSONS} from '../public/lessons.mjs';
import {CATEGORY} from '../src/questions.js';
import {setup,ADMIN} from './helpers/worker-env.js';

test('authored intent aliases return relevant commands and honor category filters',()=>{
 const cases=[['disk full','inode-usage'],['SSH permission denied','ssh-agent'],['DNS not resolving','dns-query'],['service down','service-status'],['slow boot','boot-chain'],['ansible dry run','check-mode']];
 for(const [query,id] of cases)assert.ok(findReferences(query).some(e=>e.id===id),query);
 assert.ok(findReferences('how do I check disk full').some(e=>e.id==='filesystem-usage'));
 assert.ok(findReferences('no space','storage').some(e=>e.id==='filesystem-usage'));
 assert.deepEqual(findReferences('disk full','ssh'),[]);
 assert.deepEqual(findReferences('arbitrary unmatched task'),[]);
 const ids=new Set(REFERENCE_ENTRIES.map(e=>e.id));
 assert.ok(Object.keys(REFERENCE_ALIASES).every(id=>ids.has(id)));
});
test('recipes contain ordered existing non-change commands, safety guidance and valid learning links',()=>{
 const byId=new Map(REFERENCE_ENTRIES.map(e=>[e.id,e]));
 assert.equal(new Set(REFERENCE_RECIPES.map(r=>r.id)).size,7);
 for(const r of REFERENCE_RECIPES){
  assert.ok(REFERENCE_GROUPS[r.category]&&CATEGORY[r.topic]);assert.ok(r.intro.length>30&&r.stop.length>30);
  assert.ok(r.steps.length>=3);assert.equal(new Set(r.steps.map(s=>s[0])).size,r.steps.length);
  for(const [id,why] of r.steps){assert.ok(byId.has(id));assert.notEqual(byId.get(id).kind,'change');assert.ok(why.length>20);assert.ok(byId.get(id).note);}
 }
 assert.deepEqual(findRecipes('disk full').map(r=>r.id),['disk-full']);
 assert.deepEqual(findRecipes('disk full','ssh'),[]);
 assert.deepEqual(REFERENCE_RECIPES.find(r=>r.id==='ssh-failure').steps.map(s=>s[0]),['ssh-client-config','ssh-agent','ssh-verbose','ssh-validate']);
 for(const [group,topic] of Object.entries(REFERENCE_TOPIC_LINKS))assert.ok(REFERENCE_GROUPS[group]&&CATEGORY[topic]);
 assert.equal(Object.keys(REFERENCE_TOPIC_LINKS).length,Object.keys(REFERENCE_GROUPS).length);
 for(const [id,lesson] of Object.entries(REFERENCE_LESSON_LINKS))assert.ok(byId.has(id)&&LESSONS.some(l=>l.id===lesson));
});

test('favorites persist across linked sessions, merge desired-state writes and respect account/policy/deletion',async()=>{
 const {call,join,cookieOf,hubs}=setup();
 const a=await join('Alice','alpha'),b=await join('Bob','alpha'),c=await join('Carol','beta');
 const path='/api/reference/favorites',req=(cookie,body,url=path)=>call(url,{cookie,body});
 const get=async(cookie,url=path)=>{const res=await req(cookie,undefined,url);assert.equal(res.status,200);assert.equal(res.headers.get('Cache-Control'),'no-store');return (await res.json()).favorites;};
 const post=async(cookie,id,favorite)=>{const res=await req(cookie,{id,favorite});assert.equal(res.status,200);return (await res.json()).favorites;};
 const id=(await (await call('/api/auth/me',{cookie:a.cookie})).json()).id;
 assert.equal((await req('')).status,401);
 assert.equal((await call(path,{cookie:a.cookie,origin:'https://evil.example',body:{id:'memory',favorite:true}})).status,403);
 for(const invalid of [null,{}, {id:'constructor',favorite:true},{id:'memory',favorite:'true'},{id:'missing',favorite:true}])assert.equal((await req(a.cookie,invalid)).status,400);
 assert.deepEqual(await get(a.cookie),[]);
 assert.deepEqual(await post(a.cookie,'memory',true),['memory']);
 const link=(await (await call('/api/auth/link',{cookie:a.cookie,body:{}})).json()).code;
 const claim=await call('/api/auth/link/claim',{body:{link}});assert.equal(claim.status,200);
 const other=cookieOf(claim);
 assert.deepEqual(await get(other),['memory']);
 assert.deepEqual(await post(other,'unit-journal',true),['memory','unit-journal']);
 assert.deepEqual(await post(a.cookie,'memory',true),['memory','unit-journal']);
 assert.deepEqual(await post(a.cookie,'memory',false),['unit-journal']);
 assert.deepEqual(await post(other,'memory',false),['unit-journal']);
 assert.deepEqual(await get(b.cookie,path+'?id='+id),[]);assert.deepEqual(await get(c.cookie),[]);
 assert.equal((await req(b.cookie,{id:'memory',favorite:true,player:id})).status,200);
 assert.deepEqual(await get(a.cookie),['unit-journal']);
 const grant=await call('/api/admin/developer?team=alpha',{body:{id,action:'grant'},headers:{Authorization:'Bearer '+ADMIN}});assert.equal(grant.status,200);
 assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['practice']}})).status,200);
 assert.equal((await req(a.cookie)).status,403);assert.equal((await req(other,{id:'memory',favorite:true})).status,403);
 assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['reference']}})).status,200);
 assert.deepEqual(await get(other),['unit-journal']);
 const storage=hubs.get('accounts:v1').accounts.storage;
 assert.ok(await storage.get('reference-favorites:'+id));
 assert.equal((await call('/api/auth/delete',{cookie:a.cookie,body:{confirm:'Alice'}})).status,200);
 assert.equal(await storage.get('reference-favorites:'+id),undefined);assert.equal((await req(other)).status,401);
 assert.deepEqual(await get(b.cookie),['memory']);
 const bId=(await (await call('/api/auth/me',{cookie:b.cookie})).json()).id;
 assert.equal((await call('/api/admin/members/remove?team=alpha',{body:{id:bId},headers:{Authorization:'Bearer '+ADMIN}})).status,200);
 assert.equal(await storage.get('reference-favorites:'+bId),undefined);
});
