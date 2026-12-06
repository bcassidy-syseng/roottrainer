import {test} from 'node:test';
import assert from 'node:assert/strict';
import {memoryStorage} from './helpers/worker-env.js';
import {encounterView,recordEncounter,encounterPolicyKey} from '../src/encounters.js';
import {ITEMS,perfectMonthWeeks} from '../src/encounter-rewards.js';
const start=Date.parse('2026-12-07T05:00:00Z'),WEEK=604800000,acct={id:'a',team:'alpha'},peer={id:'b',team:'alpha'};
const events=at=>Array.from({length:150},(_,i)=>({kind:'answer',at,question:'q-'+i,correct:true,difficulty:3}));
test('surviving boss evolves, redemption loot is shared, drops never repeat on retries, later defeat resets streak without deleting loot',async()=>{
 const s=memoryStorage();await s.put(encounterPolicyKey('alpha'),{enabled:true,since:start});
 const first=await encounterView(s,acct,start);
 const next=await encounterView(s,acct,start+WEEK);
 assert.equal(next.monster,first.monster);assert.equal(next.generation,1);assert.equal(next.hp,1000);assert.equal(next.history[0].status,'survived');assert.equal(next.rewards.wins,0);
 await recordEncounter(s,acct,events(start+WEEK),start+WEEK);
 const victory=await encounterView(s,peer,start+WEEK);assert.equal(victory.hp,0);assert.equal(victory.rewards.wins,1);assert.equal(victory.rewards.redemptions,1);assert.equal(victory.rewards.streak,1);assert.equal(victory.rewards.drop.rarity,'Legendary');assert.equal(victory.rewards.loot[0].count,1);
 await recordEncounter(s,acct,events(start+WEEK),start+WEEK);
 assert.equal((await encounterView(s,acct,start+WEEK)).rewards.loot[0].count,1);
 const following=await encounterView(s,acct,start+2*WEEK);
 assert.equal(following.generation,0);assert.equal(following.rewards.streak,1);
 const lost=await encounterView(s,acct,start+3*WEEK);assert.equal(lost.rewards.streak,0);assert.equal(lost.rewards.loot[0].count,1);assert.equal(lost.rewards.bestStreak,1);
});
test('perfect calendar month requires every Monday; lifetime loot survives bounded Chronicle',async()=>{
 const s=memoryStorage(),first=Date.parse('2027-02-01T05:00:00Z');
 assert.deepEqual(perfectMonthWeeks('2027-02'),['2027-02-01','2027-02-08','2027-02-15','2027-02-22']);
 assert.equal(perfectMonthWeeks('2026-11').length,5);
 await s.put(encounterPolicyKey('alpha'),{enabled:true,since:first});
 for(let n=0;n<4;n++){const at=first+n*WEEK;await recordEncounter(s,acct,events(at),at);}
 const won=await encounterView(s,acct,first+3*WEEK);
 assert.equal(won.rewards.wins,4);assert.equal(won.rewards.streak,4);assert.equal(won.rewards.perfectMonths,1);
 assert.equal(won.rewards.loot.reduce((sum,x)=>sum+x.count,0),4);
 for(let n=4;n<25;n++)await encounterView(s,acct,first+n*WEEK);
 const later=await encounterView(s,peer,first+24*WEEK);assert.equal(later.history.length,12);assert.equal(later.rewards.streak,0);assert.equal(later.rewards.bestStreak,4);assert.equal(later.rewards.perfectMonths,1);assert.equal(later.rewards.loot.reduce((sum,x)=>sum+x.count,0),4);
 assert.equal(Object.keys(ITEMS).length,8);
});
test('legacy weekly wins backfill only once',async()=>{
 const s=memoryStorage();await s.put(encounterPolicyKey('alpha'),{enabled:true,since:start});
 await s.put('encounter-team:alpha',{current:{week:'2026-12-07',monster:'kernel-golem',maxHp:1000,hp:0,earned:1000},history:[{week:'2026-11-30',monster:'packet-wraith',maxHp:1000,hp:0,status:'defeated',earned:1000}]});
 for(let i=0;i<2;i++){const v=await encounterView(s,acct,start);assert.equal(v.rewards.wins,2);assert.equal(v.rewards.streak,2);assert.equal(v.rewards.loot.reduce((sum,x)=>sum+x.count,0),2);}
});
