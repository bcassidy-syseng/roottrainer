// Personal charge state. Team collection totals are supplied only by an authenticated
// internal Worker call, never from public request fields. Ownership survives spending.
export const CHARGE_CAP=3;
export const RELIC_IDS=['kernel-heart','kernel-crown','wraith-compass','wraith-lantern','hydra-grimoire','hydra-staff','devourer-hourglass','devourer-seal'];
export const ROUND_RELICS=RELIC_IDS.filter(id=>!id.startsWith('devourer-'));
export const relicKey=id=>'relics:'+id;
export const sealKey=id=>'relic-seal:'+id;
export function syncRelics(raw,loot,ids=RELIC_IDS){
 const r={seen:{},charges:{},equipped:{},receipts:[],...raw};
 for(const id of ids){
  const total=Number.isSafeInteger(loot?.[id])&&loot[id]>=0?loot[id]:0;
  const before=r.seen[id]||0;
  if(total>before){r.seen[id]=total;r.charges[id]=Math.min(CHARGE_CAP,(r.charges[id]||0)+total-before);}
 }
 return r;
}
export function publicRelics(r,ids=RELIC_IDS){
 return ids.filter(id=>r.seen[id]>0).map(id=>({id,owned:r.seen[id],charges:r.charges[id]||0,equipped:r.equipped[id]===true,cap:CHARGE_CAP}));
}
export function spendRelic(r,id,receipt){
 if(r.receipts.includes(receipt))return true;
 if(!RELIC_IDS.includes(id)||!(r.charges[id]>0))return false;
 r.charges[id]--;r.receipts=[receipt,...r.receipts].slice(0,128);return true;
}
export function refundRelic(r,id){if(r.seen[id]>0)r.charges[id]=Math.min(CHARGE_CAP,(r.charges[id]||0)+1);}
