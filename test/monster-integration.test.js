import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {accountExport,teamExport} from '../src/privacy-export.js';
import {memoryStorage} from './helpers/worker-env.js';
const file=path=>new URL('../'+path,import.meta.url);
test('integration includes all eleven original assets, portal, audio and current question layout',()=>{
 const app=readFileSync(file('public/app.js'),'utf8');
 for(const id of ['automation-hydra','bastion-behemoth','cache-mimic','deadlock-twins','incident-devourer','kernel-golem','log-lich','null-sovereign','packet-wraith','purrminator','root-revenant']){
  assert.ok(existsSync(file('public/assets/monsters/'+id+'.webp')),id);
 }
 for(const part of ['#/account/monsters','Monster Portal','question-timer-slot','question-context','quickSound()','LEGAL_LINK'])assert.ok(app.includes(part),part);
 assert.ok(existsSync(file('public/sounds.js')));
});
test('monster exports contain personal charge and preference data but no internal receipts',async()=>{
 const store=memoryStorage(),id='10000000000000000001';
 const r={seen:{'kernel-heart':2},charges:{'kernel-heart':1},equipped:{'kernel-heart':true},receipts:['secret-internal-receipt']};
 await store.put('relics:'+id,r);
 await store.put('relic-seal:'+id,{seen:{'devourer-seal':1},charges:{'devourer-seal':1},equipped:{},receipts:['secret-internal-seal']});
 await store.put('encounter-intrusion:'+id,{enabled:false,count:2,lastAt:100,private:'secret-internal-taunt'});
 const acct=await accountExport(store,{id,team:'alpha',name:'Test'});
 const team=await teamExport(store,id);
 assert.equal(acct.monsterIntrusions.enabled,false);
 assert.equal(acct.seal[0].id,'devourer-seal');
 assert.equal(team.relics[0].charges,1);
 assert.doesNotMatch(JSON.stringify({acct,team}),/secret-internal/);
});
