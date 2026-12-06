import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Accounts} from '../src/accounts.js';
import {memoryStorage,fixtureInvite,INVITES,setup} from './helpers/worker-env.js';
import {TERMS_REGISTRY,currentTerms,validAcceptance,termsStatus,termsAllows} from '../src/terms.js';

const text='Synthetic test Terms — not production policy.';
const digest=createHash('sha256').update(text,'utf8').digest('hex');
const registry={active:'test-v1',documents:{'test-v1':{text,digest,effective:'2026-12-06'}}};
const agreement={agreed:true,version:registry.active,digest};
const env={ROOTTRAINER_INVITES:JSON.stringify(INVITES)};
const policy=currentTerms(registry);
test('Terms registry remains inactive until reviewed documents are supplied; all configured versions bind their exact UTF-8 bytes',()=>{
 assert.equal(currentTerms({active:null,documents:{}}),null);
 for(const [version,doc] of Object.entries(TERMS_REGISTRY.documents)){
  assert.ok(currentTerms({active:version,documents:TERMS_REGISTRY.documents}));
  assert.equal(doc.digest,createHash('sha256').update(doc.text,'utf8').digest('hex'));
 }
});
test('new account agreement must match current server version and digest before invite consumption',async()=>{
 const st=memoryStorage(),a=new Accounts(st,env,{termsRegistry:registry});
 const invite=await fixtureInvite(a,'alpha');
 const input={name:'Alice',invite,ip:'203.0.113.7'};
 for(const acceptance of [undefined,{...agreement,agreed:false},{...agreement,version:'old'},{...agreement,digest:'0'.repeat(64)}]){
  const denied=await a.join({...input,acceptance});assert.equal(denied.status,428);
  assert.equal((await st.list({prefix:'acct:'})).size,0);
 }
 const joined=await a.join({...input,acceptance:{...agreement,acceptedAt:1,id:'forged'}});
 assert.equal(joined.ok,true);
 const session=await a.session(joined.token);
 assert.equal(session.terms.required,false);
 const acct=await st.get('acct:'+session.id);
 assert.deepEqual(Object.keys(acct.termsReceipt).sort(),['acceptedAt','digest','version']);
 assert.equal(acct.termsReceipt.digest,digest);assert.notEqual(acct.termsReceipt.acceptedAt,1);
 const repeat=await a.acceptTerms(joined.token,agreement);assert.equal(repeat.ok,true);
 assert.deepEqual((await st.get('acct:'+session.id)).termsReceipt,acct.termsReceipt);
});
test('existing accounts require explicit acceptance only when active, and a revoked token cannot accept',async()=>{
 const st=memoryStorage(),a=new Accounts(st,env,{termsRegistry:{active:null,documents:{}}});
 const invite=await fixtureInvite(a,'alpha');
 const joined=await a.join({name:'Bob',invite,ip:'203.0.113.8'});
 assert.equal(joined.ok,true);
 assert.equal((await a.session(joined.token)).terms,undefined);
 assert.equal((await a.acceptTerms(joined.token,agreement)).status,409);
 a.termsRegistry=registry;
 const pending=await a.session(joined.token);assert.equal(pending.terms.required,true);
 assert.equal((await a.acceptTerms(joined.token,{...agreement,version:'old'})).status,428);
 assert.equal((await a.acceptTerms('0'.repeat(64),agreement)).status,401);
 assert.equal((await a.acceptTerms(joined.token,agreement)).ok,true);
 assert.equal((await a.session(joined.token)).terms.required,false);
 const exported=await a.exportPersonal(joined.token);assert.equal(exported.data.termsAcceptance.version,registry.active);
 await a.logout(joined.token);
 assert.equal((await a.acceptTerms(joined.token,agreement)).status,401);
});
test('pending agreement blocks ordinary learning and team activity but not rights and recovery paths',()=>{
 const pending=termsStatus(policy,null);
 for(const p of ['/api/me','/api/categories','/api/teams','/api/offline/pack','/lessons.mjs','/reference.mjs'])assert.equal(termsAllows(pending,p,'GET'),false);
 for(const p of ['/api/rounds','/api/offline/sync','/api/teams/update'])assert.equal(termsAllows(pending,p,'POST'),false);
 for(const p of ['/api/auth/me','/api/auth/privacy/export','/api/auth/passkeys'])assert.equal(termsAllows(pending,p,'GET'),true);
 for(const p of ['/api/auth/terms/accept','/api/auth/delete','/api/auth/recovery','/api/auth/logout-all','/api/auth/link'])assert.equal(termsAllows(pending,p,'POST'),true);
 assert.equal(termsAllows(null,'/api/me','GET'),true);
 assert.equal(validAcceptance(policy,{...agreement,agreed:'true'}),false);
});
test('unapproved draft Terms are not served by the inactive Worker',async()=>{
 if(TERMS_REGISTRY.active!==null)return;
 const {call,join}=setup();
 const publicTerms=await call('/api/legal/terms');assert.equal(publicTerms.status,200);
 assert.deepEqual(await publicTerms.json(),{terms:null});
 assert.equal((await call('/api/legal/terms/document?version=draft')).status,404);
 const player=await join('Terms fixture');
 assert.equal(player.res.status,201);
 assert.equal((await call('/api/auth/terms/accept',{cookie:player.cookie,body:agreement})).status,409);
 assert.equal((await call('/api/auth/me',{cookie:player.cookie})).status,200);
});
