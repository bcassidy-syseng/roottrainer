import {test} from 'node:test';
import assert from 'node:assert/strict';
import {disclosureContact,securityResponse} from '../src/security-disclosure.js';
import {setup} from './helpers/worker-env.js';
const now=Date.parse('2026-12-06T00:00:00Z');
const config={ROOTTRAINER_SECURITY_CONTACT:'https://github.com/bcassidy-syseng/roottrainer/security/advisories/new',ROOTTRAINER_SECURITY_CONTACT_VERIFIED:'1',ROOTTRAINER_SECURITY_EXPIRES:'2027-06-01T00:00:00Z'};
const req=method=>new Request('https://roottrainer.app/.well-known/security.txt',{method});
test('verified security contact returns required RFC 9116 fields without cookies or cache',async()=>{
 const r=securityResponse(req('GET'),config,now);
 assert.equal(r.status,200);
 assert.match(r.headers.get('Content-Type'),/^text\/plain; charset=utf-8$/i);
 assert.equal(r.headers.get('Cache-Control'),'no-store');
 assert.equal(r.headers.get('Set-Cookie'),null);
 const body=await r.text();
 for(const line of ['Contact: '+config.ROOTTRAINER_SECURITY_CONTACT,'Expires: '+config.ROOTTRAINER_SECURITY_EXPIRES,'Canonical: https://roottrainer.app/.well-known/security.txt','Policy: https://roottrainer.app/security.html','Preferred-Languages: en'])assert.ok(body.split('\n').includes(line));
 assert.equal(await securityResponse(req('HEAD'),config,now).text(),'');
 assert.equal(securityResponse(req('POST'),config,now).status,405);
 assert.equal(disclosureContact({...config,ROOTTRAINER_SECURITY_CONTACT:'mailto:security@example.test'},now).contact,'mailto:security@example.test');
});
test('invalid, expired, excessive or unverified contact is never published',async()=>{
 for(const patch of [
  {ROOTTRAINER_SECURITY_CONTACT_VERIFIED:'0'},
  {ROOTTRAINER_SECURITY_CONTACT:''},
  {ROOTTRAINER_SECURITY_CONTACT:'https://example.test/public-issues'},
  {ROOTTRAINER_SECURITY_CONTACT:'mailto:security@example.test?subject=foo'},
  {ROOTTRAINER_SECURITY_CONTACT:'mailto:security@example.test\nContact: mailto:another@example.test'},
  {ROOTTRAINER_SECURITY_EXPIRES:'2026-12-06T00:00:00Z'},
  {ROOTTRAINER_SECURITY_EXPIRES:'2028-01-01T00:00:00Z'},
  {ROOTTRAINER_SECURITY_EXPIRES:'2027-02-30T00:00:00Z'},
  {ROOTTRAINER_SECURITY_EXPIRES:'2027-06-01'}
 ]){
  const r=securityResponse(req('GET'),{...config,...patch},now);
  assert.equal(r.status,503);
  assert.ok(!(await r.text()).includes('Contact:'));
 }
 assert.equal(securityResponse(req('GET'),{},now).status,503);
});
test('public well-known route does not require authentication and remains independent of incident holds',async()=>{
 const {call,env}=setup();
 Object.assign(env,config,{ROOTTRAINER_SECURITY_EXPIRES:new Date(Date.now()+30*86400000).toISOString().replace(/\.\d{3}Z$/,'Z'),ROOTTRAINER_INCIDENT_HOLD:'1',ROOTTRAINER_RECOVERY_HOLD:'1'});
 const r=await call('/.well-known/security.txt');
 assert.equal(r.status,200);
 assert.equal((await call('/api/auth/me')).status,503);
 assert.match(await r.text(),/Canonical: https:\/\/roottrainer\.app\/\.well-known\/security\.txt/);
 delete env.ROOTTRAINER_SECURITY_CONTACT_VERIFIED;
 assert.equal((await call('/.well-known/security.txt')).status,503);
});
