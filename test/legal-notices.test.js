import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('legal overview is a standalone accessible static document, not approved terms',()=>{
 const page=read('public/legal.html');
 assert.match(page,/<html lang="en">/);
 assert.match(page,/<h1>Legal &amp; Privacy<\/h1>/);
 for(const id of ['privacy','storage','safety','account']){
  assert.ok(page.includes('href="#'+id+'"'));
  assert.ok(page.includes('id="'+id+'"'));
 }
 assert.match(page,/not the final Privacy Policy or Terms of Service/);
 assert.doesNotMatch(page,/<script\b|<form\b|https?:\/\/|TODO|\[OPERATOR\]/i);
 assert.match(page,/Clearing cookies alone does not revoke server sessions/);
});
test('legal links are discoverable without adding an acceptance gate',()=>{
 const app=read('public/app.js');
 assert.match(app,/const FOOT = .*LEGAL_LINK/);
 assert.match(app,/function accountView\(\)[\s\S]*?LEGAL_LINK/);
 assert.match(app,/href="\/legal\.html" target="_blank" rel="noopener noreferrer"/);
 assert.match(app,/Do not include credentials, customer data or confidential information/);
});

test('workplace-use restrictions remain discoverable without HR-style gameplay copy',()=>{
 const page=read('public/legal.html'),app=read('public/app.js');
 assert.match(page,/Participation is voluntary/);
 assert.match(page,/Do not use learning scores to rank, discipline or evaluate employees/);
 assert.match(page,/scores may still be recognizable/i);
 assert.match(app,/Build your skills\. Take on challenges\. Grow stronger together\./);
 assert.match(app,/Celebrate your milestones and discover your next challenge\./);
 assert.doesNotMatch(app,/employee performance measures|measure of job performance|Participation is voluntary|assess coworkers|Private · voluntary/);
 assert.match(app,/Names are hidden; rankings require at least five finishers\. Scores may still be recognizable\./);
 assert.match(app,/Only you can see these totals\./);
 assert.match(app,/Do not include credentials, customer data or confidential information/);
 assert.match(app,/Type your display name to confirm/);
});
