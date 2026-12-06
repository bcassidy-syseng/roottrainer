import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('browser script parses and palette has one canonical root',()=>{
 assert.doesNotThrow(()=>new Script(source,{filename:'public/app.js'}));
 const css=html.match(/<style>([\s\S]*?)<\/style>/)[1];
 assert.equal((css.match(/:root\s*\{/g)||[]).length,1);
 const root=css.match(/:root\s*\{([^}]+)\}/)[1];
 const names=[...root.matchAll(/(--[\w-]+)\s*:/g)].map(m=>m[1]);
 assert.equal(new Set(names).size,names.length);
 for(const [name,value] of Object.entries({'rt-bg':'#101619','rt-surface':'#1c2529','rt-raised':'#26332f','rt-border':'#344640','rt-border-hi':'#4f6a5f','rt-border-legacy':'#52705f','rt-text':'#e3eee8','rt-green':'#60dca0','rt-touch':'44px'})){
  assert.ok(root.includes('--'+name+':'+value),name);
 }
 assert.ok(root.includes('--cb-line-hi:var(--rt-border-legacy)'));
 assert.ok(css.includes('.lesson-entry,.ref-entry{'));
 assert.ok(css.includes('.retention-panel,.personal-panel{'));
});
