import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import '../public/sounds.js';
import {MONSTERS} from '../src/monster-catalog.js';
import {memoryStorage} from './helpers/worker-env.js';
import {recordEncounter,encounterPolicyKey} from '../src/encounters.js';
const audio=globalThis.RootTrainerAudio;
test('original sound bank has 44 cue types and 50 actual deterministic, short PCM variations',()=>{
 assert.equal(audio.names.length,44);
 assert.equal(audio.names.reduce((n,id)=>n+audio.variationCount(id),0),50);
 const hashes=new Set();
 for(const id of audio.names)for(let v=0;v<audio.variationCount(id);v++){
  const a=audio.render(id,v),b=audio.render(id,v);
  assert.equal(a.rate,22050);
  assert.ok(a.samples.length>1000&&a.samples.length<=a.rate*1.2,id);
  let peak=0,energy=0;
  for(const sample of a.samples){assert.ok(Number.isFinite(sample));peak=Math.max(peak,Math.abs(sample));energy+=sample*sample;}
  assert.ok(peak>0.05&&peak<=.601,id+' peak');
  assert.ok(Math.sqrt(energy/a.samples.length)<=.201,id+' RMS');
  assert.ok(Math.abs(a.samples[0])<.0001&&Math.abs(a.samples.at(-1))<.0001,id+' boundary');
  assert.deepEqual(a.samples,b.samples);
  const hash=createHash('sha256').update(Buffer.from(a.samples.buffer)).digest('hex');
  assert.ok(!hashes.has(hash),id+' duplicate');hashes.add(hash);
 }
 for(const id of MONSTERS)assert.ok(audio.names.includes('cry-'+id),id);
 assert.equal(audio.render('unknown'),null);
 assert.equal(audio.render('__proto__'),null);
});
function fixture(){
 let now=1000,created=0,starts=0,stops=0;
 const events={},windowEvents={},store=new Map();
 const doc={hidden:false,addEventListener:(id,fn)=>events[id]=fn};
 class AudioContext{
  constructor(){created++;this.state='suspended';this.destination={};}
  resume(){this.state='running';return Promise.resolve();}
  createBuffer(_channels,n){const data=new Float32Array(n);return {getChannelData:()=>data};}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
  createBufferSource(){return {connect(){},disconnect(){},start(){starts++;},stop(){stops++;this.onended?.();}};}
 }
 const engine=audio.createEngine({document:doc,AudioContext,performance:{now:()=>now},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},addEventListener:(id,fn)=>windowEvents[id]=fn});
 return {engine,doc,events,windowEvents,store,advance:ms=>now+=ms,counts:()=>({created,starts,stops})};
}
test('no autoplay, one active cue, priority, deduplication, hidden-tab silence and persistent mute',async()=>{
 const {engine,doc,events,windowEvents,store,advance,counts}=fixture();
 assert.equal(engine.enabled(),false);events.pointerdown({isTrusted:true});assert.equal(engine.play('correct'),false);assert.equal(counts().created,0);
 engine.setEnabled(true);assert.equal(store.get('roottrainer:sounds:v1'),'on');assert.equal(engine.play('correct'),false);
 events.pointerdown({isTrusted:false});assert.equal(counts().created,0);
 events.pointerdown({isTrusted:true});await Promise.resolve();assert.equal(engine.play('select'),true);
 advance(100);assert.equal(engine.play('correct','q1'),true);assert.equal(engine.play('correct','q1'),false);
 advance(100);assert.equal(engine.play('menu'),false);
 assert.equal(engine.play('boss-victory','boss1'),true);assert.equal(engine.play('boss-victory','boss1'),false);
 assert.equal(counts().starts,3);
 doc.hidden=true;events.visibilitychange();assert.equal(engine.play('achievement'),false);assert.ok(counts().stops>=3);
 doc.hidden=false;assert.equal(engine.play('correct'),false);
 assert.equal(await engine.preview('cry-purrminator'),true);
 engine.setEnabled(false);assert.equal(store.get('roottrainer:sounds:v1'),'off');assert.equal(await engine.preview('correct'),false);
 store.set('roottrainer:sounds:v1','on');windowEvents.storage({key:'roottrainer:sounds:v1'});assert.equal(engine.enabled(),true);
 events.pointerdown({isTrusted:true});advance(31000);assert.equal(engine.play('correct'),false);
});
test('battle sound receipt is produced only for newly committed damage, never replay or wrong answer',async()=>{
 const s=memoryStorage(),acct={id:'a',team:'alpha'},now=Date.parse('2026-12-07T05:00:00Z');
 await s.put(encounterPolicyKey('alpha'),{enabled:true,since:now});
 const event={kind:'answer',at:now,question:'test-q',correct:true,difficulty:1};
 let battle={};assert.equal(await recordEncounter(s,acct,[event],now,battle),10);assert.equal(battle.kind,'hit');assert.equal(battle.damage,10);assert.equal(battle.yourDamage,10);assert.equal(battle.hp,990);
 battle={};assert.equal(await recordEncounter(s,acct,[event],now,battle),0);assert.deepEqual(battle,{});
 battle={};assert.equal(await recordEncounter(s,acct,[{...event,question:'wrong',correct:false}],now,battle),0);assert.deepEqual(battle,{});
 const events=Array.from({length:49},(_,i)=>({...event,question:'q-'+i,difficulty:3}));
 battle={};assert.equal(await recordEncounter(s,acct,events,now,battle),980);assert.equal(battle.kind,'enraged');assert.equal(battle.hp,10);
 battle={};assert.equal(await recordEncounter(s,acct,[{...event,question:'final'}],now,battle),10);assert.equal(battle.kind,'victory');assert.equal(battle.hp,0);
 battle={};assert.equal(await recordEncounter(s,acct,[{...event,question:'after'}],now,battle),0);assert.deepEqual(battle,{});
});
