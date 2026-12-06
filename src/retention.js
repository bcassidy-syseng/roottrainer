// Server-clock, deterministic spaced review; no inference from exposure/Prestige.
export const DAY = 86400000;
export const INTERVALS = Object.freeze([1,3,7,14,30,60].map(d=>d*DAY));
export const RETRY_WRONG = 10*60*1000;
export const RETRY_UNSURE = DAY;
export const MAX_PER_SHARD = 256;
export const SHARDS = 32;
export function shardOf(id) {
  let hash=2166136261;
  for(const ch of id)hash=Math.imul(hash^ch.charCodeAt(0),16777619);
  return (hash>>>0)%SHARDS;
}
export const RETENTION_BATCH = 10;
const stageOf = entry => Number.isInteger(entry?.stage) && entry.stage>=0 && entry.stage<INTERVALS.length ? entry.stage : -1;
const count = value => Number.isSafeInteger(value) && value>=0 ? Math.min(value,1000000) : 0;
const inc = value => Math.min(1000000,count(value)+1);

// Only an accepted, answered question supplies evidence. Early correct answers
// do not postpone a scheduled review or advance its interval. 'Not sure' is
// uncertainty, regardless of correctness. Skipped confidence is not inferred.
export function recordRecall(previous,{now,receipt,correct,guess}) {
  if(!Number.isFinite(now)||typeof receipt!=='string'||!receipt||typeof correct!=='boolean')throw new TypeError('Invalid recall event');
  if(previous?.receipt===receipt)return previous;
  if(previous && now<previous.lastAt)return previous;
  const stage=stageOf(previous), due=!!previous && now>=previous.dueAt;
  const next={stage,attempts:inc(previous?.attempts),delayed:count(previous?.delayed),lastAt:now,receipt,dueAt:previous?.dueAt??now};
  if(!correct || guess===true){
    next.stage=-1;
    next.dueAt=now+(correct?RETRY_UNSURE:RETRY_WRONG);
  }else if(!previous){
    next.stage=0;next.dueAt=now+INTERVALS[0];
  }else if(due){
    next.stage=Math.min(stage+1,INTERVALS.length-1);
    next.delayed=inc(previous.delayed);
    next.dueAt=now+INTERVALS[next.stage];
  }
  return next;
}

export function dueItems(records,now,limit=RETENTION_BATCH) {
  return records.filter(r=>r.entry.dueAt<=now).sort((a,b)=>a.entry.dueAt-b.entry.dueAt || (a.id<b.id?-1:a.id>b.id?1:0)).slice(0,limit);
}
export function retentionSummary(records,now) {
  let due=0,recalled=0,stable=0,nextDue=null;
  for(const {entry} of records){
    if(entry.dueAt<=now)due++;
    else if(nextDue===null||entry.dueAt<nextDue)nextDue=entry.dueAt;
    if(entry.delayed>0)recalled++;
    if(entry.stage>=2 && entry.dueAt>now)stable++;
  }
  return {tracked:records.length,due,recalled,stable,nextDue};
}
