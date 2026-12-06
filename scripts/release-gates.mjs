import {createHash} from 'node:crypto';
export const REQUIRED_GATES=Object.freeze(["inventory","policies","terms","authorization","data-rights","rights","incident","disclosure","accessibility","providers","budget","review"]);
const DIGEST=/^[a-f0-9]{64}$/;
const SHA=/^[a-f0-9]{40}$/;
const dateOnly=/^\d{4}-\d{2}-\d{2}$/;
const evidenceId=/^[A-Za-z0-9][A-Za-z0-9._-]{2,95}$/;

// Length-prefix both pathname and bytes; sorting by path avoids locale-dependent
// output. Approval record itself is excluded to avoid self-reference.
export function releaseDigest(entries){
 const h=createHash('sha256');
 for(const [path,bytes] of [...entries].sort(([a],[b])=>a<b?-1:a>b?1:0)){
  const name=Buffer.from(path,'utf8'),data=Buffer.from(bytes);
  h.update(String(name.length)+':').update(name).update(String(data.length)+':').update(data);
 }
 return h.digest('hex');
}
export function validateRelease({review,digest,head,approvedSha,today=new Date().toISOString().slice(0,10)}){
 const errors=[];
 if(review?.schema!==1)errors.push('Unknown approval record schema');
 if(!DIGEST.test(digest||'')||review?.reviewedDigest!==digest)errors.push('Exact release content has not been approved');
 if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(review?.policyVersion||''))errors.push('Approved policy version missing');
 if(!SHA.test(head||'')||approvedSha!==head)errors.push('Protected environment approval must match the exact release commit');
 const actual=Object.keys(review?.gates||{});
 if(actual.length!==REQUIRED_GATES.length||actual.some(k=>!REQUIRED_GATES.includes(k)))errors.push('Approval gate set is incomplete or unexpected');
 for(const key of REQUIRED_GATES){
  const gate=review?.gates?.[key];
  const day=gate?.reviewedOn;
  const stamp=typeof day==='string'&&dateOnly.test(day)?Date.parse(day+'T00:00:00Z'):NaN;
  const validDate=Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===day&&day<=today;
  if(gate?.status!=='approved'||!evidenceId.test(gate?.evidence||'')||!validDate)errors.push('Approval missing or invalid: '+key);
 }
 return errors;
}
