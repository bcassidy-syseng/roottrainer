import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LESSONS,LESSON_TOPICS} from '../public/lessons.mjs';
import {POOL,CATEGORY} from '../src/questions.js';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('each lesson category has its intended tiers, valid examples and an independent checkpoint',()=>{
 const ids=new Set(), prompts=new Set(Object.values(POOL.byId).map(q=>q.q.trim().toLowerCase()));
 assert.equal(LESSONS.length,36);
 assert.equal(Object.keys(LESSON_TOPICS).length,7);
 for(const [cat,name] of Object.entries(LESSON_TOPICS)){
  assert.ok(CATEGORY[cat]);assert.equal(name,CATEGORY[cat].name);
  assert.ok(app.includes("'"+cat+"'"));
  const ls=LESSONS.filter(l=>l.category===cat);
  assert.deepEqual(ls.map(l=>l.tier),['linux-cli','linux-admin','ansible-core'].includes(cat)?['foundation','foundation','foundation','foundation']:['foundation','applied','advanced','foundation','applied','advanced']);
  if(!['linux-cli','linux-admin','ansible-core'].includes(cat)) assert.ok(CATEGORY[cat].troubleshooting);
  for(const l of ls){
   assert.ok(!ids.has(l.id));ids.add(l.id);assert.match(l.id,/^[a-z0-9-]+$/);
   assert.equal(l.platform,'Ubuntu Server 24.04 LTS');assert.ok(l.minutes>0);
   assert.ok(l.title&&l.objective&&l.takeaway);assert.equal(l.sections.length,3);
   for(const s of l.sections){assert.ok(s.heading&&s.body);if(s.code){assert.ok(s.code.length<=600);assert.ok(s.code.split('\n').length<=15);}}
   const key=l.check.prompt.trim().toLowerCase();assert.ok(!prompts.has(key));prompts.add(key);
   assert.equal(l.check.options.length,3);assert.ok(Number.isInteger(l.check.correct)&&l.check.correct>=0&&l.check.correct<3);
   assert.equal(new Set(l.check.options.map(o=>o.text.toLowerCase())).size,3);
   assert.ok(l.check.options.every(o=>o.text&&o.feedback.length>15));
   assert.ok(l.sources.length&&l.sources.every(s=>/^https:\/\/(manpages\.ubuntu\.com|documentation\.ubuntu\.com|netplan\.readthedocs\.io)\//.test(s)||cat==='ansible-core'&&/^https:\/\/docs\.ansible\.com\/projects\/ansible-core\/2\.16\//.test(s)));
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

test('Linux Essentials pilot follows the four-lesson sequence and fits narrow examples',()=>{
 const cli=LESSONS.filter(l=>l.category==='linux-cli');
 assert.deepEqual(cli.map(l=>l.id),['cli-terminal-shell','cli-paths','cli-files','cli-streams']);
 for(const l of cli){
  assert.ok(l.minutes>=3&&l.minutes<=6,l.id);
  for(const s of l.sections) if(s.code) assert.ok(s.code.split('\n').every(line=>line.length<=35),l.id);
 }
 assert.match(app,/LESSONS\.filter\(l => l\.category === id\)\.length/);
 assert.match(app,/void fillLessonCount\(sheet,id\)/);
 assert.doesNotMatch(app,/\bpractis(?:e|es|ed|ing)\b/i);
 assert.doesNotMatch(JSON.stringify(LESSONS),/\bpractis(?:e|es|ed|ing)\b/i);
});

test('System Administration has four ordered Foundations lessons with narrow examples',()=>{
 const admin=LESSONS.filter(l=>l.category==='linux-admin');
 assert.deepEqual(admin.map(l=>l.id),['admin-identity','admin-processes','admin-packages','admin-storage']);
 for(const l of admin){
  assert.ok(l.minutes>=3&&l.minutes<=6,l.id);
  for(const s of l.sections) if(s.code) assert.ok(s.code.split('\n').every(line=>line.length<=35),l.id);
 }
 assert.ok(admin.every(l=>l.tier==='foundation'));
});

test('Ansible Fundamentals has four ordered Foundations lessons and versioned source references',()=>{
 const lessons=LESSONS.filter(l=>l.category==='ansible-core');
 assert.deepEqual(lessons.map(l=>l.id),['ansible-model','ansible-targets','ansible-modules','ansible-safe-run']);
 for(const l of lessons){
  assert.equal(l.tier,'foundation');
  assert.ok(l.minutes>=3&&l.minutes<=6,l.id);
  assert.ok(l.sources.every(s=>s.startsWith('https://docs.ansible.com/projects/ansible-core/2.16/')),l.id);
  for(const s of l.sections) if(s.code) assert.ok(s.code.split('\n').every(line=>line.length<=35),l.id);
 }
});
