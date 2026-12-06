// RTPRIV-08A: explicit personal projections; never serialize a raw account,
// session, round snapshot, duel, or team object. Read-only, bounded export.
const fields=(row,keys)=>Object.fromEntries(keys.filter(k=>['string','number','boolean'].includes(typeof row?.[k])||row?.[k]===null).map(k=>[k,row[k]]));
const mapFields=(obj,keys)=>Object.fromEntries(Object.entries(obj||{}).map(([id,row])=>[id,fields(row,keys)]));
const strings=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'):[];
const numericMap=v=>Object.fromEntries(Object.entries(v||{}).filter(([,n])=>Number.isFinite(n)));
// Only fixed catalogue IDs and user-facing ownership/charge fields; never
// export internal replay receipts or a teammate's shield pledge.
import {RELIC_IDS,publicRelics,syncRelics} from './relics.js';
const relicProjection=raw=>publicRelics(syncRelics(raw,{}),RELIC_IDS);
export async function accountExport(storage,acct){
 const id=acct.id,team=acct.team;
 const [lessons,favorites,encounter,owned,intrusion,seal]=await Promise.all([
  storage.get('lesson-progress:'+id),storage.get('reference-favorites:'+id),
  storage.get('encounter-member:'+id),storage.get('playbooks:owner:'+id),
  storage.get('encounter-intrusion:'+id),storage.get('relic-seal:'+id)
 ]);
 const playbooks=[];
 for(const item of (Array.isArray(owned)?owned:[]).slice(0,20)){
  if(typeof item?.id!=='string'||!(/^[a-f0-9]{32}$/).test(item.id))continue;
  const p=await storage.get('playbook:'+item.id);
  if(!p||p.owner!==id||p.team!==team)continue;
  playbooks.push({...fields(p,['id','title','description','stop','visibility','revision','updated']),
   steps:(Array.isArray(p.steps)?p.steps:[]).slice(0,12).map(s=>fields(s,['instruction','referenceId','command','note','kind','title']))});
 }
 return {profile:fields(acct,['id','name','team','created']),
  passkeys:(Array.isArray(acct.passkeys)?acct.passkeys:[]).map(p=>fields(p,['label','created','used'])),
  lessons:mapFields(lessons?.lessons,['order','revision','choice','completed']),
  referenceFavorites:strings(favorites),playbooks,
  encounterContribution:fields(encounter,['week','earned','damage']),
  ...(intrusion?{monsterIntrusions:fields(intrusion,['enabled','day','count','lastAt','lastWeek','farewellWeek'])}:{}),
  ...(seal?{seal:relicProjection(seal)}:{})};
}
const answered=a=>fields(a,['id','category','difficulty','correct','points','guess','picked']);
export async function teamExport(storage,id){
 const [p,ach,prestige,seen,miss,open,last,duelIds,preference,relics]=await Promise.all(
  ['p:','ach:','prestige:','seen:','miss:','open:','last:','duels:','duel-pref:','relics:'].map(k=>storage.get(k+id)));
 const round=open&&await storage.get('round:'+open);
 const ownRound=round?.player===id?{...fields(round,['category','n','score','right','practice','from','tier','daily']),
  answered:(Array.isArray(round.answers)?round.answers:[]).map(answered)}:null;
 const review=last?.result?.done?.review;
 const recall=[];
 // Fixed 32-shard layout; exclude internal replay receipts.
 for(let i=0;i<32;i++){
  const shard=await storage.get('recall:'+id+':'+i);
  for(const [question,entry] of Object.entries(shard||{}))recall.push({question,...fields(entry,['stage','attempts','delayed','lastAt','dueAt'])});
 }
 const duels=[];
 for(const duelId of strings(duelIds).slice(0,101)){
  const d=await storage.get('duel:'+duelId);
  if(!d||![d.from?.id,d.to?.id].includes(id))continue;
  duels.push({...fields(d,['category','created','expires','ended','status']),
   role:d.from.id===id?'challenger':'recipient',yourResult:fields(d.plays?.[id],['score','right','n','done','at'])});
 }
 const daily=[],reports=[],limited=[];
 if(typeof storage.list==='function'){
  // Explicit cap prevents an unbounded cross-team-history scan on the Free plan.
  for(const prefix of ['dscore:','reports:']){
   const rows=await storage.list({prefix,limit:500});
   if(rows.size>=500)limited.push(prefix==='dscore:'?'dailyScores':'questionReports');
   for(const [key,row] of rows){
    if(prefix==='dscore:'&&Object.hasOwn(row||{},id))daily.push({date:key.slice(prefix.length),...fields(row[id],['score','right','n','done','at'])});
    if(prefix==='reports:'&&Array.isArray(row))for(const item of row)if(item.player===id)reports.push({question:key.slice(prefix.length),...fields(item,['reason','note','at'])});
   }
  }
 }else limited.push('dailyScores','questionReports');
 return {scored:fields(p,['rounds','answered','right','points']),best:mapFields(p?.best,['score','right','at']),
  dailySummary:fields(p?.daily,['played','streak','best','last','wins']),
  duelSummary:fields(p?.duelRecord,['w','l','t']),duelPreference:typeof preference==='boolean'?preference:null,
  questionProgress:mapFields(ach?.q,['c','d','s','ok','f']),earnedAchievements:numericMap(ach?.earned),
  prestige:mapFields(prestige?.categories,['rank','at']),seenQuestions:strings(seen),missedQuestions:strings(miss),
  currentRound:ownRound,lastResult:last?{...fields(last,['at','choice']),summary:fields(last.result?.done,['score','right','total','category']),review:Array.isArray(review)?review.map(answered):[]}:null,
  recall,duels,dailyScores:daily,questionReports:reports,limitedHistory:limited,...(relics?{relics:relicProjection(relics)}:{})};
}
