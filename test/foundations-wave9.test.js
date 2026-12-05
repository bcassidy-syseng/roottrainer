import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL,valid} from '../src/questions.js';
const groups=[["linux-cli","cli",116,15],["linux-admin","adm",116,15],["ansible-core","ans",116,10],["ansible-playbooks","pb",116,10],["networking-dns","networking-dns",83,10],["incident-response","incident-response",83,10],["spot-the-bug","spot-the-bug",83,10],["ssh-troubleshooting","ssh-troubleshooting",81,10],["log-collection","log-collection",81,10],["boot-recovery","boot-recovery",81,10],["network-troubleshooting","network-troubleshooting",81,10]];
test('Foundations Wave 9: all 120 new IDs are active at difficulty 1',()=>{
 let count=0, longest=0;
 for(const [category,prefix,start,n] of groups) for(let i=0;i<n;i++){
  const id=prefix+'-'+String(start+i).padStart(4,'0'),q=POOL.byId[id];
  assert.ok(valid(q),id); assert.equal(q.category,category,id); assert.equal(q.difficulty,1,id); assert.ok(POOL.byCategory[category].includes(id),id);
  if(q.code) assert.ok(q.code.split('\n').every(l=>l.length<=35),id);
  if(q.answers[0].length>Math.max(...q.answers.slice(1).map(a=>a.length))) longest++;
  count++;
 }
 assert.equal(count,120); assert.ok(longest<=48);
});
