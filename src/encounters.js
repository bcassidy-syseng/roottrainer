import {ensureRewards,awardVictory,rewardProjection,dropFor} from './encounter-rewards.js';
// Account DO transactions serialize cooperative credit and privacy policy.
export const MONSTERS=['kernel-golem','packet-wraith','automation-hydra','incident-devourer'];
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
function roll(saved,week){
 if(saved?.current?.week>=week)return saved;
 if(saved)ensureRewards(saved);
 const history=saved?.current?[{...publicWeek(saved.current,saved.current.hp===0?'defeated':'survived'),earned:saved.current.earned},...(saved.history||[])].slice(0,HISTORY_LIMIT):[];
 const recent=history.filter(x=>x.earned>0).slice(0,3);
 const maxHp=recent.length?Math.max(300,Math.min(25000,Math.round((recent.reduce((n,x)=>n+x.earned,0)/recent.length)*.85/50)*50)):FIRST_HP;
 const i=Math.floor(Date.parse(week+'T00:00:00Z')/WEEK);
 const prior=saved?.current,rematch=prior?.hp>0&&nextWeek(prior.week)===week;
 return {current:{week,monster:rematch?prior.monster:MONSTERS[((i%4)+4)%4],generation:rematch?Math.min(3,(prior.generation||0)+1):0,maxHp,hp:maxHp,earned:0},history,...(saved?.rewards?{rewards:saved.rewards}:{})};
}
const member=(saved,week)=>saved?.week===week?saved:{week,keys:[],earned:0,damage:0};
export async function encounterView(tx,acct,now){
 if(!enabledEncounter(await tx.get(encounterPolicyKey(acct.team))))return {enabled:false};
 const key=teamKey(acct.team),old=await tx.get(key),state=roll(old,encounterWeek(now));
 const migrated=ensureRewards(state);
 if(state!==old||migrated)await tx.put(key,state);
 const mine=member(await tx.get(memberKey(acct.id)),state.current.week),current=state.current;
 return {enabled:true,...publicWeek(current,current.hp===0?'defeated':'active'),nextWeek:nextWeek(current.week),yourDamage:mine.damage,history:state.history.map(x=>publicWeek(x,x.status)),rewards:rewardProjection(state)};
}
export async function recordEncounter(tx,acct,events,now){
 if(!events.length)return 0;
 const policy=await tx.get(encounterPolicyKey(acct.team));
 if(!enabledEncounter(policy))return 0;
 const week=encounterWeek(now),valid=events.filter(e=>Number.isFinite(e?.at)&&e.at>=policy.since&&e.at<=now&&encounterWeek(e.at)===week);
 if(!valid.length)return 0;
 const key=teamKey(acct.team),old=await tx.get(key),state=roll(old,week);
 if(state.current.week!==week)return 0;
 const migrated=ensureRewards(state);
 const mine=member(await tx.get(memberKey(acct.id)),week),seen=new Set(mine.keys);
 let total=0,changed=false;
 function apply(key,damage){
  if(seen.has(key)||mine.earned>=PERSONAL_CAP||!damage)return;
  const credit=Math.min(damage,PERSONAL_CAP-mine.earned);
  seen.add(key);mine.keys.push(key);mine.earned+=credit;
  const dealt=Math.min(state.current.hp,credit);
  mine.damage+=dealt;state.current.hp-=dealt;state.current.earned+=credit;total+=dealt;changed=true;
 }
 for(const e of valid){
  if(e.kind==='answer'){
   if(e.correct===true&&typeof e.question==='string'&&/^[a-z0-9-]{1,100}$/.test(e.question))apply('q:'+e.question,e.recall===true&&!e.guess?15:({1:10,2:15,3:20}[e.difficulty]||10));
   if(e.dailyComplete===true&&typeof e.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.day)&&e.day>=week&&e.day<nextWeek(week))apply('daily:'+e.day,25);
  }else if(e.kind==='lesson'&&typeof e.lesson==='string'&&/^[a-z0-9-]{1,100}$/.test(e.lesson))apply('lesson:'+e.lesson,30);
 }
 const rewarded=awardVictory(state.rewards,state.current);
 if(changed){await tx.put(key,state);await tx.put(memberKey(acct.id),mine);}
 else if(state!==old||migrated||rewarded)await tx.put(key,state);
 return total;
}
