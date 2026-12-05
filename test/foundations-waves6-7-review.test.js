import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL, valid} from '../src/questions.js';
const ranges = [["linux-cli","cli",81],["linux-admin","adm",81],["ansible-core","ans",81],["ansible-playbooks","pb",81],["networking-dns","networking-dns",53],["incident-response","incident-response",53],["spot-the-bug","spot-the-bug",53],["ssh-troubleshooting","ssh-troubleshooting",51],["log-collection","log-collection",51],["boot-recovery","boot-recovery",51],["network-troubleshooting","network-troubleshooting",51]];
const id = (prefix,n) => prefix+'-'+String(n).padStart(4,'0');
test('Waves 6–7 review: retain all 220 valid Foundations IDs, narrow snippets and balanced options',()=>{
 const w7=[];
 for (const [category,prefix,start] of ranges) for(let i=0;i<20;i++) {
  const key=id(prefix,start+i), q=POOL.byId[key];
  assert.ok(valid(q),key); assert.equal(q.category,category,key); assert.equal(q.difficulty,1,key); assert.ok(POOL.byCategory[category].includes(key),key);
  if(i<10){assert.ok(q.code,key); assert.ok(q.code.split('\n').every(line=>line.length<=35),key+' exceeds 35 columns');}
  else {assert.equal(q.code,undefined,key); const lengths=q.answers.map(a=>a.length); assert.ok(Math.max(...lengths)-Math.min(...lengths)<=14,key+' unbalanced answers'); w7.push(q);}
 }
 assert.equal(w7.length,110); assert.ok(w7.filter(q=>q.answers[0].length>Math.max(...q.answers.slice(1).map(a=>a.length))).length<=44);
});
test('Specific review corrections remain present',()=>{
 const tail=POOL.byId['log-collection-0057']; assert.match(tail.answers[0],/tail -F /); assert.match(tail.explain,/file descriptor/); assert.match(tail.explain,/--follow=name --retry/);
 assert.match(POOL.byId['adm-0084'].q,/device/i); assert.equal(POOL.byId['adm-0084'].answers[0],'vdb1');
 assert.match(POOL.byId['boot-recovery-0067'].source,/\/man2\/mknod\.2\.html$/);
 assert.match(POOL.byId['log-collection-0070'].source,/cheatsheetseries\.owasp\.org/);
 for(let n=63;n<=72;n++) assert.match(POOL.byId[id('incident-response',n)].source,/^https:\/\/(sre\.google|docs\.aws\.amazon\.com)\//);
});
