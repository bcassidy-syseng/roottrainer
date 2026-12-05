import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {REFERENCE_GROUPS,REFERENCE_ENTRIES,findReferences,loadReferenceUsage,recordReferenceCopy,orderReferences} from '../public/reference.mjs';
test('reference content has stable IDs, groups, sources and explicit safety notes',()=>{
 assert.equal(REFERENCE_ENTRIES.length,51);
 assert.equal(Object.keys(REFERENCE_GROUPS).length,10);
 assert.equal(new Set(REFERENCE_ENTRIES.map(e=>e.id)).size,51);
 for(const e of REFERENCE_ENTRIES){
  assert.ok(REFERENCE_GROUPS[e.category]);
  assert.match(e.id,/^[a-z0-9-]+$/);
  assert.ok(e.title&&e.command&&e.description&&e.note.length>20);
  assert.ok(['inspect','probe','change'].includes(e.kind));
  assert.match(e.source,/^https:\/\/(manpages\.ubuntu\.com|docs\.ansible\.com)\//);
 }
 assert.equal(REFERENCE_ENTRIES.find(e=>e.id==='check-mode').kind,'change');
});
test('search combines case-insensitive tokens and category filter',()=>{
 assert.equal(findReferences().length,51);
 assert.ok(findReferences(' JOURNALCTL  boot ','logs').some(e=>e.id==='unit-journal'));
 assert.ok(findReferences('syntax check','ansible').some(e=>e.id==='syntax-check'));
 assert.deepEqual(findReferences('journalctl','ansible'),[]);
 assert.deepEqual(findReferences('<script>'),[]);
});
test('reference module remains independent of ranked banks and loads on demand',()=>{
 const module=readFileSync(new URL('../public/reference.mjs',import.meta.url),'utf8');
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(module,/^\s*import\b/m);
 assert.doesNotMatch(module,/questions\/curated|src\/questions\.js/);
 assert.ok(app.includes("import('./reference.mjs')"));
 assert.ok(app.includes("navigator.clipboard.writeText(entry.command)"));
});

test('copy frequency promotes at most five commands globally, without duplicates or filtering changes',()=>{
 const first = orderReferences(findReferences(),{});
 assert.deepEqual(first.popular,[]);assert.deepEqual(first.remaining,REFERENCE_ENTRIES);
 const ids=['unit-journal','dns-query','memory','syntax-check','find-files','identity'];
 const counts=Object.fromEntries(ids.map((id,i)=>[id,6-i]));
 const sorted=orderReferences(findReferences(),counts);
 assert.deepEqual(sorted.popular.map(e=>e.id),ids.slice(0,5));
 assert.equal(new Set([...sorted.popular,...sorted.remaining].map(e=>e.id)).size,51);
 assert.equal(sorted.popular.length+sorted.remaining.length,51);
 const logs=orderReferences(findReferences('journalctl','logs'),counts,false);
 assert.equal(logs.popular.length,0);assert.equal(logs.remaining[0].id,'unit-journal');
 assert.ok(logs.remaining.every(e=>e.category==='logs'&&e.command.includes('journalctl')));
 const tied=orderReferences(findReferences(),{'unit-journal':1,'find-files':1});
 assert.deepEqual(tied.popular.map(e=>e.id),['find-files','unit-journal']);
});
test('personal copy counts persist by account and handle invalid storage safely',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 let counts=recordReferenceCopy(storage,'alice','unit-journal',{});
 counts=recordReferenceCopy(storage,'alice','dns-query',counts);
 counts=recordReferenceCopy(storage,'alice','unit-journal',counts);
 assert.equal(loadReferenceUsage(storage,'alice')['unit-journal'],2);
 assert.equal(loadReferenceUsage(storage,'alice')['dns-query'],1);
 assert.equal(Object.keys(loadReferenceUsage(storage,'bob')).length,0);
 assert.equal(Object.keys(recordReferenceCopy(storage,'bob','not-a-command',{})).length,0);
 map.set('roottrainer:reference-copies:v1:alice','{"unit-journal":999999999,"dns-query":-4,"identity":"7","__proto__":50}');
 const clean=loadReferenceUsage(storage,'alice');
 assert.deepEqual({...clean},{'unit-journal':1000000});
 assert.equal(recordReferenceCopy(storage,'alice','unit-journal',clean)['unit-journal'],1000000);
 map.set('roottrainer:reference-copies:v1:alice','broken');
 assert.equal(Object.keys(loadReferenceUsage(storage,'alice')).length,0);
 const denied={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.equal(recordReferenceCopy(denied,'alice','unit-journal',{})['unit-journal'],1);
 assert.equal(Object.keys(loadReferenceUsage(storage,null)).length,0);
});
