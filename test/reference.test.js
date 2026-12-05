import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {REFERENCE_GROUPS,REFERENCE_ENTRIES,findReferences} from '../public/reference.mjs';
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
