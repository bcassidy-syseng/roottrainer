import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../src/hub.js';
import { makePool } from '../src/questions.js';
const bank = (cat, n) => Array.from({length:n},(_,i)=>({id:cat+'-'+i,category:cat,difficulty:1,q:'Question '+i,answers:['a','b','c','d'],reviewed:true}));
function setup() {
 const m=new Map(), storage={get:async k=>structuredClone(m.get(k)),put:async(k,v)=>m.set(k,structuredClone(v)),delete:async k=>m.delete(k)};
 const hub=new Hub({storage,pool:makePool([bank('linux-cli',12),bank('linux-admin',12)])});
 return {hub,storage};
}
test('unique answers count once; wrong answers count; reset keeps other category and records',async()=>{
 const {hub,storage}=setup(), p='p';
 await storage.put('p:p',{rounds:9,answered:90,right:70,points:100,best:{}});
 for(const id of hub.pool.byCategory['linux-cli']) await hub.prestigeAnswer(p,hub.pool.byId[id],false);
 await hub.prestigeAnswer(p,hub.pool.byId['linux-cli-0'],true);
 await hub.prestigeAnswer(p,hub.pool.byId['linux-admin-0'],true);
 let v=await hub.prestige(p); assert.equal(v.categories['linux-cli'].seen,12);assert.equal(v.categories['linux-cli'].right,1);assert.equal(v.categories['linux-cli'].ready,true);
 assert.ok((await hub.claimPrestige(p,'linux-cli',0)).ok);
 assert.equal((await hub.claimPrestige(p,'linux-cli',0)).repeat,true);
 v=await hub.prestige(p);assert.equal(v.categories['linux-cli'].rank,1);assert.equal(v.categories['linux-cli'].seen,0);assert.equal(v.categories['linux-admin'].seen,1);
 assert.equal((await storage.get('p:p')).points,100);
 assert.ok((await hub.equipPrestige(p,'linux-cli',2)).error);
});
test('first cycle backfills answered records only and prioritizes remaining questions',async()=>{
 const {hub,storage}=setup();
 await storage.put('ach:p',{q:{'linux-cli-0':{s:1,lr:2,ok:2},'linux-cli-1':{s:0,lr:2}}});
 const v=await hub.prestige('p');assert.equal(v.categories['linux-cli'].seen,1);
 assert.ok(!(await hub.pick('p','linux-cli')).includes('linux-cli-0'));
 assert.ok((await hub.claimPrestige('p','linux-cli',0)).error);
});
test('eligibility survives added questions and claim is blocked by an open round',async()=>{
 const {hub,storage}=setup();
 for(const id of hub.pool.byCategory['linux-cli']) await hub.prestigeAnswer('p',hub.pool.byId[id],true);
 hub.pool.byCategory['linux-cli'].push('linux-cli-new');hub.pool.byId['linux-cli-new']={id:'linux-cli-new',category:'linux-cli'};
 assert.equal((await hub.prestige('p')).categories['linux-cli'].ready,true);
 await storage.put('open:p','r');await storage.put('round:r',{id:'r'});
 assert.ok((await hub.claimPrestige('p','linux-cli',0)).error);
 await storage.delete('open:p');
 assert.ok((await hub.claimPrestige('p','linux-cli',0)).ok);
 assert.equal((await hub.prestige('p')).categories['linux-cli'].of,13);
});
test('two claims at once (a double tap, a retry) raise the rank once; both are told it worked', async () => {
 const {hub} = setup();
 for (const id of hub.pool.byCategory['linux-cli']) await hub.prestigeAnswer('p', hub.pool.byId[id], true);
 const [a, b] = await Promise.all([hub.claimPrestige('p', 'linux-cli', 0), hub.claimPrestige('p', 'linux-cli', 0)]);
 assert.ok(a.ok && b.ok, JSON.stringify([a, b]));
 const v = await hub.prestige('p');
 assert.equal(v.categories['linux-cli'].rank, 1);
 assert.equal(v.total, 1);
 assert.deepEqual(v.equipped, { category: 'linux-cli', rank: 1 });
 // A stale retry from before the claim can't skip a cycle.
 assert.ok((await hub.claimPrestige('p', 'linux-cli', 0)).repeat);
 assert.ok((await hub.claimPrestige('p', 'linux-cli', 1)).error, 'rank 2 needs the next cycle completed');
});
test('starting a round reads Prestige without writing it', async () => {
 const {hub, storage} = setup();
 await hub.pick('p', 'linux-cli');
 assert.equal(await storage.get('prestige:p'), undefined);
});
