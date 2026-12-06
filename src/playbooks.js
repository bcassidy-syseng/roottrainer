// Account-owned, team-scoped copy-only runbooks. No executable content or external service.
import {REFERENCE_ENTRIES} from '../public/reference.mjs';
const refs=new Map(REFERENCE_ENTRIES.map(e=>[e.id,e]));
export const MAX_OWN=20, MAX_PUBLIC=100, MAX_STEPS=12;
export const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const fail=(error,status=400)=>({ok:false,error,status});
const clean=(v,max,required=false)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)&&(!required||v.trim())?v.trim():null;
const ownKey=id=>'playbooks:owner:'+id;
const teamKey=team=>'playbooks:public:'+team;
const key=id=>'playbook:'+id;
const summary=p=>({id:p.id,title:p.title,description:p.description,visibility:p.visibility,author:p.author,updated:p.updated,steps:p.steps.length,revision:p.revision});
const index=async(tx,k)=>{const rows=await tx.get(k);return Array.isArray(rows)?rows:[];};
const upsert=(rows,row)=>[row,...rows.filter(r=>r.id!==row.id)];
export function validatePlaybook(value){
 if(!value||typeof value!=='object'||!validId(value.id)||!Number.isSafeInteger(value.revision)||value.revision<0||!['private','public'].includes(value.visibility))return null;
 const title=clean(value.title,100,true),description=clean(value.description,600),stop=clean(value.stop,600);
 if(title===null||description===null||stop===null||!Array.isArray(value.steps)||!value.steps.length||value.steps.length>MAX_STEPS)return null;
 const steps=[];
 for(const s of value.steps){
  if(!s||typeof s!=='object')return null;
  const instruction=clean(s.instruction,400,true);
  if(instruction===null)return null;
  if(s.referenceId!==undefined&&s.referenceId!==null&&s.referenceId!==''){
   const ref=refs.get(s.referenceId);if(!ref)return null;
   steps.push({instruction,referenceId:ref.id,command:ref.command,note:ref.note,kind:ref.kind,title:ref.title});
  }else{
   const command=clean(s.command,1000);
   if(command===null)return null;
   steps.push({instruction,command});
  }
 }
 const out={title,description,stop,visibility:value.visibility,steps};
 // Bound the expanded record in bytes, including copied authored safety notes.
 return new TextEncoder().encode(JSON.stringify(out)).length<=14000?out:null;
}
export async function playbookAction(tx,acct,action,now){
 const own=await index(tx,ownKey(acct.id)),shared=await index(tx,teamKey(acct.team));
 if(action===undefined)return {ok:true,mine:own,team:shared.filter(r=>!own.some(o=>o.id===r.id))};
 if(!action||typeof action!=='object'||!validId(action.id))return fail('Invalid playbook request.');
 const old=await tx.get(key(action.id));
 const owner=old&&old.owner===acct.id&&old.team===acct.team;
 if(action.action==='get'){
  if(!old||old.team!==acct.team||(!owner&&old.visibility!=='public'))return fail('Playbook not found.',404);
  const {owner:ignored,team:ignoredTeam,...playbook}=old;
  return {ok:true,playbook:{...playbook,editable:!!owner}};
 }
 if(!['save','delete'].includes(action.action))return fail('Invalid playbook action.');
 if(old&&!owner)return fail('Playbook not found.',404);
 if(action.action==='delete'){
  if(!old)return fail('Playbook not found.',404);
  if(action.revision!==old.revision)return fail('This playbook changed. Reopen it before deleting.',409);
  await tx.delete(key(old.id));
  await tx.put(ownKey(acct.id),own.filter(r=>r.id!==old.id));
  if(old.visibility==='public')await tx.put(teamKey(acct.team),shared.filter(r=>r.id!==old.id));
  return {ok:true};
 }
 const value=validatePlaybook(action);
 if(!value)return fail('Enter a title and 1–12 valid steps within the length limits.');
 if(old&&action.revision!==old.revision||!old&&action.revision!==0)return fail('This playbook changed. Reopen it before saving.',409);
 if(!old&&own.length>=MAX_OWN)return fail('Personal playbook limit reached (20).',409);
 if(value.visibility==='public'&&old?.visibility!=='public'&&shared.length>=MAX_PUBLIC)return fail('Team public playbook limit reached (100).',409);
 const row={...value,id:action.id,owner:acct.id,team:acct.team,author:acct.name,revision:(old?.revision||0)+1,updated:now};
 const brief=summary(row);
 await tx.put(key(row.id),row);
 await tx.put(ownKey(acct.id),upsert(own,brief));
 if(row.visibility==='public')await tx.put(teamKey(acct.team),upsert(shared,brief));
 else if(old?.visibility==='public')await tx.put(teamKey(acct.team),shared.filter(r=>r.id!==row.id));
 return {ok:true,summary:brief};
}
export async function deleteOwnedPlaybooks(tx,acct){
 const own=await index(tx,ownKey(acct.id));
 const ids=new Set(own.map(r=>r.id));
 for(const id of ids)await tx.delete(key(id));
 if(ids.size){
  const shared=await index(tx,teamKey(acct.team));
  await tx.put(teamKey(acct.team),shared.filter(r=>!ids.has(r.id)));
 }
 await tx.delete(ownKey(acct.id));
}
