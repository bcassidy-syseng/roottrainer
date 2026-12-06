// Authored learning content only; no ranked bank, account profile or favorites.
import {LESSONS,LESSON_TOPICS} from '../public/lessons.mjs';
import {REFERENCE_GROUPS,REFERENCE_ENTRIES,REFERENCE_RECIPES} from '../public/reference.mjs';
import {changeLessonProgress,lessonProgress} from './lesson-progress.js';
export const OFFLINE_LEASE=86400000, OFFLINE_SYNC_WINDOW=7*OFFLINE_LEASE;
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
const versions=new Map();
async function version(lesson){
 if(!versions.has(lesson.id))versions.set(lesson.id,digest(JSON.stringify(lesson)));
 return versions.get(lesson.id);
}
export async function offlineCatalog(features, topics){
 const allowed=id=>!Array.isArray(topics)||topics.includes(id);
 return {
  ...(features.reference?{reference:{groups:REFERENCE_GROUPS,entries:REFERENCE_ENTRIES,recipes:REFERENCE_RECIPES}}:{}),
  ...(features.lessons?{lessons:{topics:Object.fromEntries(Object.entries(LESSON_TOPICS).filter(([id])=>allowed(id))),items:await Promise.all(LESSONS.filter(l=>allowed(l.category)).map(async l=>({...l,version:await version(l)})))}}:{})
 };
}
export function validOfflineChecks(checks){
 return Array.isArray(checks)&&checks.length<=LESSONS.length&&new Set(checks.map(c=>c?.lesson)).size===checks.length&&checks.every(c=>c&&typeof c.lesson==='string'&&c.lesson.length<=100&&Number.isInteger(c.choice)&&c.choice>=0&&c.choice<20&&typeof c.version==='string'&&/^[a-f0-9]{64}$/.test(c.version));
}
// Correct checks only; stale lesson versions and wrong answers are rejected.
// Existing completion is monotonic. Retry after an ambiguous write is safe.
export async function applyOfflineChecks(raw,checks,topics){
 if(!validOfflineChecks(checks))throw Error('Invalid offline checks');
 let progress=lessonProgress(raw),changed=false;
 const accepted=[],rejected=[];
 for(const check of checks){
  const l=LESSONS.find(l=>l.id===check.lesson);
  if(!l||(Array.isArray(topics)&&!topics.includes(l.category))||check.version!==await version(l)||check.choice!==l.check.correct){rejected.push(check.lesson);continue;}
  if(!progress.lessons[l.id]?.completed){
   const out=changeLessonProgress(progress,{action:'answer',lesson:l.id,choice:check.choice,revision:progress.lessons[l.id]?.revision||0});
   progress=out.progress;changed||=out.changed;
  }
  accepted.push(check.lesson);
 }
 return {progress,changed,accepted,rejected};
}
