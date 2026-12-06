// Unscored lesson checks only. No ranked question data, score or achievement mutations.
import { LESSONS } from '../public/lessons.mjs';
const catalog = new Map(LESSONS.map(l => [l.id,l]));
const validChoice = (lesson,choice) => Number.isInteger(choice) && choice >= 0 && choice < lesson.check.options.length;

export function validateLessonAction(action) {
  if (!action || typeof action !== 'object') return false;
  const lesson = catalog.get(action.lesson);
  if (!lesson) return false;
  if (action.action === 'open') return true;
  return action.action === 'answer' && validChoice(lesson,action.choice) &&
    Number.isSafeInteger(action.revision) && action.revision >= 0;
}

// Only stable catalog IDs can enter the bounded record. The counter is server
// ordered; a browser clock is never trusted. Reopening a completed lesson does
// not disturb its saved completion or the most recent unfinished lesson.
export function lessonProgress(raw, topics) {
  const rows = {};
  for (const [id,lesson] of catalog) {
    if (Array.isArray(topics) && !topics.includes(lesson.category)) continue;
    const row = raw?.lessons?.[id];
    if (!row || !Number.isSafeInteger(row.order) || row.order < 1) continue;
    const completed = row.completed === true;
    const choice = completed ? lesson.check.correct : validChoice(lesson,row.choice) ? row.choice : null;
    rows[id] = {order:row.order,revision:Number.isSafeInteger(row.revision)&&row.revision>=0?row.revision:0,choice,completed};
  }
  const resume = {};
  for (const [id,row] of Object.entries(rows)) {
    const category = catalog.get(id).category;
    if (!row.completed && (!resume[category] || row.order > rows[resume[category]].order)) resume[category] = id;
  }
  return {lessons:rows,resume};
}

export function changeLessonProgress(raw, action) {
  if (!validateLessonAction(action)) throw new Error('Invalid lesson action');
  const progress = lessonProgress(raw);
  const rows = progress.lessons, id = action.lesson, lesson = catalog.get(id);
  const old = rows[id];
  let changed = false, conflict = false;
  // Completion is monotonic. A correct answer on a stale device is still valid;
  // stale incorrect answers cannot overwrite a newer answer or completion.
  if (!old?.completed) {
    const row = old || {order:0,revision:0,choice:null,completed:false};
    const correct = action.action === 'answer' && action.choice === lesson.check.correct;
    if (action.action === 'answer' && !correct && action.revision !== row.revision && row.choice !== action.choice) {
      conflict = true;
    } else {
      const activate = progress.resume[lesson.category] !== id;
      if (activate || !old) {
        // Rebase the tiny bounded ordering on each activation; no unbounded counter.
        const ordered = Object.entries(rows).filter(([key])=>key!==id).sort((a,b)=>a[1].order-b[1].order);
        ordered.forEach(([,r],i)=>{r.order=i+1;});
        row.order=ordered.length+1;
        changed=true;
      }
      if (action.action === 'answer' && row.choice !== action.choice) {
        row.choice=action.choice;row.revision++;changed=true;
      }
      if (correct) {row.completed=true;changed=true;}
      rows[id]=row;
    }
  }
  return {changed,conflict,progress:lessonProgress({lessons:rows})};
}

// Dashboard aggregation never includes submitted choices or raw lesson state.
export function lessonSummary(raw, allowed) {
  const progress=lessonProgress(raw,allowed),topics={};
  const lessons=LESSONS.filter(l=>!Array.isArray(allowed)||allowed.includes(l.category));
  for(const lesson of lessons){
    const row=topics[lesson.category]||={total:0,completed:0,started:0};
    row.total++;
    if(progress.lessons[lesson.id]?.completed)row.completed++;
    else if(progress.lessons[lesson.id])row.started++;
  }
  return {total:lessons.length,completed:Object.values(topics).reduce((n,t)=>n+t.completed,0),started:Object.values(topics).reduce((n,t)=>n+t.started,0),topics};
}
