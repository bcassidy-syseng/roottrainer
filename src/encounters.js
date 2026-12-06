import {syncRelics,publicRelics,spendRelic,refundRelic,sealKey} from './relics.js';
import {ensureRewards,awardVictory,rewardProjection,dropFor} from './encounter-rewards.js';
// Account DO transactions serialize cooperative credit and privacy policy.
import {MONSTERS,monsterSettings,DEFAULT_DAMAGE} from './monster-catalog.js';
export {MONSTERS};
export const PERSONAL_CAP=3000,HISTORY_LIMIT=12,FIRST_HP=1000;
const WEEK=604800000;
export function encounterWeek(at){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at)).map(x=>[x.type,x.value]));
 const d=new Date(Date.UTC(+p.year,+p.month-1,+p.day));d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);
}
export const nextWeek=week=>new Date(Date.parse(week+'T00:00:00Z')+WEEK).toISOString().slice(0,10);
const teamKey=team=>'encounter-team:'+team;
export const memberKey=id=>'encounter-member:'+id;
export const encounterPolicyKey=team=>'encounter-policy:'+team;
export const enabledEncounter=p=>p?.enabled===true&&Number.isFinite(p.since);
const publicWeek=(x,status)=>({week:x.week,monster:x.monster,generation:x.generation||0,maxHp:x.maxHp,hp:x.hp,status,...(x.hp===0?{dropId:dropFor(x)}:{})});
async function settleSeal(tx,state,week){
 if(!state?.shield||state.current.week>=week)return;
 const shield=state.shield;
 ensureRewards(state);
 const protectedLoss=state.current.hp>0&&shield.week===state.current.week&&nextWeek(state.current.week)===week&&state.rewards.lastWin&&nextWeek(state.rewards.lastWin)===shield.week;
 if(protectedLoss)state.rewards.protectedWeek=shield.week;
 else if(await tx.get('acct:'+shield.player)){
  const key=sealKey(shield.player),r=syncRelics(await tx.get(key),state.rewards.loot,['devourer-seal']);refundRelic(r,'devourer-seal');await tx.put(key,r);
 }
 delete state.shield;
}
async function loadState(tx,team,week){
 const key=teamKey(team),old=await tx.get(key),policy=await tx.get(encounterPolicyKey(team)),settings=monsterSettings(policy);
 await settleSeal(tx,old,week);
 const state=roll(old,week,settings),migrated=ensureRewards(state);
 if(state!==old||migrated)await tx.put(key,state);
 // A queued boss is a one-encounter choice. Do not consume it on previews or during an existing fight.
 if(state!==old&&settings.nextMonster!=='auto')await tx.put(encounterPolicyKey(team),{...policy,settings:{...settings,nextMonster:'auto'}});
 return state;
}
export async function relicSource(tx,acct,now,action){
 if(!enabledEncounter(await tx.get(encounterPolicyKey(acct.team))))return {enabled:false};
 const week=encounterWeek(now),state=await loadState(tx,acct.team,week),key=sealKey(acct.id);
 const r=syncRelics(await tx.get(key),state.rewards.loot,['devourer-seal']);
 if(action==='arm'){
  if(state.shield?.player!==acct.id){
   if(state.shield)return {error:'The team already has a pledged Seal.'};
   if(state.current.hp===0||!state.rewards.lastWin||nextWeek(state.rewards.lastWin)!==week)return {error:'There is no unbroken victory streak to protect this week.'};
   if(!spendRelic(r,'devourer-seal','seal:'+week))return {error:'No Seal charge available.'};
   state.shield={player:acct.id,week};await tx.put(teamKey(acct.team),state);
  }
 }else if(action==='disarm'&&state.shield?.player===acct.id){
  refundRelic(r,'devourer-seal');r.receipts=r.receipts.filter(x=>x!=='seal:'+week);delete state.shield;await tx.put(teamKey(acct.team),state);
 }
 await tx.put(key,r);
 return {enabled:true,loot:state.rewards.loot,seal:publicRelics(r,['devourer-seal'])[0]||null,shield:state.shield?{week:state.shield.week,yours:state.shield.player===acct.id}:null,canShield:state.current.hp>0&&!!state.rewards.lastWin&&nextWeek(state.rewards.lastWin)===week};
}
export async function forgetSeal(tx,acct){
 const key=teamKey(acct.team),state=await tx.get(key);
 if(state?.shield?.player===acct.id){delete state.shield;await tx.put(key,state);}
 await tx.delete(sealKey(acct.id));
}
function roll(saved,week,settings){
 if(saved?.current?.week>=week)return saved;
 if(saved)ensureRewards(saved);
 const history=saved?.current?[{...publicWeek(saved.current,saved.current.hp===0?'defeated':'survived'),earned:saved.current.earned},...(saved.history||[])].slice(0,HISTORY_LIMIT):[];
 const recent=history.filter(x=>x.earned>0).slice(0,3);
 const maxHp=settings.hpMode==='fixed'?settings.fixedHp:recent.length?Math.max(300,Math.min(25000,Math.round((recent.reduce((n,x)=>n+x.earned,0)/recent.length)*.85/50)*50)):FIRST_HP;
 const i=Math.floor(Date.parse(week+'T00:00:00Z')/WEEK);
 const prior=saved?.current,roster=settings.roster,rematch=settings.nextMonster==='auto'&&settings.rematches&&prior?.hp>0&&nextWeek(prior.week)===week&&roster.includes(prior.monster);
 let monster=rematch?prior.monster:settings.nextMonster!=='auto'?settings.nextMonster:roster[((i%roster.length)+roster.length)%roster.length];
 if(!rematch&&settings.nextMonster==='auto'&&roster.length>1&&monster===prior?.monster)monster=roster[(roster.indexOf(monster)+1)%roster.length];
 return {current:{week,monster,generation:rematch?Math.min(3,(prior.generation||0)+1):0,maxHp,hp:maxHp,earned:0,damagePolicy:{...settings.damage},personalCap:settings.personalCap},history,...(saved?.rewards?{rewards:saved.rewards}:{})};
}
const member=(saved,week)=>saved?.week===week?saved:{week,keys:[],earned:0,damage:0};
// Developer projection: inspection never creates, rolls or modifies a live boss.
export async function encounterAdminSummary(tx,team){
 const policy=await tx.get(encounterPolicyKey(team)),state=await tx.get(teamKey(team));
 return {enabled:enabledEncounter(policy),settings:monsterSettings(policy),current:state?.current?publicWeek(state.current,state.current.hp===0?'defeated':'active'):null};
}
export async function encounterView(tx,acct,now){
 if(!enabledEncounter(await tx.get(encounterPolicyKey(acct.team))))return {enabled:false};
 const state=await loadState(tx,acct.team,encounterWeek(now));
 const mine=member(await tx.get(memberKey(acct.id)),state.current.week),current=state.current;
 return {enabled:true,...publicWeek(current,current.hp===0?'defeated':'active'),nextWeek:nextWeek(current.week),yourDamage:mine.damage,history:state.history.map(x=>publicWeek(x,x.status)),rewards:rewardProjection(state)};
}
export async function recordEncounter(tx,acct,events,now,battle){
 if(!events.length)return 0;
 const policy=await tx.get(encounterPolicyKey(acct.team));
 if(!enabledEncounter(policy))return 0;
 const week=encounterWeek(now),valid=events.filter(e=>Number.isFinite(e?.at)&&e.at>=policy.since&&e.at<=now&&encounterWeek(e.at)===week);
 if(!valid.length)return 0;
 const key=teamKey(acct.team),state=await loadState(tx,acct.team,week);
 if(state.current.week!==week)return 0;
 const mine=member(await tx.get(memberKey(acct.id)),week),seen=new Set(mine.keys),damagePolicy=state.current.damagePolicy||DEFAULT_DAMAGE,cap=state.current.personalCap||PERSONAL_CAP;
 const previousHp=state.current.hp;
 let total=0,changed=false;
 function apply(key,damage){
  if(seen.has(key)||mine.earned>=cap||!damage)return;
  const credit=Math.min(damage,cap-mine.earned);
  seen.add(key);mine.keys.push(key);mine.earned+=credit;
  const dealt=Math.min(state.current.hp,credit);
  mine.damage+=dealt;state.current.hp-=dealt;state.current.earned+=credit;total+=dealt;changed=true;
 }
 for(const e of valid){
  if(e.kind==='answer'){
   if(e.correct===true&&typeof e.question==='string'&&/^[a-z0-9-]{1,100}$/.test(e.question))apply('q:'+e.question,(e.recall===true&&!e.guess?damagePolicy.recall:(damagePolicy[({1:'foundation',2:'applied',3:'advanced'}[e.difficulty]||'foundation')]))*(e.relicDouble===true?2:1));
   if(e.dailyComplete===true&&typeof e.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.day)&&e.day>=week&&e.day<nextWeek(week))apply('daily:'+e.day,damagePolicy.daily);
  }else if(e.kind==='lesson'&&typeof e.lesson==='string'&&/^[a-z0-9-]{1,100}$/.test(e.lesson))apply('lesson:'+e.lesson,damagePolicy.lesson);
 }
 const rewarded=awardVictory(state.rewards,state.current);
 if(changed){await tx.put(key,state);await tx.put(memberKey(acct.id),mine);}
 else if(rewarded)await tx.put(key,state);
 // Optional, sanitized receipt for the initiating user's visible interaction; no extra storage or requests.
 if(battle&&total>0){const c=state.current;Object.assign(battle,{monster:c.monster,week,damage:total,yourDamage:mine.damage,hp:c.hp,maxHp:c.maxHp,kind:c.hp===0?'victory':previousHp>c.maxHp/4&&c.hp<=c.maxHp/4?'enraged':'hit'});}
 return total;
}
