import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {releaseDigest,validateRelease,REQUIRED_GATES} from '../scripts/release-gates.mjs';
const digest=releaseDigest([['a','alpha'],['b','beta']]),head='a'.repeat(40),today='2026-12-06';
const approved=()=>({schema:1,reviewedDigest:digest,policyVersion:'2026.12.1',gates:Object.fromEntries(REQUIRED_GATES.map(id=>[id,{status:'approved',evidence:'private-case-'+id,reviewedOn:today}]))});
const validate=(review,overrides={})=>validateRelease({review,digest,head,approvedSha:head,today,...overrides});
test('release digest binds path and contents deterministically',()=>{
 assert.equal(digest,releaseDigest([['b','beta'],['a','alpha']]));
 for(const changed of [[['a','alpha!'],['b','beta']],[['c','alpha'],['b','beta']],[['a','alpha'],['b','beta'],['c','']]])assert.notEqual(digest,releaseDigest(changed));
});
test('approval is fail closed, including pending legal decisions and exact revision',()=>{
 assert.deepEqual(validate(approved()),[]);
 const pending=JSON.parse(readFileSync(new URL('../docs/release-approval.json',import.meta.url),'utf8'));
 // The shipped approval may be populated by a later authorized release review.
 if(pending.reviewedDigest===null)assert.ok(validate(pending).length>=REQUIRED_GATES.length);
 for(const id of REQUIRED_GATES){
  const review=approved();review.gates[id].status='pending';
  assert.ok(validate(review).includes('Approval missing or invalid: '+id));
  delete review.gates[id];assert.ok(validate(review).includes('Approval gate set is incomplete or unexpected'));
 }
 assert.ok(validate(approved(),{approvedSha:'b'.repeat(40)}).length);
 assert.ok(validate(approved(),{digest:'b'.repeat(64)}).length);
 const future=approved();future.gates.policies.reviewedOn='2027-01-01';assert.ok(validate(future).length);
 const missing=approved();missing.gates.policies.evidence=null;assert.ok(validate(missing).length);
 const extra=approved();extra.gates.unrecognized={status:'approved'};assert.ok(validate(extra).length);
 const invalid=approved();invalid.gates.policies.reviewedOn='2026-02-30';assert.ok(validate(invalid).length);
});
test('production workflow and deploy script both invoke the strict gate',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/deploy.yml',import.meta.url),'utf8');
 const deploy=readFileSync(new URL('../scripts/deploy.mjs',import.meta.url),'utf8');
 assert.ok(workflow.includes('npm run check:release'));
 assert.ok(workflow.indexOf('npm run check:release')<workflow.indexOf('node scripts/deploy.mjs'));
 assert.ok(workflow.includes('ROOTTRAINER_APPROVED_RELEASE_SHA'));
 assert.ok(deploy.indexOf('scripts/check-release.mjs')<deploy.indexOf("['wrangler','deploy'"));
});
