// Presentation only. Never modifies award definitions, scores or earned records.
import {BY_ID,SIX} from './achievements.js';

// Core award conditions are scored-round counters; daily can also supply
// that evidence. Practice-specific counters require Practice. Preserve earned
// history even when its original learning mode is no longer enabled.
export function awardAvailable(def,features,topics){
  if(!def)return false;
  if(Array.isArray(topics)) {
    const condition=def.condition||{};
    if(condition.category && !topics.includes(condition.category)) return false;
    if(/core_categor|core_category/.test(condition.metric||'') && !SIX.every(id=>topics.includes(id))) return false;
  }
  switch(def.requiresMode){
    case 'core': return features?.quiz===true||features?.daily===true;
    case 'practice': return features?.practice===true;
    case 'daily': return features?.daily===true;
    case 'duel': return features?.duels===true;
    default: return false;
  }
}
const SAFE_METRICS=new Set(['rounds_completed','unique_correct','category_unique_correct','unique_redeemed','practice_rounds_completed','unique_delayed_redeemed']);
const compareId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
export function achievementPresentation(data,features,topics){
  const list=(data.list||[]).map(item=>({...item,available:!item.retired&&awardAvailable(BY_ID[item.id],features,topics)}));
  // Only measurable, currently available, learning-oriented milestones. No
  // speed, streak, daily attendance, peer comparison, duel or rarity goals.
  const candidates=list.filter(item=>{
    const def=BY_ID[item.id],condition=def?.condition;
    if(item.earned||!item.available||!condition||!SAFE_METRICS.has(condition.metric))return false;
    if(condition.minimumHardUniqueCorrect||condition.difficulty)return false;
    if(!Number.isFinite(item.progress)||!Number.isFinite(item.need)||item.need<=0||item.progress<0||item.progress>=item.need)return false;
    return item.need===1&&item.progress===0 || item.progress>0&&item.need-item.progress<=25&&item.progress/item.need>=0.25;
  }).sort((a,b)=>b.progress/b.need-a.progress/a.need||(a.need-a.progress)-(b.need-b.progress)||compareId(a,b));
  const used=new Set(),milestones=[];
  for(const item of candidates){
    const c=BY_ID[item.id].condition;
    const key=c.metric+':'+(c.category||'');
    if(used.has(key))continue;
    used.add(key);milestones.push(item.id);
    if(milestones.length===3)break;
  }
  return {...data,list,milestones};
}
