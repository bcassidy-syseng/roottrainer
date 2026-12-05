import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LESSONS,LESSON_TOPICS} from '../public/lessons.mjs';
import {POOL,CATEGORY} from '../src/questions.js';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('each troubleshooting pathway has three distinct skill levels, valid examples and an independent checkpoint',()=>{
 const ids=new Set(), prompts=new Set(Object.values(POOL.byId).map(q=>q.q.trim().toLowerCase()));
 assert.equal(LESSONS.length,24);
 assert.equal(Object.keys(LESSON_TOPICS).length,4);
 for(const [cat,name] of Object.entries(LESSON_TOPICS)){
  assert.ok(CATEGORY[cat]?.troubleshooting);assert.equal(name,CATEGORY[cat].name);
  assert.ok(app.includes("'"+cat+"'"));
  const ls=LESSONS.filter(l=>l.category===cat);
  assert.deepEqual(ls.map(l=>l.tier),['foundation','applied','advanced','foundation','applied','advanced']);
  for(const l of ls){
   assert.ok(!ids.has(l.id));ids.add(l.id);assert.match(l.id,/^[a-z0-9-]+$/);
   assert.equal(l.platform,'Ubuntu Server 24.04 LTS');assert.ok(l.minutes>0);
   assert.ok(l.title&&l.objective&&l.takeaway);assert.equal(l.sections.length,3);
   for(const s of l.sections){assert.ok(s.heading&&s.body);if(s.code){assert.ok(s.code.length<=600);assert.ok(s.code.split('\n').length<=15);}}
   const key=l.check.prompt.trim().toLowerCase();assert.ok(!prompts.has(key));prompts.add(key);
   assert.equal(l.check.options.length,3);assert.ok(Number.isInteger(l.check.correct)&&l.check.correct>=0&&l.check.correct<3);
   assert.equal(new Set(l.check.options.map(o=>o.text.toLowerCase())).size,3);
   assert.ok(l.check.options.every(o=>o.text&&o.feedback.length>15));
   assert.ok(l.sources.length&&l.sources.every(s=>/^https:\/\/(manpages\.ubuntu\.com|documentation\.ubuntu\.com|netplan\.readthedocs\.io)\//.test(s)));
   assert.ok(POOL.byCategory[cat].some(id=>POOL.byId[id].difficulty===['foundation','applied','advanced'].indexOf(l.tier)+1));
  }
 }
});
test('lesson content is separate from the private scored question bank and lazy loaded',()=>{
 const data=readFileSync(new URL('../public/lessons.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(data,/^\s*import\b/m);
 assert.doesNotMatch(data,/\bimport\s*\(/);
 assert.doesNotMatch(data,/questions\/curated|src\/questions\.js/);
 assert.ok(app.includes("import('./lessons.mjs')"));
 assert.ok(app.includes("start('practice',e.currentTarget,l.category,undefined,l.tier)"));
});
