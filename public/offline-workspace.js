'use strict';
(() => {
 const store=globalThis.OfflineStore,byId=id=>document.getElementById(id);
 const connection=byId('connection'),notice=byId('notice'),library=byId('library'),download=byId('download'),sync=byId('sync'),discard=byId('discard');
 let identity=null,online=false,busy=false,revision=0,expiryTimer=null;
 const say=(text,error=false)=>{notice.textContent=text;notice.dataset.error=String(error);};
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
 const code=(text)=>{const pre=el('pre',text);pre.tabIndex=0;pre.setAttribute('aria-label','Code example');return pre;};
 function hide(){clearTimeout(expiryTimer);library.hidden=true;library.replaceChildren();download.disabled=true;sync.disabled=true;}
 async function request(path,body){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6000);
  try{
   let res;
   try{res=await fetch('/api/offline/'+path,{cache:'no-store',credentials:'same-origin',signal:ctrl.signal,...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});}
   catch{throw Object.assign(Error('Connection unavailable.'),{network:true});}
   // A reachable server denial must never be treated as a disconnected session,
   // even if its body is malformed or interrupted.
   if(res.status===401||res.status===403)throw Object.assign(Error('Offline access is no longer authorized.'),{status:res.status});
   let data;try{data=await res.json();}catch{throw Error('Could not verify the server response.');}
   if(!res.ok||!data?.ok)throw Object.assign(Error(data?.error||'Request was not authorized.'),{status:res.status});
   return data;
  }finally{clearTimeout(timer);}
 }
 function ready(p){
  download.disabled=!online||busy||!(identity?.features.reference||identity?.features.lessons)||!!p?.checks.length;
  sync.disabled=!online||busy||!p?.checks.length;
 }
 function validLibrary(){
  const p=store?.read();
  if(!p?.content){hide();ready(p);return null;}
  return p;
 }
 function showLibrary(p){
  hide();ready(p);
  if(!p){say('No saved learning materials. Connect and download them first.');return;}
  if(!p.content){say(p.checks.length?'Downloaded content expired. Reconnect to sync pending checks.':'Downloaded content expired. Connect and download again.');return;}
  library.hidden=false;
  const top=el('p',p.checks.length+' completed check'+(p.checks.length===1?'':'s')+' waiting to sync. Download available until '+new Date(p.deadline).toLocaleString()+'.','muted');library.append(top);
  expiryTimer=setTimeout(()=>{const current=store.read();if(!current?.content){hide();ready(current);say('Offline content expired. Reconnect to download again.');}},Math.max(0,p.deadline-Date.now())+20);
  if(p.content.reference){
   const section=el('section',undefined,'panel');section.append(el('h2','Quick Reference'),el('p','Examples only. Verify the scope, paths and authorization before running anything. RootTrainer never executes commands.','muted'));
   const search=el('input');search.id='offline-search';search.type='search';search.placeholder='e.g. disk, SSH, journalctl';const label=el('label','Search commands');label.htmlFor=search.id;
   const category=el('select');category.id='offline-category';const cl=el('label','Category');cl.htmlFor=category.id;
   category.append(new Option('All categories','all'));for(const [id,name] of Object.entries(p.content.reference.groups))category.append(new Option(name,id));
   const count=el('p',undefined,'muted');count.setAttribute('role','status');const rows=el('div');section.append(label,search,cl,category,count,rows);
   function draw(){
    const current=validLibrary();if(!current?.content.reference)return;
    const q=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const entries=current.content.reference.entries.filter(e=>(category.value==='all'||e.category===category.value)&&q.every(term=>[e.title,e.command,e.description,e.note,e.category].join(' ').toLowerCase().includes(term)));
    rows.replaceChildren();count.textContent=entries.length+' commands';
    for(const entry of entries){
     const article=el('article');article.append(el('h3',entry.title),el('p',entry.description),code(entry.command),el('p',entry.kind==='change'?'Changes system state. Verify permissions and rollback.':'Diagnostic or inspection example.','muted'),el('p',entry.note,'muted'));
     article.append(button('Copy '+entry.title+' command',async()=>{if(!validLibrary())return;try{await navigator.clipboard.writeText(entry.command);say('Command copied. Verify before running.');}catch{say('Clipboard unavailable. Select and copy the command manually.',true);}}));rows.append(article);
    }
   }
   search.oninput=category.onchange=draw;library.append(section);draw();
   const recipes=p.content.reference.recipes;
   if(Array.isArray(recipes)&&recipes.length){const list=el('details');list.append(el('summary','Built-in playbooks'));
    for(const r of recipes){const item=el('details');item.append(el('summary',r.title),el('p',r.intro));const steps=el('ol');for(const [id,why] of r.steps){const e=p.content.reference.entries.find(e=>e.id===id);if(!e)continue;const li=el('li');li.append(el('p',why),code(e.command),el('p',e.note,'muted'));steps.append(li);}item.append(steps,el('p',r.stop,'muted'));list.append(item);}section.append(list);}
  }
  if(p.content.lessons){
   const section=el('section',undefined,'panel');section.append(el('h2','Lessons'),el('p','Read in any order. Correct knowledge checks are queued locally; no scores or timers.','muted'));
   for(const [topic,name] of Object.entries(p.content.lessons.topics)){
    const group=el('details');group.append(el('summary',name));
    for(const l of p.content.lessons.items.filter(l=>l.category===topic)){
     const lesson=el('details');lesson.append(el('summary',l.title),el('p',l.objective),el('p',l.platform+' · ~'+l.minutes+' min','muted'));
     for(const s of l.sections){lesson.append(el('h3',s.heading),el('p',s.body));if(s.code)lesson.append(code(s.code));}
     lesson.append(el('h3','Check your understanding'),el('p',l.check.prompt));const feedback=el('p',p.checks.some(c=>c.lesson===l.id)?'Completed locally · waiting to sync.':'','muted');feedback.setAttribute('role','status');const choices=el('div',undefined,'choices');choices.setAttribute('role','group');choices.setAttribute('aria-label','Knowledge check answers');
     for(const [i,o] of l.check.options.entries()){
      const b=button(o.text,()=>{if(!validLibrary())return;for(const c of choices.children)c.setAttribute('aria-pressed',String(c===b));if(i===l.check.correct){
       if(store.queue(l.id,i)){feedback.textContent='Correct. '+o.feedback+' · Check saved locally.';const current=store.read();if(current){top.textContent=current.checks.length+' completed checks waiting to sync. Download available until '+new Date(current.deadline).toLocaleString()+'.';ready(current);}}
       else feedback.textContent='Correct, but local storage could not confirm the check.';
      }else feedback.textContent='Try again. '+o.feedback;});
      b.setAttribute('aria-pressed','false');choices.append(b);
     }
     lesson.append(choices,feedback,el('h3','Remember'),el('p',l.takeaway));group.append(lesson);
    }
    section.append(group);
   }
   library.append(section);
  }
 }
 async function refresh({auto=true}={}){
  const run=++revision;hide();identity=null;online=false;busy=false;connection.textContent='Checking your session…';
  if(!store){say('Offline storage unavailable. Reconnect to RootTrainer.',true);return;}
  try{
   const verified=await request('status');if(run!==revision)return;
   if(!verified.id||!verified.team||!verified.binding||typeof verified.features?.reference!=='boolean'||typeof verified.features?.lessons!=='boolean')throw Error('Could not verify the session.');
   if(!store.observe(verified)){say('Browser storage is unavailable. Offline downloads are disabled.',true);return;}
   identity=verified;online=true;connection.textContent='Connected · current access verified';
   const result=store.restrict(verified);showLibrary(result?.pack);
   if(result?.discarded)say('Lesson access changed. Unsynced lesson checks were discarded.',true);
   if(auto&&result?.pack.checks.length)await replay();
  }catch(e){
   if(run!==revision)return;
   if(e.network){connection.textContent='Disconnected · previously authorized materials only';showLibrary(store.read());}
   else{if(e.status===401||e.status===403)store.invalidate();connection.textContent=e.status===428?'Review Terms in RootTrainer online':'Access could not be verified';say(e.status===428?'Reconnect to RootTrainer online to review the Terms. Pending checks remain saved within their existing sync window.':e.message,true);}
  }
 }
 async function replay(){
  if(busy||!online||!identity)return;const p=store.read();if(!p?.checks.length)return;
  const run=revision;busy=true;ready(p);say('Syncing completed checks…');
  try{
   const result=await request('sync',store.syncPayload(p));if(run!==revision)return;
   const ids=[...result.accepted,...result.rejected];
   if(!store.acknowledge(p,ids))throw Error('Could not confirm the local queue. Retry safely.');
   showLibrary(store.read());
   say(result.accepted.length+' checks synced.'+(result.rejected.length?' '+result.rejected.length+' changed or invalid checks not synced; download current material to review.':''));
  }catch(e){if(run!==revision)return;if(e.status===401||e.status===403||e.status===400){store.invalidate();hide();online=false;identity=null;say('Offline access changed or expired. Saved materials and pending checks were discarded. Reconnect and download again.',true);}else if(e.status===428){hide();online=false;identity=null;connection.textContent='Review Terms in RootTrainer online';say('Review Terms online before syncing. Pending checks remain saved within their existing sync window.',true);}else say('Sync not confirmed. Pending checks remain for a safe retry.',true);}
  finally{if(run===revision){busy=false;ready(store.read());}}
 }
 download.onclick=async()=>{
  if(busy||!online||!identity)return;const run=revision;busy=true;ready(store.read());say('Downloading authorized materials…');
  try{
   const pack=await request('pack');if(run!==revision)return;
   if(!store.save(pack,identity))throw Error('Download could not be saved. Sync existing checks or check browser storage.');
   showLibrary(store.read());say('Learning materials saved in this tab. Keep it open and use Discard offline data when finished.');
   if(!navigator.serviceWorker?.controller)say('Materials saved, but the offline shell is not yet controlling this tab. Reload while connected before relying on offline navigation.');
  }catch(e){if(run===revision){if(e.status===401||e.status===403){store.invalidate();hide();online=false;identity=null;}say(e.message,true);}}
  finally{if(run===revision){busy=false;ready(store.read());}}
 };
 sync.onclick=replay;
 discard.onclick=()=>{++revision;store?.invalidate();hide();identity=null;online=false;busy=false;connection.textContent='Offline data discarded';say('Saved material and pending checks removed in this tab. Other tabs can no longer use their copies.');};
 window.addEventListener('online',()=>refresh());
 window.addEventListener('offline',()=>refresh({auto:false}));
 window.addEventListener('storage',e=>{if(e.key===store?.MARKER||e.key===null){++revision;hide();identity=null;online=false;busy=false;if(!store?.read()){connection.textContent='Offline access invalidated';say('This browser’s account or offline access changed. Reconnect to download again.');}else refresh({auto:false});}});
 window.addEventListener('pagehide',()=>{++revision;hide();});
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){++revision;hide();}else refresh();});
 if(navigator.serviceWorker&&window.isSecureContext)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 refresh();
})();
