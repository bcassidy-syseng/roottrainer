import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {randomUUID} from 'node:crypto';
import {setup,ADMIN} from './helpers/worker-env.js';
import {OFFLINE_LEASE,OFFLINE_SYNC_WINDOW} from '../src/offline-learning.js';

test('offline packs are authorized, session scoped, version checked, and replay is monotonic',async()=>{
 const {call,join,hubs,cookieOf}=setup();
 const a=await join('Alice','alpha'),b=await join('Bob','alpha'),outside=await join('Outside','beta');
 const status=async(cookie,path='/api/offline/status')=>{const res=await call(path,{cookie});assert.equal(res.status,200);assert.equal(res.headers.get('Cache-Control'),'no-store');return res.json();};
 assert.equal((await call('/api/offline/pack')).status,401);
 const who=await status(a.cookie),pack=await status(a.cookie,'/api/offline/pack');
 assert.equal(pack.binding,who.binding);assert.equal(pack.id,who.id);assert.ok(pack.expires-pack.issued<=OFFLINE_LEASE);
 assert.equal(pack.content.reference.entries.length,51);assert.ok(pack.content.lessons.items.length>0);
 assert.deepEqual(Object.keys(pack.content).sort(),['lessons','reference']);
 for(const secret of ['name','recovery','token','session','scores','favorites','progress','players'])assert.equal(Object.hasOwn(pack,secret),false);
 const [l,l2,l3]=pack.content.lessons.items;
 const check=(lesson,extra={})=>({lesson:lesson.id,choice:lesson.check.correct,version:lesson.version,...extra});
 const payload={id:pack.id,team:pack.team,binding:pack.binding,issued:pack.issued,expires:pack.expires,grant:pack.grant,lessonAccess:true,checks:[check(l),check(l2,{version:'0'.repeat(64)}),check(l3,{choice:(l3.check.correct+1)%l3.check.options.length})]};
 const post=(cookie,body=payload,options={})=>call('/api/offline/sync',{cookie,body,...options});
 for(const cookie of [b.cookie,outside.cookie])assert.equal((await post(cookie)).status,403);
 assert.equal((await post(a.cookie,payload,{origin:'https://evil.example'})).status,403);
 assert.equal((await post(a.cookie,{...payload,grant:'0'.repeat(64)})).status,400);
 assert.equal((await post(a.cookie,{...payload,checks:[check(l),check(l)]})).status,400);
 const code=(await (await call('/api/auth/link',{cookie:a.cookie,body:{}})).json()).code;
 const claimed=await call('/api/auth/link/claim',{body:{link:code}});assert.equal(claimed.status,200);
 const linked=cookieOf(claimed);
 assert.notEqual((await status(linked)).binding,who.binding);
 assert.equal((await post(linked)).status,403);
 // Complete online before replay: an older offline check must not regress it.
 assert.equal((await call('/api/lessons/progress',{cookie:a.cookie,body:{action:'answer',lesson:l.id,choice:l.check.correct,revision:0}})).status,200);
 const storage=hubs.get('accounts:v1').accounts.storage,key='lesson-progress:'+who.id;
 const before=await storage.get(key);
 const res=await post(a.cookie);assert.equal(res.status,200);const result=await res.json();
 assert.deepEqual(result.accepted,[l.id]);assert.deepEqual(result.rejected,[l2.id,l3.id]);
 assert.deepEqual(await storage.get(key),before);
 const fresh={...payload,checks:[check(l2)]};
 assert.equal((await post(a.cookie,fresh)).status,200);
 const after=await storage.get(key);assert.equal(after.lessons[l2.id].completed,true);
 assert.equal((await post(a.cookie,fresh)).status,200);assert.deepEqual(await storage.get(key),after);
 assert.equal((await status(b.cookie,'/api/lessons/progress')).progress.lessons[l2.id],undefined);
 const accounts=hubs.get('accounts:v1').accounts,clock=accounts.now;
 accounts.now=()=>pack.issued+OFFLINE_LEASE+1000;
 assert.equal((await post(a.cookie,fresh)).status,200);
 accounts.now=()=>pack.issued+OFFLINE_SYNC_WINDOW+1000;
 assert.equal((await post(a.cookie,fresh)).status,400);accounts.now=clock;
 assert.equal((await call('/api/admin/developer?team=alpha',{body:{id:who.id,action:'grant'},headers:{Authorization:'Bearer '+ADMIN}})).status,200);
 assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['reference']}})).status,200);
 const limited=await status(a.cookie,'/api/offline/pack');assert.deepEqual(Object.keys(limited.content),['reference']);
 assert.equal((await post(a.cookie,fresh)).status,403);
 assert.equal((await call('/api/teams/features',{cookie:a.cookie,body:{team:'alpha',enabled:['lessons']}})).status,200);
 const lessonsOnly=await status(a.cookie,'/api/offline/pack');assert.deepEqual(Object.keys(lessonsOnly.content),['lessons']);
 assert.equal((await post(a.cookie,{...fresh,issued:limited.issued,expires:limited.expires,grant:limited.grant})).status,400);
 assert.equal((await call('/api/auth/logout-all',{cookie:a.cookie,body:{}})).status,200);
 assert.equal((await post(a.cookie,fresh)).status,401);assert.equal((await call('/api/offline/pack',{cookie:linked})).status,401);
});

