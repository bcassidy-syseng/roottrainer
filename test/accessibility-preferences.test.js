import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('haptics are device-local, independently disable vibration and survive reload or denied storage',()=>{
 const start=source.indexOf("const HAPTIC_KEY="),end=source.indexOf("const calm",start);
 assert.ok(start>=0&&end>start);
 const stored=new Map(),calls=[],listeners={};
 const boot=(denied=false)=>runInNewContext(source.slice(start,end)+'\n({buzz,setHaptics,enabled:()=>hapticEnabled})',{
  localStorage:{getItem:key=>{if(denied)throw Error('blocked');return stored.get(key);},setItem:(key,v)=>{if(denied)throw Error('blocked');stored.set(key,v);}},
  navigator:{vibrate:ms=>calls.push(ms)},window:{addEventListener:(event,cb)=>listeners[event]=cb},document:{getElementById:()=>null}
 });
 const a=boot();assert.equal(a.enabled(),true);a.buzz(60);assert.deepEqual(calls,[60]);
 assert.equal(a.setHaptics(false),true);a.buzz(60);assert.deepEqual(calls,[60,0]);
 const b=boot();assert.equal(b.enabled(),false);b.buzz(60);assert.deepEqual(calls,[60,0]);
 assert.equal(b.setHaptics(true),true);b.buzz(60);assert.deepEqual(calls,[60,0,60]);
 stored.set('roottrainer:haptics:v1','off');listeners.storage({key:'roottrainer:haptics:v1'});assert.equal(b.enabled(),false);b.buzz(60);assert.deepEqual(calls,[60,0,60,0]);
 const blocked=boot(true);assert.equal(blocked.setHaptics(false),false);blocked.buzz(60);assert.deepEqual(calls,[60,0,60,0,0]);
 assert.doesNotThrow(()=>new Script(source));
});
const rgb=h=>h.replace('#','').match(/../g).map(x=>parseInt(x,16)/255);
const luminance=h=>rgb(h).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
test('core text, interaction and feedback color pairs meet WCAG AA contrast',()=>{
 const root=html.match(/:root\s*\{([^}]+)\}/)[1];
 const color=name=>root.match(new RegExp('--'+name+':\\s*(#[0-9a-f]{6})\\b','i'))?.[1];
 for(const fg of ['rt-text','rt-text-2','rt-green','rt-blue','rt-amber','rt-lavender']){
  for(const bg of ['rt-bg','rt-surface','rt-raised']){
   assert.ok(contrast(color(fg),color(bg))>=4.5,fg+' on '+bg);
  }
 }
 for(const [fg,bg] of [['on-accent','rt-green'],['ok','ok-bg'],['no','no-bg'],['on-ok','ok'],['on-no','no']])assert.ok(contrast(color(fg),color(bg))>=4.5,fg+' on '+bg);
 const danger=html.match(/\.btn\.danger\{--b:(#[0-9a-f]{6})/i)[1];
 assert.ok(contrast('#ffffff',danger)>=4.5);
 assert.ok(contrast(color('rt-blue'),color('rt-surface'))>=3);
});
