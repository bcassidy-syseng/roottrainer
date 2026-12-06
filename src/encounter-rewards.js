// Fixed collectible catalogue: no paid loot, random purchases or scoring effects.
export const ITEMS=Object.freeze({
 'kernel-heart':{name:'Heart of the Kernel',rarity:'Epic',kind:'Relic',icon:'gem',lore:'A fragment of the Golem’s indestructible core.'},
 'kernel-crown':{name:'Crown of the Corrupted Kernel',rarity:'Legendary',kind:'Relic',icon:'crown',lore:'Stone and light reforged through a hard-won rematch.'},
 'wraith-compass':{name:'Compass of the Lost Packet',rarity:'Epic',kind:'Compass',icon:'compass',lore:'Its needle finds a route through even the thickest fog.'},
 'wraith-lantern':{name:'Lantern of the Last Hop',rarity:'Legendary',kind:'Lantern',icon:'lantern',lore:'A spectral beacon reclaimed from the returning Wraith.'},
 'hydra-grimoire':{name:'Grimoire of Many Tasks',rarity:'Epic',kind:'Grimoire',icon:'book',lore:'A living book whose pages write their own careful plans.'},
 'hydra-staff':{name:'Staff of the Three Handlers',rarity:'Legendary',kind:'Staff',icon:'staff',lore:'Three runes awaken when the Hydra finally yields.'},
 'devourer-hourglass':{name:'Hourglass of Containment',rarity:'Epic',kind:'Artifact',icon:'hourglass',lore:'A moment of calm preserved in the midst of chaos.'},
 'devourer-seal':{name:'Seal of the Final Resolution',rarity:'Legendary',kind:'Artifact',icon:'seal',lore:'A seal forged when the returned Devourer was contained.'}
});
const DROPS={'kernel-golem':['kernel-heart','kernel-crown'],'packet-wraith':['wraith-compass','wraith-lantern'],'automation-hydra':['hydra-grimoire','hydra-staff'],'incident-devourer':['devourer-hourglass','devourer-seal']};
const WEEK=604800000;
const next=week=>new Date(Date.parse(week+'T00:00:00Z')+WEEK).toISOString().slice(0,10);
export const dropFor=boss=>DROPS[boss.monster]?.[boss.generation>0?1:0];
export function perfectMonthWeeks(month){
 const d=new Date(month+'-01T00:00:00Z'),days=[];
 d.setUTCDate(d.getUTCDate()+((8-d.getUTCDay())%7));
 while(d.toISOString().startsWith(month)){days.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+7);}
 return days;
}
function blank(){return {loot:{},wins:0,redemptions:0,lastWin:'',streak:0,bestStreak:0,month:'',monthWins:[],perfectMonths:0,lastPerfectMonth:''};}
export function awardVictory(rewards,boss){
 if(boss.hp!==0||!dropFor(boss)||boss.week<=rewards.lastWin)return false;
 const id=dropFor(boss),month=boss.week.slice(0,7);
 const anchor=rewards.protectedWeek>rewards.lastWin?rewards.protectedWeek:rewards.lastWin;
 rewards.streak=anchor&&next(anchor)===boss.week?rewards.streak+1:1;
 rewards.bestStreak=Math.max(rewards.bestStreak,rewards.streak);
 rewards.lastWin=boss.week;rewards.wins++;if(boss.generation>0)rewards.redemptions++;
 rewards.loot[id]=(rewards.loot[id]||0)+1;
 if(rewards.month!==month){rewards.month=month;rewards.monthWins=[];}
 rewards.monthWins.push(boss.week);
 if(rewards.lastPerfectMonth!==month&&perfectMonthWeeks(month).every(w=>rewards.monthWins.includes(w))){
  rewards.perfectMonths++;rewards.lastPerfectMonth=month;
 }
 return true;
}
// Migration is bounded to retained legacy history. Subsequent counts do not age out.
export function ensureRewards(state){
 if(state.rewards)return false;
 state.rewards=blank();
 for(const boss of [...(state.history||[])].reverse())awardVictory(state.rewards,boss);
 awardVictory(state.rewards,state.current);
 return true;
}
export function rewardProjection(state){
 const r=state.rewards,b=state.current;
 const anchor=r.protectedWeek>r.lastWin?r.protectedWeek:r.lastWin;
 const streak=anchor&&(anchor===b.week||next(anchor)===b.week)?r.streak:0;
 return {wins:r.wins,redemptions:r.redemptions,streak,...(r.protectedWeek?{protectedWeek:r.protectedWeek}:{}),bestStreak:r.bestStreak,perfectMonths:r.perfectMonths,
  loot:Object.entries(ITEMS).filter(([id])=>r.loot[id]>0).map(([id,item])=>({id,...item,count:r.loot[id]})),
  ...(b.hp===0?{drop:{id:dropFor(b),...ITEMS[dropFor(b)]},redemption:b.generation>0,perfectMonth:r.lastPerfectMonth===b.week.slice(0,7)&&r.lastWin===b.week}: {})};
}