const code=readFileSync(new URL('../public/offline-store.js',import.meta.url),'utf8');
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
const boot=(local=storage(),session=storage())=>{
 const ctx={localStorage:local,sessionStorage:session,crypto:{randomUUID},Date};runInNewContext(code,ctx);return ctx.OfflineStore;
};
const now=Date.now(),id='1'.repeat(20),binding='a'.repeat(64),identity={id,team:'alpha',binding,features:{reference:true,lessons:true}},lesson={id:'test',version:'b'.repeat(64),check:{correct:1}};
const pack={...identity,ok:true,schema:1,issued:now,expires:now+OFFLINE_LEASE,grant:'c'.repeat(64),content:{lessons:{items:[lesson]},reference:{entries:[]}}};
test('tab isolation, expiry, minimal queue, account change and denied storage',()=>{
 const local=storage(),session=storage(),a=boot(local,session),b=boot(local);
 a.observe(identity);assert.equal(a.save(pack,identity),true);assert.equal(b.read(),null);
 assert.equal(a.queue('test',0),false);assert.equal(a.queue('test',1),true);assert.equal(a.queue('test',1),true);
 assert.equal(a.read().checks.length,1);assert.equal(a.save(pack,identity),false);
 const expired=a.read(now+OFFLINE_LEASE+1000);assert.equal(expired.content,null);assert.equal(expired.checks.length,1);
 assert.equal(a.read(now+OFFLINE_SYNC_WINDOW+1000),null);
 a.observe(identity);assert.equal(a.save(pack,identity),true);b.observe({...identity,id:'2'.repeat(20)});assert.equal(a.read(),null);
 a.observe(identity);assert.equal(a.save(pack,identity),true);b.invalidate();assert.equal(a.read(),null);
 a.observe(identity);assert.equal(a.save(pack,identity),true);b.observe({...identity,features:{reference:true,lessons:false}});assert.equal(a.read(),null);
 a.observe(identity);assert.equal(a.save(pack,identity),true);assert.equal(a.read(now-1000),null,'clock rollback fails closed');
 const denied=boot({getItem(){throw Error('blocked')},setItem(){throw Error('blocked')},removeItem(){}});
 assert.equal(denied.observe(identity),null);assert.equal(denied.save(pack,identity),false);assert.equal(denied.read(),null);
});
test('public offline scripts parse and service worker caches only the static shell',()=>{
 for(const file of ['offline-store.js','offline-workspace.js','sw.js','app.js','sounds.js'])assert.doesNotThrow(()=>new Script(readFileSync(new URL('../public/'+file,import.meta.url),'utf8')));
 const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 assert.match(sw,/const SHELL=\['\/offline.html','\/offline-store.js','\/offline-workspace.js','\/sounds.js'\]/);
 assert.match(sw,/credentials:'omit'/);
 assert.match(sw,/u.pathname.startsWith\('\/api\/'\)/);
});

test('offline navigation rewraps a cached canonical-redirect response without losing security headers',async()=>{
 const handlers={};
 const csp="default-src 'self'; script-src 'self'; object-src 'none'";
 const cached=new Response('<h1>Offline learning</h1>',{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff'}});
 // Match Cloudflare's /offline.html -> /offline response metadata.
 Object.defineProperties(cached,{redirected:{value:true},url:{value:'https://roottrainer.app/offline'}});
 const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
 runInNewContext(sw,{URL,Headers,Request,Response,
  self:{location:{origin:'https://roottrainer.app'},addEventListener:(event,fn)=>handlers[event]=fn},
  caches:{open:async()=>({match:async key=>{assert.equal(key,'/offline.html');return cached;}})},
  fetch:async()=>{throw new TypeError('Network disconnected');}
 });
 let result;
 handlers.fetch({request:{url:'https://roottrainer.app/',method:'GET',mode:'navigate',redirect:'manual'},respondWith:p=>{result=p;}});
 const response=await result;
 assert.notEqual(response,cached);
 assert.equal(response.redirected,false);
 assert.equal(response.url,'');
 assert.equal(response.status,200);
 assert.equal(response.headers.get('Content-Security-Policy'),csp);
 assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');
 assert.equal(await response.text(),'<h1>Offline learning</h1>');
 // Neither protected module navigations nor API requests are served the shell.
 for(const path of ['/api/offline/status','/lessons.mjs','/reference.mjs']){
  let intercepted=false;
  handlers.fetch({request:{url:'https://roottrainer.app'+path,method:'GET',mode:'navigate'},respondWith:()=>{intercepted=true;}});
  assert.equal(intercepted,false,path);
 }
});
