/* Local, opt-in learning pack. This script is public; the only stored content
 * is explicitly downloaded in a verified session. No cookies or credentials. */
(function(g){
 'use strict';
 const PACK='rt-offline-pack-v1',MARKER='rt-offline-owner-v1',DAY=86400000,MAX=512000;
 const validIdentity=x=>x&&typeof x.id==='string'&&/^\d{20}$/.test(x.id)&&typeof x.team==='string'&&/^[a-z0-9-]{1,40}$/.test(x.team);
 const marker=()=>{try{return JSON.parse(g.localStorage.getItem(MARKER)||'null');}catch{return null;}};
 const forget=()=>{try{g.sessionStorage.removeItem(PACK);}catch{}};
 function invalidate(){
  forget();
  // A marker rotation also invalidates other open tabs. Never reuse an epoch.
  try{g.localStorage.setItem(MARKER,JSON.stringify({epoch:g.crypto.randomUUID()}));}catch{try{g.localStorage.removeItem(MARKER);}catch{}}
 }
 function observe(identity){
  if(!validIdentity(identity)){invalidate();return null;}
  try{
   let m=marker();
   const flags=identity.features;
   // Invalidate all tabs when a previously verified permission is withdrawn.
   const reduced=flags&&['reference','lessons'].some(k=>m?.features?.[k]===true&&flags[k]===false);
   const topics=Array.isArray(identity.topics)?identity.topics:null;
   const topicReduced=topics&&(!Array.isArray(m?.topics)||m.topics.some(id=>!topics.includes(id)));
   if(!m||m.id!==identity.id||m.team!==identity.team||reduced||topicReduced||(identity.binding&&m.binding&&m.binding!==identity.binding)){
    forget();m={epoch:g.crypto.randomUUID(),id:identity.id,team:identity.team};
   }
   if(identity.binding)m.binding=identity.binding;
   if(topics)m.topics=topics;
   if(flags)m.features={reference:flags.reference===true,lessons:flags.lessons===true};
   g.localStorage.setItem(MARKER,JSON.stringify(m));
   return m;
  }catch{forget();return null;}
 }
 function persist(record){
  try{const raw=JSON.stringify(record);if(raw.length>MAX)throw Error('Pack too large');
   const m=marker();if(!m||m.epoch!==record.epoch||m.id!==record.id||m.team!==record.team||m.binding!==record.binding)return false;
   g.sessionStorage.setItem(PACK,raw);return true;
  }catch{return false;}
 }
 function read(now=Date.now()){
  try{
   const raw=g.sessionStorage.getItem(PACK);
   if(!raw)return null;
   if(raw.length>MAX)throw Error('oversized');
   const p=JSON.parse(raw),m=marker();
   if(!validIdentity(p)||p.schema!==1||!m||p.id!==m.id||p.team!==m.team||p.binding!==m.binding||p.epoch!==m.epoch||!Array.isArray(p.checks)||p.checks.length>100||!Number.isFinite(p.received)||!Number.isFinite(p.lastSeen)||!Number.isFinite(p.deadline)||!Number.isFinite(p.syncDeadline)||now<p.lastSeen||now>=p.syncDeadline)throw Error('invalid or expired');
   // Expire learning text at the lease boundary; retain only minimal queued
   // completion receipts for the limited sync window, never a stale catalog.
   if(now>=p.deadline)p.content=null;
   p.lastSeen=now;
   if(!persist(p))throw Error('storage unavailable');
   return p;
  }catch{forget();return null;}
 }
 function save(pack,identity,now=Date.now()){
  if(!validIdentity(pack)||pack.schema!==1||!pack.ok||!identity||pack.id!==identity.id||pack.team!==identity.team||pack.binding!==identity.binding||!pack.content||typeof pack.grant!=='string'||!/^[a-f0-9]{64}$/.test(pack.grant)||!Number.isSafeInteger(pack.issued)||!Number.isSafeInteger(pack.expires)||pack.expires<=pack.issued||pack.expires-pack.issued>DAY)return false;
  const m=marker();
  if(!m||m.id!==pack.id||m.team!==pack.team||m.binding!==pack.binding)return false;
  const existing=read(now);
  if(existing?.checks.length)return false;
  const record={schema:1,id:pack.id,team:pack.team,binding:pack.binding,epoch:m.epoch,issued:pack.issued,expires:pack.expires,grant:pack.grant,content:pack.content,features:pack.features,checks:[],received:now,lastSeen:now,deadline:now+pack.expires-pack.issued,syncDeadline:now+7*DAY};
  return persist(record);
 }
 function restrict(identity){
  const p=read();
  if(!p)return null;
  if(!validIdentity(identity)||p.id!==identity.id||p.team!==identity.team||p.binding!==identity.binding){forget();return null;}
  let discarded=0;
  if(identity.features?.reference!==true&&p.content)delete p.content.reference;
  if(identity.features?.lessons!==true){if(p.content)delete p.content.lessons;discarded=p.checks.length;p.checks=[];}
  if(p.content&&!p.content.lessons&&!p.content.reference)p.content=null;
  if(!persist(p)){forget();return null;}
  return {pack:p,discarded};
 }
 function queue(id,choice){
  const p=read(),l=p?.content?.lessons?.items?.find(l=>l.id===id);
  if(!l||choice!==l.check.correct)return false;
  if(!p.checks.some(c=>c.lesson===id))p.checks.push({lesson:id,choice,version:l.version});
  return persist(p);
 }
 function acknowledge(expected,ids){
  const p=read();
  if(!p||p.grant!==expected.grant||p.epoch!==expected.epoch)return false;
  p.checks=p.checks.filter(c=>!ids.includes(c.lesson));
  return persist(p);
 }
 function syncPayload(p){return {id:p.id,team:p.team,binding:p.binding,issued:p.issued,expires:p.expires,grant:p.grant,lessonAccess:p.features?.lessons===true,checks:p.checks};}
 g.OfflineStore=Object.freeze({PACK,MARKER,observe,invalidate,forget,read,save,restrict,queue,acknowledge,syncPayload});
})(globalThis);
