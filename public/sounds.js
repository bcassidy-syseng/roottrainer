/* RootTrainer original retro audio. No samples, network, permissions, or background music. */
'use strict';
(() => {
 const RATE=22050, KEY='roottrainer:sounds:v1';
 // Each voice: oscillator, start, duration, initial/end Hz, amplitude, pulse duty, vibrato Hz/depth.
 const v=(wave,start,dur,from,to=from,amp=.55,duty=.25,vib=0,depth=0)=>({wave,start,dur,from,to,amp,duty,vib,depth});
 const p=(s,d,f,t=f,a=.55,duty=.25,vib=0,depth=0)=>v('pulse',s,d,f,t,a,duty,vib,depth);
 const tri=(s,d,f,t=f,a=.5,vib=0,depth=0)=>v('triangle',s,d,f,t,a,.5,vib,depth);
 const n=(s,d,f,t=f,a=.25)=>v('noise',s,d,f,t,a);
 const wave=(s,d,f,t=f,a=.5,vib=0,depth=0)=>v('wave',s,d,f,t,a,.5,vib,depth);
 const note=(s,d,m,a=.5)=>p(s,d,440*2**((m-69)/12),440*2**((m-69)/12),a);
 // Three subtle variations of high-frequency interactions; no random volume spikes.
 const bank={
  select:[[p(0,.065,680,760,.35,.125)],[p(0,.065,710,790,.35,.125)],[p(0,.065,650,730,.35,.125)]],
  menu:[[tri(0,.09,330,550,.43),p(.025,.065,660,880,.22)]],
  back:[[tri(0,.085,520,310,.40)]],
  confirm:[[p(0,.075,520,660,.45),tri(.055,.10,780,920,.42)]],
  error:[[tri(0,.17,290,190,.45),p(0,.07,220,190,.15)]],
  copy:[[p(0,.045,1050,950,.27),tri(.04,.09,720,1050,.44)],[p(0,.045,980,900,.27),tri(.04,.09,700,990,.44)]],
  favorite:[[note(0,.075,72,.38),note(.065,.12,79,.38),tri(.065,.12,392,392,.20)]],
  remove:[[tri(0,.12,500,260,.38)]],
  save:[[note(0,.075,64,.38),note(.075,.075,69,.38),note(.15,.12,73,.38)]],
  'round-start':[[tri(0,.20,180,440,.4),note(.08,.08,65,.35),note(.16,.08,72,.35),note(.24,.12,77,.40)]],
  correct:[[note(0,.07,72,.48),note(.065,.13,76,.44),tri(.065,.13,392,392,.25)],[note(0,.07,74,.48),note(.065,.13,78,.44),tri(.065,.13,440,440,.25)],[note(0,.07,67,.48),note(.065,.13,72,.44),tri(.065,.13,330,330,.25)]],
  miss:[[tri(0,.115,392,320,.42),tri(.09,.13,294,250,.36)],[tri(0,.115,370,310,.42),tri(.09,.13,277,240,.36)]],
  next:[[p(0,.07,490,620,.30,.125),tri(.055,.075,650,710,.25)]],
  combo:[[note(0,.08,69,.40),note(.075,.08,73,.40),note(.15,.15,76,.48),tri(.15,.15,330,330,.23)]],
  'round-complete':[[note(0,.09,60,.4),note(.09,.09,64,.4),note(.18,.09,67,.4),note(.27,.25,72,.42),tri(.27,.25,262,262,.35)]],
  'daily-complete':[[note(0,.10,65,.4),note(.10,.10,69,.4),note(.20,.10,72,.4),note(.30,.24,77,.42),tri(.30,.24,349,349,.3)]],
  'lesson-complete':[[tri(0,.08,440,440,.42),note(.08,.10,72,.40),note(.18,.17,76,.44)]],
  achievement:[[note(0,.09,67,.42),note(.09,.09,71,.42),note(.18,.09,74,.42),note(.27,.09,79,.42),note(.36,.32,83,.4),tri(.36,.32,392,392,.3)]],
  prestige:[[note(0,.10,57,.42),note(.10,.10,64,.42),note(.20,.10,69,.42),note(.30,.10,72,.42),note(.40,.10,76,.42),note(.50,.36,81,.42),tri(.50,.36,440,440,.35),note(.57,.22,88,.18)]],
  'duel-send':[[p(0,.10,240,380,.42),n(0,.045,4000,1200,.12),note(.10,.10,67,.37),note(.20,.18,74,.41)]],
  'duel-complete':[[note(0,.10,62,.38),note(.10,.10,67,.38),note(.20,.20,74,.44),tri(.20,.20,294,294,.25)]],
  'relic-arm':[[wave(0,.16,480,950,.44,13,35),note(.13,.13,84,.25)]],
  'relic-trigger':[[note(0,.08,74,.4),note(.08,.08,78,.4),note(.16,.18,83,.42),wave(.06,.22,420,1000,.18)]],
  protect:[[tri(0,.16,240,480,.4),note(.10,.10,72,.30),note(.20,.22,79,.40),wave(.19,.16,350,520,.18)]],
  retry:[[tri(0,.14,420,290,.4),p(.12,.13,340,560,.3,.125)]],
  'battle-correct':[[note(0,.07,72,.43),note(.065,.13,76,.42),n(.035,.07,4800,1400,.18),tri(.065,.13,392,392,.20)]],
  'battle-enraged':[[note(0,.07,72,.40),note(.065,.11,76,.40),p(.15,.17,180,310,.32,.125,21,24),n(.16,.12,2300,700,.15)]],
  'boss-hit':[[n(0,.09,6500,1500,.36),p(.01,.115,210,105,.45,.125)]],
  'boss-enraged':[[p(0,.25,185,270,.42,.125,23,30),n(.04,.18,2200,800,.22),p(.22,.12,310,170,.28)]],
  'boss-victory':[[note(0,.10,55,.43),note(.10,.10,62,.43),note(.20,.10,67,.43),note(.30,.10,71,.43),note(.40,.10,74,.43),note(.50,.38,79,.44),tri(.50,.38,392,392,.36),note(.56,.28,86,.18),note(.78,.08,88,.24),note(.86,.17,91,.23)]],
  loot:[[note(0,.07,76,.34),note(.07,.07,81,.34),note(.14,.08,85,.34),note(.22,.23,88,.36),tri(.22,.23,554,554,.23)]],
  sync:[[tri(0,.11,330,495,.4),tri(.11,.11,495,660,.4),p(.22,.12,880,880,.27)]],
  // Individually designed DMG-style pulse, quantized wavetable, and LFSR noise creature voices.
  'cry-kernel-golem':[[wave(0,.32,108,64,.62,23,12),n(.025,.25,1800,450,.33),p(.24,.18,90,48,.4,.125,17,9)]],
  'cry-packet-wraith':[[p(0,.12,860,1340,.43,.125,37,95),p(.105,.19,1320,380,.5,.125,35,65),wave(.035,.26,420,690,.20,31,32)]],
  'cry-automation-hydra':[[p(0,.16,190,390,.44,.25,19,30),wave(.11,.20,145,265,.46,24,22),p(.24,.24,430,170,.43,.125,29,42),n(.21,.20,2600,850,.20)]],
  'cry-incident-devourer':[[wave(0,.36,95,310,.56,12,35),p(.065,.29,650,200,.27,.125,43,70),n(.19,.26,3200,440,.32)]],
  'cry-root-revenant':[[wave(0,.25,220,125,.52,9,21),p(.04,.18,440,247,.28,.125,11,22),wave(.26,.25,185,82,.47,17,18)]],
  'cry-cache-mimic':[[n(0,.06,7000,900,.30),p(.025,.11,620,230,.52,.125,31,70),p(.16,.10,790,350,.47,.125,27,80),n(.25,.08,4600,800,.25)]],
  'cry-bastion-behemoth':[[tri(0,.39,130,56,.64,14,12),wave(.03,.33,85,48,.40,20,9),n(.02,.32,1400,280,.35)]],
  'cry-log-lich':[[wave(0,.19,470,680,.45,13,40),p(.12,.22,705,315,.42,.125,15,33),wave(.27,.20,260,168,.28,10,20)]],
  'cry-deadlock-twins':[[p(0,.15,470,760,.42,.125,21,45),wave(.085,.20,180,340,.46,18,20),p(.24,.14,720,470,.40,.125,27,50),wave(.29,.19,340,155,.35,20,18)]],
  'cry-null-sovereign':[[wave(0,.51,82,215,.52,8,28),p(.085,.37,960,155,.33,.125,32,105),n(.14,.38,1900,300,.19),tri(.36,.20,125,53,.4)]],
  'cry-purrminator':[[wave(0,.18,490,720,.48,11,24),p(.055,.16,650,400,.27,.125,13,23),tri(.19,.23,170,145,.32,22,12),wave(.21,.17,310,220,.18,21,18)]],
  'cat-nap':[[tri(0,.20,310,240,.44,18,12),wave(.15,.23,155,118,.25,24,7),note(.30,.12,72,.18)]]
 };
 const names=Object.freeze(Object.keys(bank));
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const priority=name=>name.startsWith('cry-')?3:['achievement','prestige','boss-victory','loot','cat-nap','protect','relic-trigger','daily-complete','round-complete','duel-complete','lesson-complete'].includes(name)?4:['select','menu','back','next'].includes(name)?1:2;
 // PCM rendering is deterministic, downsampled to the original handheld-style 4-bit wave shapes.
 // DC blocking and a modest low-pass round harsh edges without removing the chip character.
 function render(name,variation=0){
  const choices=bank[name];if(!Object.hasOwn(bank,name)||!choices)return null;
  const voices=choices[((Math.trunc(variation)%choices.length)+choices.length)%choices.length],length=Math.ceil((Math.max(...voices.map(x=>x.start+x.dur))+.015)*RATE);
  const out=new Float32Array(length);
  for(const x of voices){
   let phase=0,seed=0x7fff,noisePhase=0,last=0,dc=0;
   const start=Math.round(x.start*RATE),count=Math.round(x.dur*RATE);
   for(let i=0;i<count&&start+i<length;i++){
    const t=i/RATE,k=i/Math.max(1,count-1),freq=Math.max(25,x.from*Math.pow(x.to/x.from,k)+Math.sin(2*Math.PI*x.vib*t)*x.depth);
    phase=(phase+freq/RATE)%1;
    let y;
    if(x.wave==='noise'){
     noisePhase+=freq/RATE;while(noisePhase>=1){const bit=(seed^(seed>>1))&1;seed=(seed>>1)|(bit<<14);noisePhase--;}y=(seed&1)?1:-1;
    }else if(x.wave==='pulse')y=phase<x.duty?1:-1;
    else if(x.wave==='triangle')y=1-4*Math.abs(phase-.5);
    else y=Math.round((Math.sin(phase*2*Math.PI)*.8+Math.sin(phase*4*Math.PI)*.2)*7)/7;
    dc+=.007*(y-dc);last+=.59*((y-dc)-last);
    const env=Math.min(1,i/(RATE*.007),Math.max(0,(count-1-i)/(RATE*.025)))*Math.pow(1-k,.42);
    out[start+i]+=last*env*x.amp;
   }
  }
  let peak=0,energy=0;for(const sample of out){peak=Math.max(peak,Math.abs(sample));energy+=sample*sample;}
  const scale=Math.min(.60/(peak||1),.20/(Math.sqrt(energy/out.length)||1));
  for(let i=0;i<out.length;i++)out[i]*=scale;
  return {rate:RATE,samples:out};
 }
 // Runtime: lazy context creation only after a real gesture; one source, no queued cues.
 function createEngine(env){
  const doc=env.document,clock=()=>env.performance?.now?.()??Date.now();
  let enabled=false,ctx=null,source=null,started=-Infinity,rank=0,lastGesture=-Infinity,epoch=0;
  const variants=new Map(),seen=new Set(),buffers=new Map();
  try{enabled=env.localStorage.getItem(KEY)==='on';}catch{}
  function stop(){epoch++;if(source){try{source.stop();}catch{}source=null;}rank=0;}
  function unlock(){
   if(!enabled||doc?.hidden)return Promise.resolve(false);
   try{if(!ctx){const C=env.AudioContext||env.webkitAudioContext;if(!C)return Promise.resolve(false);ctx=new C();}
    return Promise.resolve(ctx.state==='running'?undefined:ctx.resume()).then(()=>ctx.state==='running').catch(()=>false);
   }catch{return Promise.resolve(false);}
  }
  function gesture(e){if(!e.isTrusted||e.repeat)return;lastGesture=clock();if(enabled)void unlock();}
  const iconMarkup=()=>'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/>'+(enabled?'<path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>':'<path d="m16 9 6 6m0-6-6 6"/>')+'</svg>';
  const quickMarkup=()=>'<button type="button" class="sound-quick" data-sound-quick aria-label="Sound effects" aria-pressed="'+enabled+'" title="'+(enabled?'Mute sound':'Unmute sound')+'">'+iconMarkup()+'</button>';
  function setEnabled(value){
   enabled=value===true;stop();let saved=true;
   try{env.localStorage.setItem(KEY,enabled?'on':'off');}catch{saved=false;}
   updateControls();return saved;
  }
  function play(name,once,force=false){
   if(!enabled||!ctx||ctx.state!=='running'||doc?.hidden||(!force&&clock()-lastGesture>30000)||!names.includes(name)||once&&seen.has(once))return false;
   const now=clock(),level=priority(name);
   if(source&&!force&&(level<rank||(level===rank&&level!==4)||now-started<35&&level<4))return false;
   if(!force&&now-started<90&&level<4)return false;
   try{
    if(source)stop();
    const index=variants.get(name)||0,choice=index%bank[name].length,key=name+':'+choice;
    let buffer=buffers.get(key);
    if(!buffer){const pcm=render(name,choice);buffer=ctx.createBuffer(1,pcm.samples.length,pcm.rate);buffer.getChannelData(0).set(pcm.samples);buffers.set(key,buffer);}
    const node=ctx.createBufferSource(),gain=ctx.createGain();
    node.buffer=buffer;gain.gain.value=.50;node.connect(gain);gain.connect(ctx.destination);
    node.onended=()=>{try{node.disconnect();gain.disconnect();}catch{}if(source===node){source=null;rank=0;}};
    source=node;started=now;rank=level;node.start();variants.set(name,index+1);
    if(once){seen.add(once);if(seen.size>512)seen.delete(seen.values().next().value);}
    return true;
   }catch{stop();return false;}
  }
  async function preview(name){if(!enabled)return false;lastGesture=clock();const ticket=++epoch;if(!await unlock()||ticket!==epoch||doc?.hidden)return false;return play(name,null,true);}
  function readStorage(e){if(e.key!==KEY&&e.key!==null)return;try{enabled=env.localStorage.getItem(KEY)==='on';}catch{enabled=false;}stop();updateControls();}
  function updateControls(){doc?.querySelectorAll?.('[data-sound-toggle]').forEach(el=>{el.checked=enabled;});doc?.querySelectorAll?.('[data-sound-preview]').forEach(el=>{el.disabled=!enabled;});doc?.querySelectorAll?.('[data-sound-quick]').forEach(el=>{el.setAttribute('aria-pressed',String(enabled));el.title=enabled?'Mute sound':'Unmute sound';el.innerHTML=iconMarkup();});}
  function quickClick(event){const button=event.target?.closest?.('[data-sound-quick]');if(!button||!event.isTrusted)return;setEnabled(!enabled);if(enabled)void preview('confirm');}
  function wireControls(root){
   const toggle=root.querySelector('[data-sound-toggle]'),test=root.querySelector('[data-sound-preview]'),status=root.querySelector('[data-sound-status]'),picker=root.querySelector('[data-sound-picker]');
   if(!toggle||!test||!status)return;
   const refresh=()=>{toggle.checked=enabled;test.disabled=!enabled;};
   if(picker){picker.replaceChildren();for(const name of names){const option=doc.createElement('option');option.value=name;option.textContent=name.split('-').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');picker.append(option);}picker.value='correct';}
   refresh();
   toggle.onchange=()=>{const saved=setEnabled(toggle.checked);refresh();status.textContent=saved?'Sound preference saved on this device.':'Sound preference applies for this visit; storage unavailable.';if(enabled)void preview('confirm');};
   test.onclick=async()=>{status.textContent=await preview(picker?.value||'correct')?'Sound preview played.':'Sound unavailable in this browser or blocked by device settings.';};
  }
  doc?.addEventListener?.('click',quickClick);
  doc?.addEventListener?.('pointerdown',gesture,{capture:true,passive:true});
  doc?.addEventListener?.('keydown',gesture,{capture:true});
  doc?.addEventListener?.('visibilitychange',()=>{if(doc.hidden){stop();lastGesture=-Infinity;}});
  env.addEventListener?.('pagehide',()=>{stop();lastGesture=-Infinity;});
  env.addEventListener?.('storage',readStorage);
  return Object.freeze({enabled:()=>enabled,setEnabled,play,preview,stop,wireControls,quickMarkup});
 }
 const engine=createEngine(globalThis);
 globalThis.RootTrainerAudio=Object.freeze({...engine,render,names,variationCount:name=>Object.hasOwn(bank,name)?bank[name].length:0,createEngine});
})();
