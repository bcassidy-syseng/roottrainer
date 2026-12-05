import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POOL,valid} from '../src/questions.js';
const groups=[["linux-cli","cli",131],["linux-admin","adm",131],["ansible-core","ans",126],["ansible-playbooks","pb",126],["networking-dns","networking-dns",93],["incident-response","incident-response",93],["spot-the-bug","spot-the-bug",93],["ssh-troubleshooting","ssh-troubleshooting",91],["log-collection","log-collection",91],["boot-recovery","boot-recovery",91],["network-troubleshooting","network-troubleshooting",91]];
test('Foundations Wave 10: 110 additional active difficulty-1 IDs',()=>{
 let count=0, longest=0;
 for(const [category,prefix,start] of groups) for(let i=0;i<10;i++){
  const id=prefix+'-'+String(start+i).padStart(4,'0'),q=POOL.byId[id];
  assert.ok(valid(q),id); assert.equal(q.category,category,id); assert.equal(q.difficulty,1,id); assert.ok(POOL.byCategory[category].includes(id),id);
  if(q.code) assert.ok(q.code.split('\n').every(l=>l.length<=35),id);
  if(q.answers[0].length>Math.max(...q.answers.slice(1).map(a=>a.length))) longest++;
  count++;
 }
 assert.equal(count,110); assert.ok(longest<=44);
});
