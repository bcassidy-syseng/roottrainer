'use strict';
const API = '/api';
let ACCOUNT = null;
let AUTH_STATE = 'checking'; // Only an explicit sign-in response confirms a missing session.
let EXPIRED_ACCOUNT = null;
// Route revisions distinguish A → B → A from the original A, even for the same account.
// A view that starts a fresh load (including an in-place retry) also invalidates older loads.
let VIEW_REVISION = 0;
function viewGuard() {
  const revision = VIEW_REVISION, account = ACCOUNT, hash = location.hash;
  return () => revision === VIEW_REVISION && account === ACCOUNT && hash === location.hash;
}
function beginView() { VIEW_REVISION++; return viewGuard(); }
const canLearn = id => ACCOUNT?.features?.[id] !== false;
const competition = () => ACCOUNT?.competitionMode === 'competitive' ? 'competitive' : ACCOUNT?.competitionMode === 'friendly' ? 'friendly' : 'collaborative';
const boardLabel = () => competition() === 'collaborative' ? 'Team Progress' : 'Leaderboards';
const app = document.getElementById('app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sound = (name,once) => globalThis.RootTrainerAudio?.play(name,once);
// Intentional navigation only; passive focus, loading and rendering stay silent.
document.addEventListener('click',e=>{if(!e.isTrusted||e.defaultPrevented)return;const el=e.target?.closest?.('.bottomnav a[href], .appbar .acct, a.review-back, a.lesson-back');if(el&&el.getAttribute('href')!==location.hash)sound('menu');});
// Device-level sensory preference: independent of sound and OS motion.
// Default preserves previous behavior. No identifiers or server writes.
const HAPTIC_KEY='roottrainer:haptics:v1';
let hapticEnabled=true;
try{hapticEnabled=localStorage.getItem(HAPTIC_KEY)!=='off';}catch{}
function setHaptics(enabled){
  hapticEnabled=enabled===true;
  if(!hapticEnabled){try{navigator.vibrate?.(0);}catch{}}
  try{localStorage.setItem(HAPTIC_KEY,hapticEnabled?'on':'off');return true;}catch{return false;}
}
window.addEventListener('storage',e=>{
  if(e.key===HAPTIC_KEY||e.key===null){
    try{hapticEnabled=localStorage.getItem(HAPTIC_KEY)!=='off';}catch{}
    if(!hapticEnabled){try{navigator.vibrate?.(0);}catch{}}
    const control=document.getElementById('haptic-toggle');if(control)control.checked=hapticEnabled;
  }
});
const buzz=ms=>{if(!hapticEnabled)return;try{navigator.vibrate?.(ms);}catch{}};
const calm = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;


/** Each topic's badge: an emoji and a colour. */
const LOOK = {
  'ssh-troubleshooting': ['🔑', '#75b6ed'],
  'log-collection': ['📑', '#8fd46f'],
  'boot-recovery': ['⏻', '#e1b86d'],
  'network-troubleshooting': ['🔌', '#bca1e8'],
  'itil': ['🔄', '#69c9c7'],
  mixed: ['🎲', '#5fc79a'], daily: ['☀️', '#dcb462'], practice: ['🎯', '#5fc79a'],
  'networking-dns': ['🌐','#75b6ed'], 'incident-response': ['🚨','#e1b86d'], 'spot-the-bug': ['🐛','#bca1e8'],
  'linux-cli': ['⌨️', '#7fb0d8'], 'linux-admin': ['🖥️', '#e0c35a'], 'ansible-core': ['🛰️', '#e08a8a'], 'ansible-playbooks': ['📋', '#8fd46f'],
};
const look = id => LOOK[id] || ['✦', '#5fc79a'];
const LOGO = '<img class="brand-icon" src="/icon-192.png" alt="" aria-hidden="true" width="30" height="30">';
const MAX = 1500;   // the best possible round (10 × 150)

let POLICY_REQUEST = 0, POLICY_APPLIED = 0;
// Bound stalled reads/writes; a timed-out write has an unknown outcome, not a rollback.
function connectionError(message) {
  const error = new Error(message || 'Could not reach RootTrainer. Check your connection and try again.');
  error.connection = true;
  return error;
}
async function requestJson(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.method && options.method !== 'GET' ? 30000 : 15000);
  try {
    const res = await fetch(path, { ...options, cache: 'no-store', signal: controller.signal });
    let out;
    try { out = await res.json(); } catch { throw connectionError('RootTrainer returned an incomplete response. Try again.'); }
    if (!out || typeof out !== 'object' || Array.isArray(out)) throw connectionError('RootTrainer returned an incomplete response. Try again.');
    if (res.status >= 500 || res.status === 429 || res.status === 408) throw connectionError(out.error || 'RootTrainer is temporarily unavailable. Try again.');
    return { res, out };
  } catch (e) {
    if (e.connection) throw e;
    throw connectionError();
  } finally { clearTimeout(timer); }
}
async function api(path, method, body) {
  const requestAccount = ACCOUNT, policyRequest = ++POLICY_REQUEST;
  const { res, out } = await requestJson(API + path, { method: method || 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && out.signIn) {
    if (ACCOUNT === requestAccount && requestAccount) {
      globalThis.OfflineStore?.invalidate();
      EXPIRED_ACCOUNT = { id: requestAccount.id, hash: location.hash };
      dismissIntrusion(); ACCOUNT = null; VIEW_REVISION++; CATS = null; ME = null; R = null; LAST = null;
      AUTH_STATE = 'ready';
      queueMicrotask(() => { if (!ACCOUNT) loginView(); });
    }
    throw new Error(out.error || 'Sign in again.');
  }
  if(path==='/auth/me'&&res.ok&&out.ok&&ACCOUNT===requestAccount){globalThis.OfflineStore?.observe(out);if(requestAccount){requestAccount.encounters=out.encounters===true;if(!requestAccount.encounters)dismissIntrusion();}}
  const policy = res.headers.get('X-RootTrainer-Competition-Mode') || (['/boards','/categories','/auth/me'].includes(path) ? out.competitionMode : null);
  if (requestAccount && ACCOUNT === requestAccount && policyRequest >= POLICY_APPLIED && ['collaborative','friendly','competitive'].includes(policy)) {
    POLICY_APPLIED = policyRequest; requestAccount.competitionMode = policy;
  }
  if (!res.ok && !out.gone && !out.soon) { const err = new Error(out.error || 'Something went wrong (' + res.status + ').'); err.body = out; err.status = res.status; throw err; }
  return out;
}

// Shared design primitives: decorative SVGs must be paired with visible text
// or an accessible name on the parent. Keep existing path geometry.
const UI_ICONS=Object.freeze({
  play:'<path d="M5 7l5 5-5 5M12 17h7"/>',
  rankings:'<path d="M5 20V10M12 20V4M19 20v-7"/>',
  duels:'<path d="M5 19 19 5M14 5h5v5M19 19 5 5M5 10V5h5"/>',
  awards:'<circle cx="12" cy="9" r="5"/><path d="M8.5 13 7 21l5-3 5 3-1.5-8"/>',
  playbooks:'<path d="M4 5h6a3 3 0 0 1 3 3v13a4 4 0 0 0-3-2H4ZM20 5h-4a3 3 0 0 0-3 3v13a4 4 0 0 1 3-2h4Z"/>',
  account:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  chevron:'<path d="m4 6 4 4 4-4"/>',
  copy:'<rect x="7" y="6" width="10" height="11" rx="2"/><path d="M13 3H5a2 2 0 0 0-2 2v8"/>'
});
function uiIcon(name){
  if(!Object.hasOwn(UI_ICONS,name))return '';
  const attrs=name==='chevron'?'viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"':name==='copy'?'viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5"':'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  return '<svg '+attrs+' aria-hidden="true" focusable="false">'+UI_ICONS[name]+'</svg>';
}
const NAV=[['#/','Play','play'],['#/leaderboard','Rankings','rankings'],['#/duels','Duels','duels'],['#/achievements','Awards','awards'],['#/playbooks','Playbooks','playbooks']];
// Shared states retain existing visual classes and escape all messages.
function uiState(kind,message,{center=false}={}){
  if(kind==='error')return '<div class="note err" role="alert" data-ui-state="error">'+esc(message)+'</div>';
  if(kind==='loading')return '<p class="muted" role="status" data-ui-state="loading"'+(center?' style="margin-top:40px;text-align:center"':'')+'>'+esc(message)+'</p>';
  return '<p class="muted" data-ui-state="empty">'+esc(message)+'</p>';
}
// A single native button contract for selected views. Leaderboards retain
// their existing tab roles; Awards retain pressed-button group semantics.
function uiViewButton(key,label,selected,{board=false,icon='',accessibleName=''}={}){
  const state=board?'role="tab" data-tab="':'data-atab="';
  const aria=board?'aria-selected':'aria-pressed';
  return '<button type="button" '+state+esc(key)+'" '+aria+'="'+Boolean(selected)+'"'+(accessibleName?' aria-label="'+esc(accessibleName)+'"':'')+'>'+
    (board?'<span class="board-tab-icon" aria-hidden="true">'+esc(icon)+'</span><span class="board-tab-label">'+esc(label)+'</span>':esc(label))+'</button>';
}
function uiRetry(message,id='view-retry'){
  return uiState('error',message)+'<p><button class="btn ghost" type="button" id="'+esc(id)+'">Try again</button></p>';
}

const quickSound=()=>globalThis.RootTrainerAudio?.quickMarkup()||'';
const quickSoundBar=()=>'<div class="bare-soundbar">'+quickSound()+'</div>';
function frame(inner) {
  const here = location.hash === '' || location.hash === '#' ? '#/' : location.hash;
  const active = h => h === '#/' ? here === '#/' : here.startsWith(h);
  return '<header class="appbar"><a class="brand home" href="#/" aria-label="RootTrainer home">' + LOGO + '<span>Root<b>Trainer</b></span></a><div class="header-actions">'+quickSound()+'<a class="acct" href="#/account" aria-label="Account" title="Open account"' + (active('#/account') ? ' aria-current="page"' : '') + '>' + esc((ACCOUNT?.name || '?').slice(0, 2).toUpperCase()) + '</a></div></header><main>' + inner + '</main>' +
    '<nav class="bottomnav" aria-label="Game navigation">' + NAV.filter(([h]) => (h !== '#/duels' || canLearn('duels')) && (h !== '#/playbooks' || canLearn('reference'))).map(([h, label, icon]) => '<a href="' + h + '"' + (active(h) ? ' aria-current="page"' : '') + '>' + uiIcon(icon) + (h === '#/leaderboard' && competition() === 'collaborative' ? 'Team' : label) + '</a>').join('') + '</nav>';
}
// Move focus to the new view once, after loading completes, without
// interrupting a user who has already moved focus during the request.
let focusRoute=null,lastRoute=null;
function focusNewView(){
  if(focusRoute!==location.hash)return;
  const main=app.querySelector('main');
  if(!main||main.querySelector('.sk,:scope > [data-ui-state=loading]')||[...main.querySelectorAll(':scope > p[role=status]')].some(el=>/^(Loading|Checking|Verifying)/.test(el.textContent.trim())))return;
  focusRoute=null;
  if(document.activeElement!==document.body&&document.activeElement!==document.documentElement)return;
  const target=main.querySelector('h1')||main;
  target.tabIndex=-1;target.focus({preventScroll:true});
}
function show(inner) { dismissIntrusion(); closeSheet(); app.innerHTML = frame(inner); focusNewView(); considerIntrusion(); }
/** Playing hides the app bar: just the round, like a lesson. */
function showBare(inner) { dismissIntrusion(); closeSheet(); app.innerHTML = '<main>' + (inner.startsWith('<div class="playbar">')?'':quickSoundBar()) + inner + '</main>'; focusNewView(); }
// Retry reads only when requested. Keep the URL and never treat a failure as no data.
function retryView(title, error, bare = false, retryId = 'view-retry') {
  const html = '<h1>' + esc(title) + '</h1>' + uiRetry(error.message,retryId) +
    (bare ? '<p><a class="btn ghost" href="#/">Back to RootTrainer</a></p>' : '');
  (bare ? showBare : show)(html);
  document.getElementById(retryId).onclick = () => route();
}
function roundRetry(message, retry, label = 'Try again') {
  sound('error');
  let note = app.querySelector('#round-retry');
  if (!note) { note = document.createElement('div'); note.id = 'round-retry'; note.className = 'note err'; app.querySelector('.qtext').before(note); }
  note.innerHTML = '<p role="alert">' + esc(message) + '</p><button class="btn ghost" type="button">' + esc(label) + '</button>';
  note.querySelector('button').onclick = retry;
}

let TOAST = null;
function toast(text) {
  if (TOAST) { clearTimeout(TOAST.t); TOAST.el.remove(); }
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = text;
  document.body.appendChild(el);
  TOAST = { el, t: setTimeout(() => { el.remove(); TOAST = null; }, 4000) };
}

/** A bottom sheet over the page. Escape or the scrim closes it. Returns the sheet element. */
let SHEET = null;
function openSheet(html, label) {
  dismissIntrusion(); closeSheet();
  const scrim = document.createElement('div'), sheet = document.createElement('div');
  scrim.className = 'scrim'; sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', label || 'Options');
  sheet.innerHTML = '<div class="grab" aria-hidden="true"></div>' + html;
  scrim.onclick = closeSheet;
  document.body.append(scrim, sheet);
  const before = document.activeElement;
  SHEET = { scrim, sheet, before };
  sheet.tabIndex=-1;
  const focusables=()=>[...sheet.querySelectorAll('button,input,textarea,select,a[href],summary,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&!el.closest('[hidden],[inert]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
  const first=focusables()[0];
  (first||sheet).focus();
  // Keep Tab inside the sheet while it's open (design review PR 4), and the page behind it out of reach.
  app.inert = true;
  sheet.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const f=focusables();
    if(!f.length){sheet.focus();e.preventDefault();return;}
    if(!f.includes(document.activeElement)){(e.shiftKey?f.at(-1):f[0]).focus();e.preventDefault();return;}
    if (e.shiftKey && document.activeElement === f[0]) { f[f.length - 1].focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { f[0].focus(); e.preventDefault(); }
  });
  return sheet;
}
function closeSheet() {
  if (!SHEET) return;
  const { scrim, sheet, before } = SHEET; SHEET = null;
  scrim.remove(); sheet.remove();
  app.inert = false;
  if (before && before.isConnected && !before.disabled) before.focus({preventScroll:true});
  else if(app.querySelector('main')){const main=app.querySelector('main');main.tabIndex=-1;main.focus({preventScroll:true});}
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && SHEET) { e.preventDefault(); closeSheet(); return; }
  if (location.hash !== '#/play' || SHEET || !R?.question || R.done || pendingRoundAction() || !app.querySelector('.playbar') || e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.defaultPrevented||e.repeat||e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])'))return;
  if(e.key==='Enter'&&e.target?.closest?.('button,a[href],summary,[role=button]'))return;
  if(/^[1-4a-d]$/i.test(e.key)&&!e.target?.closest?.('#qtext,.answers'))return;
  if (!R.result && /^[1-4]$/.test(e.key)) { pick(Number(e.key) - 1); e.preventDefault(); }
  else if (!R.result && /^[a-d]$/i.test(e.key)) { pick('abcd'.indexOf(e.key.toLowerCase())); e.preventDefault(); }
  else if (e.key === 'Enter' && !R.result && R.pick !== null) { check(); e.preventDefault(); }
  else if (e.key === 'Enter' && R.result && !/^(BUTTON|A)$/.test((e.target || {}).tagName)) { const go = document.getElementById('next'); if (go) { go.click(); e.preventDefault(); } }
});

/** A question's code snippet (a command, a task, a config line): monospace, scrolls sideways, never wrapped. */
const codeBlock = c => c ? '<pre class="code" tabindex="0" aria-label="Code"><code>' + esc(c) + '</code></pre>' : '';
const badge = (id, pct) => { const [e, c] = look(id); const face = id === 'boot-recovery' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 2v9M6 5a9 9 0 1 0 12 0"/></svg>' : e; return '<span class="ring" style="--c:' + c + ';--p:' + (pct || 0) + '"><span class="face" aria-hidden="true">' + face + '</span></span>'; };

/* ---------- Home ---------- */
let CATS = null, ME = null;
// Presentation-only tab preference. No search history or progress is stored here.
let TOPIC_VIEW = 'compact';
try { if (sessionStorage.getItem('rt-topic-view') === 'grid') TOPIC_VIEW = 'grid'; } catch {}
const TOPIC_GROUPS = [
  { id:'core', label:'Core skills & mixed practice', ids:['mixed','linux-cli','linux-admin','networking-dns'] },
  { id:'automation', label:'Automation', ids:['ansible-core','ansible-playbooks'] },
  { id:'service', label:'IT service management', ids:['itil','crucial-conversations'] },
  { id:'ubuntu', label:'Ubuntu troubleshooting', ids:[], description:'Ubuntu 24.04 LTS · diagnose before changing systems.' },
  { id:'labs', label:'Technical labs', ids:['incident-response','spot-the-bug'], description:'Synthetic incidents and code reviews. No live systems.' },
  { id:'other', label:'Other subjects', ids:[] }
];
const TOPIC_ALIASES = {
  mixed:'variety review random all subjects',
  'linux-cli':'terminal shell bash command line commands cli grep find pipes',
  'linux-admin':'system administration sysadmin permissions users groups packages services filesystem storage',
  'networking-dns':'network tcp ip dns domain name resolution routing connectivity ports',
  'ansible-core':'ansible automation inventory modules configuration management yaml',
  'ansible-playbooks':'ansible automation roles yaml tasks handlers templates playbook',
  itil:'ITIL ITSM service management incident problem change service desk continual improvement',
  'crucial-conversations':'communication conflict feedback difficult conversations',
  'ssh-troubleshooting':'ssh secure shell remote login keys authentication connection refused',
  'log-collection':'logs logging journalctl journald syslog troubleshooting',
  'boot-recovery':'boot startup recovery grub systemd emergency rescue',
  'network-troubleshooting':'network networking tcp ip dns connectivity ping routing firewall troubleshooting',
  'incident-response':'incident troubleshooting diagnosis triage outage postmortem',
  'spot-the-bug':'debugging code review bug error syntax script'
};
const normalizeTopic = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function topicGroup(c) {
  return TOPIC_GROUPS.find(g=>g.ids.includes(c.id)) || TOPIC_GROUPS.find(g=>g.id===(c.troubleshooting?'ubuntu':'other'));
}
const topicSearchText = c => normalizeTopic([c.name,c.id,TOPIC_ALIASES[c.id],topicGroup(c).label].filter(Boolean).join(' '));
function topicCanOpen(c) {
  return ((canLearn('quiz') || canLearn('practice')) && c.count >= 10) || (canLearn('lessons') && LESSON_CATEGORIES.has(c.id));
}
function topicBrowser(categories, renderTopic) {
  const eligible=categories.filter(topicCanOpen);
  // Do not label a team-disabled feature "coming soon". A lesson-enabled topic
  // remains available even if its quiz bank has not reached ten questions.
  const soon=canLearn('quiz') || canLearn('practice') ? categories.filter(c=>!topicCanOpen(c) && c.count<10) : [];
  const groups=TOPIC_GROUPS.map(g=>{
    const items=eligible.filter(c=>topicGroup(c).id===g.id);
    return items.length ? '<section class="topic-group" aria-labelledby="topic-group-'+g.id+'"><h3 id="topic-group-'+g.id+'">'+esc(g.label)+'</h3>'+
      (g.description?'<p class="topic-group-description">'+esc(g.description)+'</p>':'')+
      '<ul class="topics">'+items.map(renderTopic).join('')+'</ul></section>' : '';
  }).join('');
  return '<section class="topic-browser" data-topic-view="'+TOPIC_VIEW+'" aria-labelledby="topics-title"><div class="topic-browser-head"><h2 id="topics-title">Explore topics</h2>'+
    '<div class="topic-view-switch" role="group" aria-label="Topic layout"><button type="button" data-topic-layout="compact" aria-pressed="'+(TOPIC_VIEW==='compact')+'">Compact</button><button type="button" data-topic-layout="grid" aria-pressed="'+(TOPIC_VIEW==='grid')+'">Grid</button></div></div>'+
    '<div class="topic-search"><label class="sr" for="topic-search">Search topics</label><input id="topic-search" type="search" autocomplete="off" placeholder="Search topics, e.g. SSH, logs" aria-controls="topic-results"><button type="button" id="topic-clear" aria-label="Clear topic search" hidden>Clear</button></div>'+
    '<p class="topic-result-count muted" id="topic-count" role="status"></p><div id="topic-results">'+groups+
    (soon.length?'<section class="topic-group topic-upcoming" aria-labelledby="topic-soon-title"><h3 id="topic-soon-title">Coming soon</h3><ul>'+soon.map(c=>'<li data-topic-search="'+esc(topicSearchText(c))+'"><span>'+esc(c.name)+'</span><small>In development</small></li>').join('')+'</ul></section>':'')+
    '<p class="note topic-empty" hidden>No topics match your search. Try a different term or clear the search.</p></div></section>';
}
function wireTopicBrowser() {
  const root=app.querySelector('.topic-browser');
  if(!root)return;
  const input=root.querySelector('#topic-search'), clear=root.querySelector('#topic-clear'), groups=[...root.querySelectorAll('.topic-group')];
  const filter=()=>{
    const query=normalizeTopic(input.value), words=query.split(' ').filter(Boolean);
    let available=0, upcoming=0;
    for(const group of groups){
      let matches=0;
      for(const item of group.querySelectorAll('[data-topic-search]')){
        const visible=words.every(word=>item.dataset.topicSearch.includes(word));
        item.hidden=!visible;
        if(visible){matches++; if(group.classList.contains('topic-upcoming'))upcoming++;else available++;}
      }
      group.hidden=matches===0;
    }
    root.querySelector('#topic-count').textContent=available+' available topic'+(available===1?'':'s')+(upcoming?' · '+upcoming+' coming soon':'');
    root.querySelector('.topic-empty').hidden=available+upcoming!==0;
    clear.hidden=!input.value;
  };
  input.addEventListener('input',filter);
  clear.onclick=()=>{input.value='';filter();input.focus();};
  root.querySelectorAll('[data-topic-layout]').forEach(btn=>btn.onclick=()=>{
    TOPIC_VIEW=btn.dataset.topicLayout;
    root.dataset.topicView=TOPIC_VIEW;
    root.querySelectorAll('[data-topic-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
    try{sessionStorage.setItem('rt-topic-view',TOPIC_VIEW);}catch{}
  });
  root.querySelectorAll('[data-topic]').forEach(b=>b.onclick=()=>openTopic(b.dataset.topic));
  filter();
}
async function home() {
  stopClock();
  // A slow /categories or /me must not draw Home over a page the player has since opened.
  const account = ACCOUNT, active = beginView();
  show('<h1>RootTrainer</h1><div class="sk" style="margin-top:16px"></div><ul class="topics" style="margin-top:20px">' + Array.from({ length: 4 }, () => '<li class="sk" aria-hidden="true"></li>').join('') + '</ul>');
  let cats, me;
  try { [cats, me] = await Promise.all([api('/categories'), api('/me')]); }
  catch (e) { if (active()) retryView('RootTrainer', e); return; }
  if (!active()) return;
  if (cats.features) account.features = cats.features;

  CATS = Object.fromEntries(cats.categories.map(c => [c.id, c])); ME = me;
  const hasTopics = canLearn('quiz') || canLearn('practice') || canLearn('lessons');
  const ready = c => c.count >= 10;
  const pct = me.answered ? Math.round(100 * me.right / me.answered) + '%' : '—';
  const streak = me.daily ? me.daily.streak : 0;
  const inRound = !!me.open;
  const resumeDaily = inRound && canLearn('daily') && me.daily?.ready && me.daily.played && !me.daily.done;
  const hasMisses = canLearn('practice') && Number(me.missed) > 0;
  // Choose one suggestion using only this account's already-loaded data.
  // Never auto-start a round, use a team comparison, or hide the other entry points.
  const candidates = cats.categories.filter(c => c.id !== 'mixed' && topicCanOpen(c));
  const incomplete = candidates.find(c => {
    const p = me.coverage?.[c.id];
    return p?.seen > 0 && p.seen < p.of;
  });
  const suggested = !inRound && !hasMisses ? (incomplete || candidates.find(c => !me.coverage?.[c.id]?.seen)) : null;
  const next = (kind, inner) => '<section class="home-next" aria-label="Continue learning" data-next-step="' + kind + '"><h2>Continue learning</h2>' + inner + '</section>';
  const missedText = Number(me.missed).toLocaleString() + ' missed or guessed question' + (me.missed === 1 ? '' : 's');
  const recommendation = resumeDaily ? '' :
    inRound ? next('resume', '<a class="home-next-action" href="#/play"><span><b>Resume your round</b><small>Pick up where you left off.</small></span><span aria-hidden="true">›</span></a>') :
    suggested ? next('topic', '<button class="home-next-action" data-next-topic="' + esc(suggested.id) + '"><span><b>' + (incomplete ? 'Continue ' : 'Explore ') + esc(suggested.name) + '</b><small>' + (incomplete ? 'Build on what you have already learned.' : 'A topic you have not explored yet.') + '</small></span><span aria-hidden="true">›</span></button>') : '';
  // Voluntary review tools belong below the main topic library, not above
  // the daily utilities. Do not duplicate the missed-practice action.
  const reviewActions=(hasMisses?'<button type="button" class="home-next-action" id="misses"><span class="home-emoji" aria-hidden="true">🎯</span><span class="home-review-copy"><b>Practice your misses</b><small>'+esc(missedText)+' · retry incorrect or uncertain answers</small></span><span aria-hidden="true">›</span></button>':'')+
    (canLearn('practice')&&me.retention?'<a class="ref-entry home-retention" href="#/retention"><span class="home-emoji" aria-hidden="true">🧠</span><span><b>Knowledge review</b><small>'+esc(me.retention.resume?'Resume your review · revisit past questions':me.retention.due>0?me.retention.due+' questions ready · check what you remember':'Revisit past questions over time · no scores')+'</small></span><span aria-hidden="true">›</span></a>':'');
  const reviewSection=reviewActions?'<section class="home-review-tools" aria-labelledby="home-review-title"'+(hasMisses&&!inRound?' data-next-step="missed"':'')+'><h2 id="home-review-title">Optional practice</h2>'+reviewActions+'</section>':'';
  const topic = c => {
    const best = me.best && me.best[c.id];
    const progress = ready(c) ? prestigeSummary(c.id) : '';
    const privateMode = competition() === 'collaborative', coverage = me.coverage?.[c.id];
    return '<li data-topic-search="'+esc(topicSearchText(c))+'"><button class="topic' + prestigeClass(c.id) + '" data-topic="' + esc(c.id) + '">' +
      '<span class="topic-icon" aria-hidden="true">' +
      (prestigeCycle(c.id)?.rank ? prestigeEmblem(c.id,prestigeCycle(c.id).rank) : badge(c.id, privateMode ? (coverage?.of ? Math.round(100 * coverage.seen / coverage.of) : 0) : best ? Math.round(100 * best.score / MAX) : 0)) +
      '</span><span class="txt"><b class="topic-title">' + esc(c.name) + '</b><small class="topic-status">' + (!ready(c) ? 'Lessons available' : privateMode ? (coverage?.seen ? 'Learning in progress' : 'Ready to explore') : best ? 'Best ' + best.score.toLocaleString() : c.id === 'mixed' ? 'A bit of everything' : 'Not played yet') + '</small>' +
      (progress || '<small class="seen" aria-hidden="true"></small>') + '</span></button></li>';
  };
  const privateMode = competition() === 'collaborative';
  const stat = (value,label,emoji,title=label) => '<div title="' + esc(title) + '"><b><span class="home-stat-emoji" aria-hidden="true">'+emoji+'</span> ' + esc(value) + '</b><span>' + esc(label) + '</span></div>';
  show('<h1 class="sr">RootTrainer</h1><div class="home-overview">' +
    '<div class="home-intro"><h2>Your learning</h2>' + (privateMode ? '<span class="muted">Private · voluntary</span>' : '') + '</div>' +
    '<a class="strip home-summary" href="#/progress" aria-label="Your personal progress — open dashboard" title="Open your personal progress dashboard">' +
      (privateMode ? stat(me.rounds || 0, 'Rounds', '📚') : stat(streak || 0, 'Day streak', '🔥')) +
      stat((me.points || 0).toLocaleString(), 'Points', '⚡') + stat(pct, 'Correct', '🎯', 'Answers right') + '</a>' +
    (canLearn('reference') ? '<a class="ref-entry home-reference" href="#/reference"><span class="home-emoji" aria-hidden="true">🖥️</span><span><b>Quick Reference</b><small>Find and copy commands</small></span><span aria-hidden="true">›</span></a>' : '') +
    (canLearn('daily') ? (resumeDaily ? '<div data-next-step="daily">'+dailyCard(me)+'</div>' : dailyCard(me)) : '') +
    '<div class="home-leaderboard"><a class="btn ghost" href="#/leaderboard"><span aria-hidden="true">' + (competition() === 'collaborative' ? '👥' : '🏆') + '</span> ' + boardLabel() + '</a></div>' +
    recommendation + '</div>' +
    '<div class="row-btns home-achievements"><a class="btn ghost" href="#/achievements"><span aria-hidden="true">🏅</span> Achievements</a></div>' +
    (hasTopics ? topicBrowser(cats.categories,topic) : '<p class="muted">Topic quizzes and lessons are not enabled for your team.</p>') + prestigeReadyHtml() +
    prestigeCollectionLink(me.prestige) + reviewSection + (canLearn('duels') ? duelCard(me) : '') + '<p class="fan">' + (privateMode ? 'Topic rings show your question coverage, not a ranking. Your scores and achievements are yours.' : 'The ring round each topic fills with your best round (1,500 is perfect).') + ' Technical practice with documented answers. All incidents and code examples are synthetic.</p>');
  wirePrestige(app);
  const vault=document.getElementById('prestige-vault');if(vault)vault.onclick=prestigeVault;
  wireTopicBrowser();
  const suggestedButton = app.querySelector('[data-next-topic]');
  if (suggestedButton) suggestedButton.onclick = () => openTopic(suggestedButton.dataset.nextTopic);
  const m = document.getElementById('misses'); if (m) m.onclick = () => start('practice', m, 'missed');
  app.querySelectorAll('[data-cat="daily"]').forEach(b => b.onclick = () => start('daily', b));
}

/** Today's challenge: play it, carry on, or how you did. */
function dailyCard(me) {
  const d = me.daily;
  if (!d || !d.ready) return '<section class="daily home-daily" aria-label="Daily challenge"><div class="top"><span class="badge" aria-hidden="true">☀️</span><span><b class="t">Daily challenge</b><span class="when">Not available yet</span></span></div></section>';
  const day = new Date(d.today + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  let body;
  if (!d.played) body = '<p class="muted">Ten mixed questions' + (competition() === 'collaborative' ? ' · optional' : '') + '</p><button class="btn gold wide" data-cat="daily">Start today’s challenge</button>';
  else if (!d.done) body = '<p class="muted">In progress · resume at your own pace</p><a class="btn gold wide" href="#/play">Resume daily challenge</a>';
  else body = '<div class="done"><div><b>' + d.score.toLocaleString() + '</b><span>points</span></div><div><b>' + d.right + '/10</b><span>right</span></div>' + (competition() === 'competitive' && d.rank != null ? '<div><b>#' + d.rank + '</b><span>of ' + d.of + '</span></div>' : '') + '</div>' +
    '<p class="muted home-daily-status">Completed · new challenge at midnight Eastern</p>';
  return '<section class="daily home-daily" aria-label="Daily challenge"><div class="top"><span class="badge" aria-hidden="true">☀️</span><span><b class="t">Daily challenge</b><span class="when">' + esc(day) + '</span></span></div>' + (d.freezeDay?'<p class="muted small">❄ Hourglass protected your streak. The missed day was not counted as played.</p>':'') + body + '</section>';
}

/** Topic coverage (TR-14): of this topic's questions, how many you've seen, got right, and got right first time. */
const cov = id => (ME && ME.coverage && ME.coverage[id]) || null;
const prestigeCycle = id => ME?.prestige?.categories?.[id] || null;
// Discovery is account-wide and based on earned server state, not eligibility or local storage.
const hasPrestiged = data => !!(data && (data.total > 0 || Object.values(data.categories || {}).some(p => p?.rank > 0)));
const PRESTIGE_NAMES = ['','Intern','Junior','Associate','Engineer','Senior','Staff','Principal','Distinguished','Fellow','Legend'];
const prestigeName = rank => rank > 10 ? 'Hall of Fame' : PRESTIGE_NAMES[rank] || 'Unranked';
// Prestige crests (original heraldry, inspired by the idea of evolving rank insignia, not any game's artwork).
// The subject engraving in the middle never changes. Around it, each rank adds one piece of metalwork, and the
// metal climbs in order (bronze, silver, gold, enamelled gold, platinum-gold), so a higher rank never looks cheaper.
// Ranks above 11 share the Hall of Fame crest and keep their own number on the badge.
const PRESTIGE_MOTIFS = {
  "itil": {"color":"#69c9c7","label":"ITIL","art":"<circle cx=\"50\" cy=\"48\" r=\"10\"/><path d=\"M27 47A23 23 0 0 1 62 28L68 34M68 25V35H58M73 49A23 23 0 0 1 38 68L32 62M32 71V61H42\"/>"},
  "ssh-troubleshooting": {"color":"#75b6ed","label":"SSH Troubleshooting","art":"<circle cx=\"39\" cy=\"39\" r=\"11\"/><path d=\"M47 47 70 70M60 60l8-8M66 66l7-7\"/>"},
  "log-collection": {"color":"#8fd46f","label":"Log Collection & Analysis","art":"<rect x=\"30\" y=\"25\" width=\"40\" height=\"49\" rx=\"4\"/><path d=\"M38 36H62M38 46H62M38 56H62M38 66H55\"/>"},
  "boot-recovery": {"color":"#e1b86d","label":"Boot & Recovery","art":"<path d=\"M50 25V46M37 31A21 21 0 1 0 63 31\"/>"},
  "network-troubleshooting": {"color":"#bca1e8","label":"Network Troubleshooting","art":"<rect x=\"39\" y=\"25\" width=\"22\" height=\"16\" rx=\"2\"/><rect x=\"24\" y=\"58\" width=\"22\" height=\"16\" rx=\"2\"/><rect x=\"54\" y=\"58\" width=\"22\" height=\"16\" rx=\"2\"/><path d=\"M50 41V50M35 58V50H65V58\"/>"},
  "linux-cli": { "color": "#a8cce1", "label": "Linux Command Line",
    "art": "<rect x=\"25\" y=\"30\" width=\"50\" height=\"38\" rx=\"4\"/><path d=\"M33 42 41 49 33 56M45 57H57\"/>" },
  "linux-admin": { "color": "#e4cb87", "label": "Linux Administration",
    "art": "<rect x=\"29\" y=\"27\" width=\"42\" height=\"14\" rx=\"2\"/><rect x=\"29\" y=\"45\" width=\"42\" height=\"14\" rx=\"2\"/><circle cx=\"36\" cy=\"34\" r=\"2.2\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"36\" cy=\"52\" r=\"2.2\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M50 59V68M38 68H62\"/>" },
  "ansible-core": { "color": "#e3a9a9", "label": "Ansible Fundamentals",
    "art": "<circle cx=\"50\" cy=\"31\" r=\"6\"/><circle cx=\"30\" cy=\"64\" r=\"5\"/><circle cx=\"50\" cy=\"64\" r=\"5\"/><circle cx=\"70\" cy=\"64\" r=\"5\"/><path d=\"M50 37V59M46 36 33 60M54 36 67 60\"/>" },
  "ansible-playbooks": { "color": "#a9d3a0", "label": "Ansible Playbooks & Roles",
    "art": "<rect x=\"31\" y=\"25\" width=\"38\" height=\"47\" rx=\"3\"/><path d=\"M37 37 40 40 45 34M49 37H62M37 49 40 52 45 46M49 49H62M37 61 40 64 45 58M49 61H62\"/>" },
  "networking-dns": { "color": "#9ccbf2", "label": "Networking & DNS",
    "art": "<circle cx=\"50\" cy=\"48\" r=\"21\"/><path d=\"M29 48H71M33 37H67M33 59H67M50 27C40 36 40 60 50 69M50 27C60 36 60 60 50 69\"/>" },
  "incident-response": { "color": "#e9c27f", "label": "Incident Response",
    "art": "<rect x=\"24\" y=\"29\" width=\"52\" height=\"37\" rx=\"4\"/><path d=\"M29 51H38L42 41L48 60L53 45L57 51H71M42 72H58\"/>" },
  "spot-the-bug": { "color": "#cbb6ee", "label": "Spot the Bug",
    "art": "<circle cx=\"45\" cy=\"44\" r=\"16\"/><path d=\"M57 56 71 70M40 37 34 44 40 51M50 37 56 44 50 51\"/>" }
};
const PRESTIGE_NEUTRAL = {"color":"#d8c6a2","art":"<circle cx=\"50\" cy=\"48\" r=\"13\"/><path d=\"M50 39V57M41 48H59\"/>"};
// [light, mid, dark] per rank. mid is also the badge colour (--pm).
const PRESTIGE_METALS = [
  ['#c98f5a','#9a6639','#5c3a1f'], ['#d79b62','#a8713f','#633f20'],           // 1-2 bronze
  ['#eef1f3','#b4bcc3','#5f676e'], ['#f6f8fa','#c3cad0','#68717a'],           // 3-4 silver
  ['#f4d98f','#cfa24a','#7d5a1c'], ['#f6dc93','#d4a84d','#82601e'], ['#f8e09a','#d8ad52','#876421'], // 5-7 gold
  ['#fae4a2','#dcb257','#8b6823'], ['#fbe8ab','#e0b85e','#906d25'],           // 8-9 enamelled gold
  ['#fff0bf','#e8c266','#977228'], ['#fffaf0','#efd38c','#a07a2e']            // 10 bright gold, 11 platinum-gold
];
// What each rank adds, in order. Every rank's outline differs from the one before it.
const PRESTIGE_TIERS = [
  {},                                                   // 1 Intern: a plain medallion
  { chevron:1 },                                        // 2 Junior: a chevron beneath
  { shield:1 },                                         // 3 Associate: mounted on a shield
  { shield:1, finial:1, bevel:1 },                      // 4 Engineer: raised rim and a finial
  { shield:1, finial:1, bevel:1, wings:2 },             // 5 Senior: first wings
  { shield:1, finial:1, bevel:1, wings:3 },             // 6 Staff: full wings
  { shield:1, crown:1, bevel:1, wings:3 },              // 7 Principal: crowned
  { shield:1, crown:1, bevel:1, wings:4, enamel:1 },    // 8 Distinguished: enamelled field, greater wings
  { shield:1, crown:1, bevel:1, wings:4, enamel:1, laurel:1 },            // 9 Fellow: laurels
  { shield:1, crown:1, bevel:1, wings:4, enamel:1, laurel:1, halo:1 },    // 10 Legend: a pointed halo
  { shield:1, crown:1, bevel:1, wings:5, enamel:1, laurel:1, halo:2, gem:1 } // 11 Hall of Fame: double halo, jewelled crown
];
let PRESTIGE_SEQ = 0;   // gradient ids must be unique on a page full of crests
const pmPt = (x,y) => x.toFixed(1)+' '+y.toFixed(1);
/** A leaf or feather from root (rx,ry) to tip (tx,ty), w wide at its middle. */
function pmLeaf(rx,ry,tx,ty,w){
  const mx=(rx+tx)/2,my=(ry+ty)/2,dx=tx-rx,dy=ty-ry,l=Math.hypot(dx,dy)||1,nx=-dy/l*w,ny=dx/l*w;
  return 'M'+pmPt(rx,ry)+'Q'+pmPt(mx+nx,my+ny)+' '+pmPt(tx,ty)+'Q'+pmPt(mx-nx,my-ny)+' '+pmPt(rx,ry)+'Z';
}
const pmMirror = d => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g,(m,x,y)=>(100-x).toFixed(1)+' '+y);
function prestigeArtwork(id,rank) {
  if(!Number.isSafeInteger(rank)||rank<1)return '';
  const i=Math.min(10,rank-1),[hi,mid,lo]=PRESTIGE_METALS[i],t=PRESTIGE_TIERS[i],n=++PRESTIGE_SEQ;
  const topic=Object.prototype.hasOwnProperty.call(PRESTIGE_MOTIFS,id)?PRESTIGE_MOTIFS[id]:PRESTIGE_NEUTRAL;
  const g='pmg'+n,e='pme'+n,metal='fill="url(#'+g+')" stroke="#120d08" stroke-width="1.3" stroke-linejoin="round"';
  const CX=50,CY=46,R=21;
  let out='<defs><linearGradient id="'+g+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+hi+'"/><stop offset=".55" stop-color="'+mid+'"/><stop offset="1" stop-color="'+lo+'"/></linearGradient>'+
    (t.enamel?'<linearGradient id="'+e+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a2323"/><stop offset="1" stop-color="#3b0d0f"/></linearGradient>':'')+'</defs>';
  if(t.halo){   // a halo behind everything, with points at the diagonals; the Hall of Fame's is doubled
    let d='';[45,135,225,315].forEach(deg=>{const a=deg*Math.PI/180,w=.13;
      d+='M'+pmPt(CX+Math.cos(a-w)*38,CY+Math.sin(a-w)*38)+'L'+pmPt(CX+Math.cos(a)*49,CY+Math.sin(a)*49)+'L'+pmPt(CX+Math.cos(a+w)*38,CY+Math.sin(a+w)*38)+'Z';});
    out+='<path d="'+d+'" '+metal+' stroke-width="1"/><circle cx="'+CX+'" cy="'+CY+'" r="40" fill="none" stroke="#120d08" stroke-width="5"/><circle cx="'+CX+'" cy="'+CY+'" r="40" fill="none" stroke="url(#'+g+')" stroke-width="3"/>'+
      (t.halo>1?'<circle cx="'+CX+'" cy="'+CY+'" r="45" fill="none" stroke="#120d08" stroke-width="3.4"/><circle cx="'+CX+'" cy="'+CY+'" r="45" fill="none" stroke="url(#'+g+')" stroke-width="1.8"/>':'');
  }
  if(t.wings){  // broad, layered feathers sweeping out from behind the shield, longest at the top
    const tips=[[3,17],[1,30],[3,43],[8,55],[15,65]].slice(0,t.wings),reach=t.wings<3?.74:1;
    let d='';tips.forEach(([tx,ty],k)=>{const rx=31,ry=30+k*7;d+=pmLeaf(rx,ry,rx+(tx-rx)*reach,ry+(ty-ry)*reach,7-k*.5);});
    out+='<path d="'+d+'" '+metal+'/><path d="'+pmMirror(d)+'" '+metal+'/>';
  }
  if(t.laurel){ // laurel sprays rising round the shield's lower sides
    let d='';for(let k=0;k<6;k++){const a=Math.PI*(.5+k*.075),x=CX+Math.cos(a)*30,y=CY+12+Math.sin(a)*30;d+=pmLeaf(x,y,x-Math.sin(a)*-10+(k?-3:0),y-Math.cos(a)*-10-6,3.6);}
    out+='<path d="'+d+'" '+metal+'/><path d="'+pmMirror(d)+'" '+metal+'/>';
  }
  if(t.shield){
    const sh='M50 17 78 23Q80 52 73 64Q65 77 50 85Q35 77 27 64Q20 52 22 23Z';
    out+='<path d="'+sh+'" '+metal+'/><path d="M50 21.5 74 26.5Q75.5 52 69.5 62Q62.5 73 50 80Q37.5 73 30.5 62Q24.5 52 26 26.5Z" fill="'+(t.enamel?'url(#'+e+')':'#2a2018')+'"/>';
    if(t.bevel)out+='<path d="M50 24.5 71.5 29Q72.5 51 67 60.5Q60.5 70.5 50 77Q39.5 70.5 33 60.5Q27.5 51 28.5 29Z" fill="none" stroke="url(#'+g+')" stroke-width="1.1" opacity=".75"/>';
  }
  if(t.finial)out+='<path d="M44 19 50 7 56 19Z" '+metal+'/>';
  if(t.crown)out+='<path d="M35 22 37 9 43.5 15 50 4 56.5 15 63 9 65 22Z" '+metal+'/>'+
    (t.gem?'<circle cx="50" cy="13.5" r="3.4" fill="#b3202e" stroke="#120d08" stroke-width="1"/><circle cx="49" cy="12.4" r="1.1" fill="#ffd9d9"/>':'');
  if(t.chevron)out+='<path d="M36 70 50 78 64 70 64 76 50 84 36 76Z" '+metal+'/>';
  // the medallion: a heavy rim (heavier before the shield arrives) around the fixed subject engraving
  out+='<circle cx="'+CX+'" cy="'+CY+'" r="'+(R+(t.shield?3:5))+'" '+metal+'/>'+
    '<circle cx="'+CX+'" cy="'+CY+'" r="'+R+'" fill="#1d1813" stroke="#120d08" stroke-width="1.2"/>'+
    '<path d="M'+(CX-R+5)+' '+(CY-11)+'A'+(R-2)+' '+(R-2)+' 0 0 1 '+(CX+R-5)+' '+(CY-11)+'" fill="none" stroke="#fff2d5" stroke-opacity=".18" stroke-width="1.6" stroke-linecap="round"/>'+
    '<g transform="translate('+CX+' '+CY+') scale(.74) translate(-50 -48)" color="'+topic.color+'" stroke="'+topic.color+'" fill="none" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round">'+topic.art+'</g>';
  return out;
}
function prestigeEmblem(id,rank) {
  const art=prestigeArtwork(id,rank);if(!art)return '';
  const i=Math.min(10,rank-1),color=PRESTIGE_METALS[i][1];
  return '<span class="prestige-medal p-medal-'+i+'" style="--pm:'+color+'" aria-hidden="true"><svg viewBox="0 0 100 100">'+art+'</svg><b>'+rank+'</b></span>';
}
function prestigeClass(id) {
  const rank=prestigeCycle(id)?.rank||0;
  return rank?' prestige-rank prestige-rank-'+Math.min(rank,11):'';
}
function prestigeMilestone(total){
  return total>=100?'Greybeard':total>=50?'Distinguished Engineer':total>=25?'Seasoned':total>=10?'Veteran':'';
}
function prestigeIdentity(data){
  if(!data?.total)return '';
  const e=data.equipped, milestone=prestigeMilestone(data.total);
  return '<span class="prestige-identity">'+(e?prestigeEmblem(e.category,e.rank):'')+'<span>'+(e?'Prestige '+e.rank+' · '+esc(CATS?.[e.category]?.name||e.category):'')+'<small>'+data.total+' total Prestiges'+(milestone?' · '+milestone:'')+'</small></span></span>';
}
function prestigeCollectionLink(data){
  if(!hasPrestiged(data))return '';
  return '<button class="prestige-link" id="prestige-vault"><span>Prestige collection</span><span aria-hidden="true">›</span></button>';
}
function prestigeRecord(data){
  const cats=Object.entries(data.categories||{}).filter(([,p])=>p.of>0);
  const complete=cats.length>0&&cats.every(([,p])=>p.rank>0);
  return '<section class="prestige-panel"><h4>Your Prestige record</h4>'+prestigeIdentity(data)+
    (complete?'<p><b>Full Stack</b> · Every current category prestiged</p>':'')+
    '<p>'+cats.filter(([,p])=>p.rank>0).length+' / '+cats.length+' categories prestiged</p></section>';
}
function prestigeVault(){
  const data=ME?.prestige;if(!hasPrestiged(data))return;
  const earned=Object.entries(data.categories||{}).filter(([,p])=>p.rank>0);
  const rows=earned.map(([id,p])=>'<h4>'+esc(CATS?.[id]?.name||id)+'</h4><div class="prestige-vault-grid">'+Array.from({length:Math.min(p.rank,11)},(_,i)=>{
    const rank=i===10?p.rank:i+1;
    return '<button class="prestige-equip" data-equip-cat="'+esc(id)+'" data-equip-rank="'+rank+'" aria-pressed="'+(data.equipped?.category===id&&data.equipped?.rank===rank)+'">'+prestigeEmblem(id,rank)+'<span>'+prestigeName(rank)+'</span><small>P'+rank+'</small></button>';
  }).join('')+'</div>'+(p.rank>11?'<p>Hall of Fame ranks 11–'+p.rank+' share the same crest.</p><label>Equip Hall of Fame rank <input type="number" min="11" max="'+p.rank+'" value="'+p.rank+'" data-grand-rank="'+esc(id)+'"></label><button class="btn ghost" data-grand-equip="'+esc(id)+'">Equip rank</button>':'')).join('');
  const sheet=openSheet('<h3>Prestige collection</h3><p class="muted small">These emblems recognize completed question cycles, not professional seniority or mastery.</p>'+prestigeRecord(data)+rows+'<button class="btn ghost wide" id="vault-close">Close</button>','Prestige collection');
  sheet.querySelector('#vault-close').onclick=closeSheet;
  async function equip(id,rank,button){
    if(PRESTIGE_BUSY)return;
    PRESTIGE_BUSY=true;button.disabled=true;const active=viewGuard();
    try{const out=await api('/prestige/equip','POST',{category:id,rank});if(!active()||!sheet.isConnected)return;if(!out.ok||!out.prestige)throw Error(out.error||'Emblem not equipped.');if(ME)ME.prestige=out.prestige;sound('save');prestigeVault();toast('Emblem equipped.');}
    catch(e){if(active()&&sheet.isConnected){toast(e.message);button.disabled=false;}}finally{PRESTIGE_BUSY=false;}
  }
  sheet.querySelectorAll('[data-equip-cat]').forEach(b=>b.onclick=()=>equip(b.dataset.equipCat,Number(b.dataset.equipRank),b));
  sheet.querySelectorAll('[data-grand-equip]').forEach(b=>b.onclick=()=>{const i=[...sheet.querySelectorAll('[data-grand-rank]')].find(x=>x.dataset.grandRank===b.dataset.grandEquip);if(i?.checkValidity())equip(b.dataset.grandEquip,Number(i.value),b);});
}
function prestigeSummary(id) {
  const p=prestigeCycle(id), c=cov(id);
  // Keep this to two lines in a 320px tile with wide fonts (3-digit banks wrapped "this cycle" onto a third line).
  if(p?.rank>0) return '<small class="seen">'+p.seen+'/'+p.of+'<span class="sr"> this cycle</span> · P'+p.rank+(p.ready?' · Ready':'')+'</small>';
  const total = c?.of ?? CATS?.[id]?.count;
  return Number.isFinite(total) ? '<small class="seen">'+(c?.seen ?? 0)+'/'+total+' seen</small>' : '';
}
function prestigePanel(id) {
  const p=prestigeCycle(id); if(!p?.rank)return '';
  const pct=p.of?Math.min(100,Math.floor(p.seen*100/p.of)):0;
  return '<section class="prestige-panel"><h4>'+(p.rank?prestigeEmblem(id,p.rank)+' Prestige '+p.rank+' · '+prestigeName(p.rank):'Prestige progression')+'</h4><p>'+p.seen+' / '+p.of+' questions this cycle</p><div class="prestige-progress" role="progressbar" aria-label="Current cycle" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i style="width:'+pct+'%"></i></div><p>'+p.right+' distinct correct this cycle. Wrong answers count toward completion.</p>'+(p.ready?'<button class="btn gold wide" data-prestige-claim="'+esc(id)+'">Enter Prestige '+(p.rank+1)+'</button>':'')+'</section>';
}
let PRESTIGE_BUSY=false;
function prestigeConfirm(id) {
  const p=prestigeCycle(id);if(!p?.ready)return;
  const next=p.rank+1,name=esc(CATS?.[id]?.name||id), first=!hasPrestiged(ME?.prestige);
  const sheet=openSheet('<div class="prestige-reveal">'+prestigeEmblem(id,next)+'<h3>'+(first?'You completed a category!':'Enter Prestige '+next+'?')+'</h3><p>'+name+' · '+prestigeName(next)+'</p>'+(first?'<p>You discovered Prestige. Earn an emblem and begin a fresh question cycle.</p>':'')+'<p>Reset only this category’s question cycle. Keep lifetime scores, achievements, recall evidence and missed questions. Prestige is optional and does not represent professional seniority.</p></div><button class="btn gold wide" id="prestige-confirm">Enter Prestige '+next+'</button><button class="btn ghost wide" id="prestige-later">Not now</button>','Confirm Prestige');
  sheet.querySelector('#prestige-later').onclick=closeSheet;
  const confirm=sheet.querySelector('#prestige-confirm');
  confirm.onclick=async()=>{
    if(PRESTIGE_BUSY)return;PRESTIGE_BUSY=true;confirm.disabled=true;const active=viewGuard();
    try{
      const out=await api('/prestige/claim','POST',{category:id,expectedRank:p.rank});
      if(!active()||!sheet.isConnected)return;
      if(!out.ok||!out.prestige)throw Error(out.error||'Prestige not confirmed.');
      if(ME)ME.prestige=out.prestige;
      if(!sheet.isConnected)return;
      if(location.hash==='#/play'&&R?.done){
        closeSheet();
        const offer=app.querySelector('.prestige-discovery');
        if(offer){offer.outerHTML=prestigeReadyHtml();wirePrestige(app);}
      }else if(location.hash==='#/play'){location.hash='#/';toast('Prestige '+next+' earned!');return;}
      else{const topic=location.hash.match(/^#\/topic\/([a-z0-9-]+)$/);const refresh=topic?topicRoute(topic[1]):home(), refreshed=viewGuard();await refresh;if(!refreshed())return;}
      if(out.repeat){closeSheet();toast('Prestige '+next+' earned!');return;}
      sound('prestige','prestige:'+ACCOUNT.id+':'+id+':'+next);if(!calm())confetti();
      const reveal=openSheet('<div class="prestige-reveal">'+prestigeEmblem(id,next)+'<h3>Prestige '+next+' earned</h3><p>'+prestigeName(next)+' · '+name+'</p><p>Your next cycle has begun.</p>'+(first?'<p>Your Prestige collection is now available on the RootTrainer home screen.</p>':'')+'<button class="btn gold wide" id="prestige-done">Continue</button></div>','Prestige earned');
      reveal.querySelector('#prestige-done').onclick=closeSheet;
    }catch(e){if(active()&&sheet.isConnected){toast(e.message);confirm.disabled=false;}}finally{PRESTIGE_BUSY=false;}
  };
}
function wirePrestige(root){root.querySelectorAll('[data-prestige-claim]').forEach(b=>b.onclick=()=>prestigeConfirm(b.dataset.prestigeClaim));}
function prestigeReadyHtml(onlyId){
  const entries=Object.entries(ME?.prestige?.categories||{}).filter(([id,p])=>p.ready&&(!onlyId||id===onlyId));
  if(!entries.length)return '';
  const first=!hasPrestiged(ME?.prestige);
  return '<div class="prestige-discovery">'+entries.map(([id,p])=>'<button data-prestige-claim="'+esc(id)+'"><span>'+esc(CATS?.[id]?.name||id)+(first?' completed':' · Prestige '+(p.rank+1))+'</span><small>'+(first?'Claim reward':'Claim')+' ›</small></button>').join('')+'</div>';
}
function coverageHtml(id) {
  const c = cov(id);
  if (!c || !c.of) return '';
  const pct = n => Math.round(100 * n / c.of);
  return '<div class="cov"><div class="cov-bar" role="img" aria-label="' + c.seen + ' of ' + c.of + ' seen, ' + c.right + ' right, ' + c.first + ' right first time">' +
    '<i class="s" style="width:' + pct(c.seen) + '%"></i><i class="r" style="width:' + pct(c.right) + '%"></i><i class="f" style="width:' + pct(c.first) + '%"></i></div>' +
    '<p class="cov-key"><span><i class="s"></i>' + c.seen + ' of ' + c.of + ' seen</span><span><i class="r"></i>' + c.right + ' right</span><span><i class="f"></i>' + c.first + ' first try</span></p></div>';
}

const PRACTICE_LEVELS = [
  ['all', 'All levels', 'A varied mix of this topic.'],
  ['foundation', 'Foundations', 'Core commands and essential concepts.'],
  ['applied', 'Applied', 'Use knowledge to solve routine technical problems.'],
  ['advanced', 'Advanced', 'Reason through more challenging behavior and diagnostics.']
];
const tierName = tier => PRACTICE_LEVELS.find(l => l[0] === tier)?.[1] || 'All levels';
let practiceTier = 'all'; // Session preference only; no server setting or cross-account storage.
function practiceDifficultyHtml(c) {
  const levels = PRACTICE_LEVELS.filter(([id]) => id === 'all' || c.tiers?.[id] > 0);
  const chosen = levels.some(([id]) => id === practiceTier) ? practiceTier : 'all';
  return '<div class="practice-level"><label for="practice-tier">Practice difficulty</label><select id="practice-tier">' +
    levels.map(([id, label]) => '<option value="' + id + '"' + (id === chosen ? ' selected' : '') + '>' + esc(label) + (c.tiers?.[id] != null ? ' · ' + c.tiers[id] + ' in bank' : '') + '</option>').join('') +
    '</select><p class="muted" id="practice-tier-hint" aria-live="polite"></p></div>';
}
function practiceHint(c, tier) {
  const level = PRACTICE_LEVELS.find(l => l[0] === tier) || PRACTICE_LEVELS[0];
  const n = c.tiers?.[tier];
  return level[2] + ' ' + (n != null && n < 10 ? 'Short round (up to ' + n + ' questions).' : 'Up to 10 questions.') + ' No clock or ranking.';
}


/* ---------- Quick reference (public authored examples; no quiz answers or execution) ---------- */
let referenceModule = null;
const REFERENCE_KIND = {inspect:'Inspect',probe:'Active check',change:'Changes state / may change state'};
async function referenceView(hash) {
  stopClock();
  const account = ACCOUNT, active = beginView();
  show('<h1>Quick Reference</h1>'+uiState('loading','Loading commands…'));
  try {
    if (!referenceModule) referenceModule = import('./reference.mjs').catch(e => { referenceModule = null; throw e; });
    const {REFERENCE_GROUPS, REFERENCE_ENTRIES, REFERENCE_TOPIC_LINKS, REFERENCE_LESSON_LINKS, findReferences, loadReferenceUsage, recordReferenceCopy, orderReferences} = await referenceModule;
    let favorites=null;
    try{const saved=await api('/reference/favorites');if(Array.isArray(saved.favorites))favorites=new Set(saved.favorites);else throw Error('Invalid favorites response');}
    catch(e){if(!active())return;if(e.body||!canLearn('reference'))throw e;}
    if (!active()) return;
    const [, , group, topic] = hash.split('/');
    const contextual = Object.hasOwn(REFERENCE_GROUPS,group) && topicReferences(topic).some(([id])=>id===group);
    const back = contextual ? topicHref(topic) : '#/';
    show('<a class="lesson-back" href="'+esc(back)+'">'+(contextual?'‹ Topic hub':'‹ All topics')+'</a><h1>Quick Reference</h1>'+
      '<p class="ref-copy-hint">Tap a command to copy it. Inspect for details.</p>'+
      '<a class="ref-entry" href="#/playbooks"><span aria-hidden="true">▤</span><span><b>Playbooks</b><small>Step-by-step troubleshooting and your own procedures</small></span><span aria-hidden="true">›</span></a>'+
      '<div class="ref-controls"><label for="ref-search">Search commands or tasks</label><input id="ref-search" type="search" placeholder="e.g. disk full, journalctl, SSH" autocomplete="off" spellcheck="false">'+
      '<label for="ref-category">Category</label><select id="ref-category"><option value="all">All categories</option>'+
      Object.entries(REFERENCE_GROUPS).map(([id,name])=>'<option value="'+esc(id)+'">'+esc(name)+'</option>').join('')+
      '</select><label class="ref-favorites-filter"><input type="checkbox" id="ref-favorites-only"'+(favorites?'':' disabled')+'> Favorites only</label></div>'+
      '<p id="ref-favorite-status" class="muted small" role="status">'+(favorites?'Favorites are private and saved to your account.':'Favorites unavailable. Commands remain usable.')+'</p>'+
      (favorites?'':'<button class="btn ghost" id="ref-favorite-retry">Retry favorites</button>')+
      '<p id="ref-count" class="muted" role="status" aria-live="polite"></p><div id="ref-results" class="ref-results"></div>'+
      '<footer class="ref-page-notes" aria-label="Reference version and safety"><p class="muted small">Ubuntu 24.04 LTS · Check installed Ansible versions</p><p class="ref-safety">Examples only. Replace sample paths, hosts and units; verify scope and authorization. RootTrainer never executes commands.</p></footer>'+
      '<p id="ref-copy-status" class="sr" role="status" aria-live="polite"></p>');
    const search = app.querySelector('#ref-search'), category = app.querySelector('#ref-category');
    if (contextual) category.value = group;
    const results = app.querySelector('#ref-results'), count = app.querySelector('#ref-count');
    const status = app.querySelector('#ref-copy-status'), favoriteStatus=app.querySelector('#ref-favorite-status'), favoriteFilter=app.querySelector('#ref-favorites-only');
    let favoriteBusy=false;
    const retry=app.querySelector('#ref-favorite-retry');if(retry)retry.onclick=()=>route();
    const byId=new Map(REFERENCE_ENTRIES.map(e=>[e.id,e]));
    const topicAllowed=id=>canLearn('quiz')||canLearn('practice')||(canLearn('lessons')&&LESSON_CATEGORIES.has(id));
    const linksFor=entry=>{
      const related=REFERENCE_TOPIC_LINKS[entry.category],lesson=REFERENCE_LESSON_LINKS[entry.id];
      return (related&&topicAllowed(related)?'<a href="'+esc(topicHref(related))+'">Related topic ›</a>':'')+(canLearn('lessons')&&lesson?'<a href="#/lesson/'+esc(lesson)+'">Related lesson ›</a>':'');
    };
    // Personal preference only: store bounded command IDs/counts, never command text or clipboard contents.
    let storage;
    try { storage = window.localStorage; } catch {} // storage may be blocked
    let usage = loadReferenceUsage(storage, account.id);
    const render = () => {
      const matches = findReferences(search.value, category.value).filter(e=>!favoriteFilter.checked||favorites?.has(e.id));
      const {popular, remaining} = orderReferences(matches, usage, category.value === 'all');
      count.textContent = matches.length+' of '+REFERENCE_ENTRIES.length+' commands';
      const row = entry => {
        const id = esc(entry.id);
        const caution = entry.kind === 'change';
        return '<li class="ref-row" data-ref-id="'+id+'"><div class="ref-heading"><h3>'+esc(entry.title)+'</h3>'+
          (favorites?'<button type="button" class="ref-favorite" data-favorite-ref="'+id+'" aria-label="Favorite '+esc(entry.title)+'" aria-pressed="'+favorites.has(entry.id)+'"'+(favoriteBusy?' disabled':'')+'><span aria-hidden="true">'+(favorites.has(entry.id)?'★':'☆')+'</span></button>':'')+
          '<button type="button" class="ref-inspect" data-inspect-ref="'+id+'" aria-expanded="false" aria-controls="ref-detail-'+id+'" aria-label="Inspect '+esc(entry.title)+'"><span>Inspect</span>'+uiIcon('chevron')+'</button></div>'+
          '<button type="button" class="ref-command ref-copy" data-copy-ref="'+id+'" aria-label="Copy '+esc(entry.title)+' command"><code>'+esc(entry.command)+'</code>'+
          '<span class="ref-copy-icon" aria-hidden="true">'+uiIcon('copy')+'</span></button>'+
          (caution ? '<p class="ref-caution"><b>Changes state or may have side effects.</b> Inspect before running.</p>' : '')+
          '<div class="ref-detail" id="ref-detail-'+id+'" hidden><p class="ref-kind '+esc(entry.kind)+'">'+esc(REFERENCE_KIND[entry.kind])+'</p><p>'+esc(entry.description)+'</p><p class="ref-note">'+esc(entry.note)+'</p>'+
          '<div class="ref-links"><a href="'+esc(entry.source)+'" target="_blank" rel="noopener noreferrer">Documentation ↗</a>'+linksFor(entry)+'</div></div></li>';
      };
      // Promote the five most copied matches; remaining entries keep their category headings.
      // Never duplicate a command, including when search is active.
      const top = popular.length ? '<section class="ref-group" aria-labelledby="ref-most-used"><h2 id="ref-most-used">Most used</h2><ul class="ref-list">'+popular.map(row).join('')+'</ul></section>' : '';
      results.innerHTML = matches.length ? top + Object.entries(REFERENCE_GROUPS).map(([id,name])=>{
        const group = remaining.filter(entry=>entry.category===id);
        return group.length ? '<section class="ref-group" aria-labelledby="ref-group-'+esc(id)+'"><h2 id="ref-group-'+esc(id)+'">'+esc(name)+'</h2><ul class="ref-list">'+group.map(row).join('')+'</ul></section>' : '';
      }).join('') : uiState('empty',favoriteFilter.checked?'No matching favorites. Save commands using the star, or turn off Favorites only.':'No matching commands. Try another term or category.');
    };
    search.addEventListener('input',render);
    category.addEventListener('change',render);
    favoriteFilter.addEventListener('change',render);
    const handleClick=async e=>{
      const star=e.target.closest('[data-favorite-ref]');
      if(star){
        if(favoriteBusy||!favorites||!active())return;
        const id=star.dataset.favoriteRef,desired=!favorites.has(id);
        favoriteBusy=true;results.querySelectorAll('[data-favorite-ref]').forEach(b=>b.disabled=true);
        try{
          const out=await api('/reference/favorites','POST',{id,favorite:desired});
          if(!active())return;
          if(!Array.isArray(out.favorites))throw Error('Invalid favorites response');
          favorites=new Set(out.favorites);
          favoriteStatus.textContent=desired?'Favorite saved.':'Favorite removed.';sound(desired?'favorite':'remove');
          if(favoriteFilter.checked&&!favorites.has(id)){favoriteBusy=false;render();favoriteFilter.focus();}
          else results.querySelectorAll('[data-favorite-ref]').forEach(b=>{const saved=favorites.has(b.dataset.favoriteRef);b.setAttribute('aria-pressed',String(saved));b.firstElementChild.textContent=saved?'★':'☆';});
        }catch(err){if(active()){sound('error');favoriteStatus.textContent='Could not confirm favorite. Reopen Quick Reference to refresh, or try again.';}}
        finally{favoriteBusy=false;if(active())results.querySelectorAll('[data-favorite-ref]').forEach(b=>b.disabled=false);}
        return;
      }
      const inspect = e.target.closest('[data-inspect-ref]');
      if (inspect) {
        const detail = document.getElementById(inspect.getAttribute('aria-controls'));
        if (!detail) return;
        const expanded = inspect.getAttribute('aria-expanded') === 'true';
        inspect.setAttribute('aria-expanded', String(!expanded));
        detail.hidden = expanded;sound(expanded?'back':'menu');
        return;
      }
      const button = e.target.closest('[data-copy-ref]');
      if (!button) return;
      const entry = byId.get(button.dataset.copyRef);
      if (!entry) return;
      try {
        if (!navigator.clipboard?.writeText) throw Error('Clipboard unavailable');
        await navigator.clipboard.writeText(entry.command);
        if (ACCOUNT !== account) return;
        usage = recordReferenceCopy(storage, account.id, entry.id, usage);
        // Reorder on the next visit or filter change, not underneath the user's finger.
        if (button.isConnected) {
          status.textContent = 'Copied '+entry.title+' command.';
          button.classList.add('copied');
          clearTimeout(button.copyTimer);
          button.copyTimer = setTimeout(()=>button.classList.remove('copied'), 1400);
          sound('copy');toast('Command copied');
        }
      } catch(e) {
        if (!button.isConnected) return;
        const code = button.querySelector('code');
        const selection = window.getSelection();
        if (selection && code) { const range = document.createRange(); range.selectNodeContents(code); selection.removeAllRanges(); selection.addRange(range); }
        status.textContent = 'Automatic copy unavailable. Select and copy the command manually.';
        sound('error');toast('Copy unavailable. Select the command to copy.');
      }
    };
    results.addEventListener('click',handleClick);
    render();
  } catch(e) {
    if (!active()) return;
    retryView('Quick Reference',new Error('Could not load the reference. Try again when connected.'),false,'ref-retry');
  }
}

/* ---------- Playbooks: built-in, personal and team-published ---------- */
async function playbooksView(hash) {
  stopClock();
  const active=beginView();
  show('<h1>Playbooks</h1>'+uiState('loading','Loading playbooks…'));
  try{
    if(!referenceModule)referenceModule=import('./reference.mjs').catch(e=>{referenceModule=null;throw e;});
    const {REFERENCE_PLAYBOOKS,REFERENCE_ENTRIES,findRecipes}=await referenceModule;
    if(!active())return;
    const byId=new Map(REFERENCE_ENTRIES.map(e=>[e.id,e]));
    const builtIn=id=>REFERENCE_PLAYBOOKS.find(p=>p.id===id);
    const back='<a class="lesson-back" href="#/playbooks">‹ All playbooks</a>';
    const copy=(command,label)=>'<button type="button" class="ref-command" data-pb-copy aria-label="Copy '+esc(label)+'"><code>'+esc(command)+'</code><span aria-hidden="true">Copy</span></button>';
    function wireCopy(){
      app.querySelectorAll('[data-pb-copy]').forEach(button=>button.onclick=async()=>{
        const command=button.querySelector('code');
        try{await navigator.clipboard.writeText(command.textContent);if(active()){sound('copy');toast('Command copied');}}
        catch{if(!active())return;const range=document.createRange();range.selectNodeContents(command);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);sound('error');toast('Select and copy the command manually.');}
      });
    }
    const id=hash.split('/')[2];
    if(id){
      const built=builtIn(id);
      if(built){
        show(back+'<article class="pb-detail"><p class="muted small">Built-in playbook</p><h1>'+esc(built.title)+'</h1><p>'+esc(built.intro)+'</p><ol>'+built.steps.map(([key,instruction])=>{
          const e=byId.get(key);return '<li><h2>'+esc(e.title)+'</h2><p>'+esc(instruction)+'</p><p class="ref-kind '+esc(e.kind)+'">'+esc(REFERENCE_KIND[e.kind])+'</p><p class="ref-note">'+esc(e.note)+'</p>'+copy(e.command,e.title)+'</li>';
        }).join('')+'</ol><p class="ref-recipe-stop"><b>Stop / next decision:</b> '+esc(built.stop)+'</p><button class="btn ghost" id="pb-fork">Make my own copy</button></article>');
        wireCopy();
        app.querySelector('#pb-fork').onclick=()=>editPlaybook({title:built.title,description:built.intro,stop:built.stop,visibility:'private',steps:built.steps.map(([referenceId,instruction])=>({referenceId,instruction,command:''}))},REFERENCE_ENTRIES,active);
        return;
      }
      const data=await api('/playbooks?id='+encodeURIComponent(id));
      if(!active())return;
      const p=data.playbook;if(!p)throw Error('Playbook unavailable.');
      show(back+'<article class="pb-detail"><p class="muted small">'+(p.visibility==='public'?'Public · your team':'Private · only you')+' · '+esc(p.author)+'</p><h1>'+esc(p.title)+'</h1><p>'+esc(p.description)+'</p><p class="ref-safety">Player-authored instructions, not verified by RootTrainer. Check authorization and impact. Never include credentials or sensitive system details.</p><ol>'+p.steps.map((s,i)=>'<li><h2>Step '+(i+1)+(s.title?' · '+esc(s.title):'')+'</h2><p>'+esc(s.instruction)+'</p>'+(s.note?'<p class="ref-note">'+esc(s.note)+'</p>':'')+(s.kind?'<p class="ref-kind '+esc(s.kind)+'">'+esc(REFERENCE_KIND[s.kind])+'</p>':'')+(s.command?copy(s.command,'step '+(i+1)):'')+'</li>').join('')+'</ol>'+(p.stop?'<p class="ref-recipe-stop"><b>Stop / next decision:</b> '+esc(p.stop)+'</p>':'')+(p.editable?'<div class="row-btns"><button class="btn" id="pb-edit">Edit playbook</button><button class="btn ghost" id="pb-delete">Delete</button></div>':'<button class="btn ghost" id="pb-fork">Make my own copy</button>')+'</article>');
      wireCopy();
      const edit=app.querySelector('#pb-edit');if(edit)edit.onclick=()=>editPlaybook(p,REFERENCE_ENTRIES,active);
      const fork=app.querySelector('#pb-fork');if(fork)fork.onclick=()=>editPlaybook({title:p.title,description:p.description,stop:p.stop,steps:p.steps,visibility:'private'},REFERENCE_ENTRIES,active);
      const remove=app.querySelector('#pb-delete');if(remove)remove.onclick=async()=>{if(!confirm('Delete this playbook for everyone who can access it?'))return;remove.disabled=true;try{await api('/playbooks','POST',{action:'delete',id:p.id,revision:p.revision});if(active()){sound('remove');location.hash='#/playbooks';}}catch(e){if(active()){remove.disabled=false;toast(e.message);}}};
      return;
    }
    let data=null;
    try{data=await api('/playbooks');}catch(e){if(!active())return;if(!e.connection)throw e;}
    if(!active())return;
    show('<div class="pb-heading"><h1>Playbooks</h1><button class="btn" id="pb-create"'+(data?'':' disabled')+'>+ Create</button></div><p class="muted">Step-by-step runbooks. Copy commands individually; nothing runs automatically.</p><label for="pb-search">Search playbooks</label><input id="pb-search" type="search" autocomplete="off" placeholder="e.g. disk full, SSH"><div id="pb-list"></div>'+(data?'':'<p class="note err">Personal and team playbooks unavailable. Built-in playbooks remain usable.</p><button class="btn ghost" id="pb-retry">Try again</button>'));
    const search=app.querySelector('#pb-search'),list=app.querySelector('#pb-list');
    const draw=()=>{
      const q=search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const matches=p=>q.every(t=>(p.title+' '+(p.description||'')+' '+(p.author||'')).toLowerCase().includes(t));
      const rows=(items,kind)=>items.map(p=>'<a class="ref-entry pb-row" href="#/playbooks/'+esc(p.id)+'"><span aria-hidden="true">▤</span><span><b>'+esc(p.title)+'</b><small>'+esc(kind==='built'?'Built-in · '+p.steps.length+' steps':(p.visibility==='public'?'Public · ':'Private · ')+p.steps+' steps'+(kind==='team'?' · '+p.author:''))+'</small></span><span aria-hidden="true">›</span></a>').join('');
      const section=(title,items,kind,empty)=>'<section class="pb-section"><h2>'+title+'</h2>'+(items.length?rows(items,kind):uiState('empty',empty))+'</section>';
      list.innerHTML=(data?section('My playbooks',data.mine.filter(matches),'mine','No matching personal playbooks.')+section('Team playbooks',data.team.filter(matches),'team','No matching public playbooks from teammates.'):'')+section('Built-in playbooks',findRecipes(search.value),'built','No matching built-in playbooks.');
    };
    search.oninput=draw;draw();
    const create=app.querySelector('#pb-create');if(data)create.onclick=()=>editPlaybook(null,REFERENCE_ENTRIES,active);
    const retry=app.querySelector('#pb-retry');if(retry)retry.onclick=route;
  }catch(e){if(active())retryView('Playbooks',e);}
}
function editPlaybook(existing,entries,active){
  const p=existing||{title:'',description:'',stop:'',visibility:'private',steps:[{instruction:'',command:''}]};
  const id=p.id||Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const steps=p.steps.map(s=>({...s}));
  const sheet=openSheet('<h3>'+(p.id?'Edit playbook':'Create playbook')+'</h3><form class="pb-editor"><label>Title<input name="title" required maxlength="100" value="'+esc(p.title)+'"></label><label>Purpose<textarea name="description" maxlength="600">'+esc(p.description)+'</textarea></label><label>Visibility<select name="visibility"><option value="private"'+(p.visibility!=='public'?' selected':'')+'>Private — only me</option><option value="public"'+(p.visibility==='public'?' selected':'')+'>Public — my team</option></select></label><p class="muted small">Public means members of your current team only. Do not save credentials, customer data, personal information about others or sensitive environment details. Verify commands and share only material you have permission to share.</p><div id="pb-steps"></div><button class="btn ghost" type="button" id="pb-add">+ Add step</button><label>Stop / next decision<textarea name="stop" maxlength="600">'+esc(p.stop)+'</textarea></label><p role="alert" id="pb-error" class="err"></p><div class="row-btns"><button class="btn ok" type="submit">Save playbook</button><button class="btn ghost" type="button" id="pb-cancel">Cancel</button></div></form>','Playbook editor');
  const form=sheet.querySelector('form'),box=sheet.querySelector('#pb-steps'),add=sheet.querySelector('#pb-add'),error=sheet.querySelector('#pb-error');
  const read=()=>[...box.querySelectorAll('.pb-step')].map(row=>({instruction:row.querySelector('[data-instruction]').value,referenceId:row.querySelector('[data-reference]').value,command:row.querySelector('[data-command]').value}));
  const draw=()=>{
    box.innerHTML=steps.map((s,i)=>'<fieldset class="pb-step"><legend>Step '+(i+1)+'</legend><label>Instructions<textarea data-instruction required maxlength="400">'+esc(s.instruction)+'</textarea></label><label>Command source<select data-reference><option value="">Custom command or notes only</option>'+entries.map(e=>'<option value="'+esc(e.id)+'"'+(s.referenceId===e.id?' selected':'')+'>'+esc(e.title)+'</option>').join('')+'</select></label><label class="pb-command-label"'+(s.referenceId?' hidden':'')+'>Custom command (optional)<textarea data-command maxlength="1000" spellcheck="false">'+esc(s.referenceId?'':s.command)+'</textarea></label><div class="row-btns"><button class="btn ghost small" type="button" data-move="-1" data-index="'+i+'"'+(i===0?' disabled':'')+' aria-label="Move step '+(i+1)+' up">↑ Up</button><button class="btn ghost small" type="button" data-move="1" data-index="'+i+'"'+(i===steps.length-1?' disabled':'')+' aria-label="Move step '+(i+1)+' down">↓ Down</button><button class="btn ghost small" type="button" data-remove="'+i+'"'+(steps.length===1?' disabled':'')+'>Remove</button></div></fieldset>').join('');
    add.disabled=steps.length>=12;
    box.querySelectorAll('[data-reference]').forEach(s=>s.onchange=()=>{s.closest('.pb-step').querySelector('.pb-command-label').hidden=!!s.value;});
    box.querySelectorAll('[data-move],[data-remove]').forEach(b=>b.onclick=()=>{
      steps.splice(0,steps.length,...read());
      if(b.hasAttribute('data-remove'))steps.splice(Number(b.dataset.remove),1);
      else{const i=Number(b.dataset.index),j=i+Number(b.dataset.move);[steps[i],steps[j]]=[steps[j],steps[i]];}
      draw();
    });
  };
  draw();
  add.onclick=()=>{steps.splice(0,steps.length,...read(),{instruction:'',command:''});draw();box.lastElementChild.querySelector('textarea').focus();};
  sheet.querySelector('#pb-cancel').onclick=closeSheet;
  form.onsubmit=async e=>{
    e.preventDefault();
    const data=new FormData(form),visibility=data.get('visibility');
    if(visibility==='public'&&p.visibility!=='public'&&!confirm('Publish this playbook to your current team?'))return;
    const submit=form.querySelector('[type=submit]');submit.disabled=true;error.textContent='';
    try{
      await api('/playbooks','POST',{action:'save',id,revision:p.revision||0,title:data.get('title'),description:data.get('description'),stop:data.get('stop'),visibility,steps:read()});
      if(!active()||!sheet.isConnected)return;
      closeSheet();sound('save');toast('Playbook saved.');
      if(location.hash==='#/playbooks/'+id)route();else location.hash='#/playbooks/'+id;
    }catch(e){if(active()&&sheet.isConnected){error.textContent=e.message;submit.disabled=false;}}
  };
}

/* ---------- Optional Ubuntu lessons ---------- */
// Only the authored lesson module is public. Ranked question answers remain server-side.
const LESSON_CATEGORIES = new Set(['ssh-troubleshooting','log-collection','boot-recovery','network-troubleshooting']);
let lessonModule = null;
// Always read the authenticated account's canonical state on navigation.
// No personal lesson data in browser storage; no shared mutable account cache.
function lessonEntry(id) {
  return canLearn('lessons') && LESSON_CATEGORIES.has(id) ? '<a class="lesson-entry" href="#/lessons/'+esc(id)+'"><span aria-hidden="true">▤</span><span><b>Lessons</b><small>Learn the skill before practice · 6 short lessons</small></span><span aria-hidden="true">›</span></a>' : '';
}
async function lessonRoute(hash) {
  stopClock();
  const account = ACCOUNT, active = beginView();
  show(uiState('loading','Loading lessons…'));
  try {
    if (!lessonModule) lessonModule = import('./lessons.mjs').catch(e => { lessonModule = null; throw e; });
    const { LESSONS, LESSON_TOPICS } = await lessonModule;
    if (!active()) return;
    const slug = hash.split('/')[2];
    if (hash.startsWith('#/lessons/')) {
      const topic = Object.hasOwn(LESSON_TOPICS, slug) ? LESSON_TOPICS[slug] : '';
      if (!topic) { location.hash = '#/'; return; }
      const items = LESSONS.filter(l => l.category === slug);
      let state = null;
      try { state = (await api('/lessons/progress')).progress; }
      catch (e) { if (!active()) return; if (!e.connection) throw e; }
      if (!active()) return;
      const n = items.filter(l => state?.lessons?.[l.id]?.completed).length;
      const resume = items.find(l => l.id === state?.resume?.[slug]);
      show('<a class="lesson-back" href="'+esc(topicHref(slug))+'">‹ Topic hub</a><h1>'+esc(topic)+'</h1><p class="muted">Ubuntu Server 24.04 LTS · Optional learning pathway</p>'+
        (state ? '<p class="lesson-count">'+n+' of '+items.length+' knowledge checks completed</p><p class="muted small">Private progress, saved to your account.</p>' : '<p class="note err" role="alert">Saved progress is unavailable. You can still open any lesson.</p><button class="btn ghost" id="lesson-progress-retry">Retry progress</button>')+
        (resume ? '<a class="lesson-resume" href="#/lesson/'+esc(resume.id)+'"><span><b>Resume lesson</b><small>'+esc(resume.title)+'</small></span><span aria-hidden="true">›</span></a>' : '')+
        '<ul class="lesson-list">'+items.map(l=>'<li><a href="#/lesson/'+esc(l.id)+'"><span class="lesson-tier">'+esc(tierName(l.tier))+' · ~'+l.minutes+' min</span><b>'+esc(l.title)+'</b><span>'+esc(l.objective)+'</span>'+(state?.lessons?.[l.id]?.completed?'<small class="lesson-done">✓ Check completed</small>':state?.lessons?.[l.id]?'<small class="muted">In progress</small>':'')+'</a></li>').join('')+'</ul>'+
        '<p class="muted">Read in any order. No timer, points or required unlocks.</p>');
      const retry = app.querySelector('#lesson-progress-retry');
      if (retry) retry.onclick = ()=>route();
      return;
    }
    const l = LESSONS.find(x => x.id === slug);
    if (!l) { location.hash = '#/'; return; }
    let saved = null, openFailed = false;
    try { saved = (await api('/lessons/progress','POST',{action:'open',lesson:l.id})).progress?.lessons?.[l.id] || null; }
    catch (e) { if (!active()) return; if (!e.connection) throw e; openFailed = true; }
    if (!active()) return;
    const items = LESSONS.filter(x => x.category === l.category);
    const next = items[items.indexOf(l)+1];
    show('<a class="lesson-back" href="#/lessons/'+esc(l.category)+'">‹ '+esc(LESSON_TOPICS[l.category])+'</a>'+
      '<article class="lesson"><p class="lesson-tier">'+esc(tierName(l.tier))+' · ~'+l.minutes+' min · '+esc(l.platform)+'</p><h1>'+esc(l.title)+'</h1><p class="lesson-objective">'+esc(l.objective)+'</p>'+
      '<p class="lesson-safety">Synthetic examples for learning; no commands are executed by RootTrainer. Verify local configuration and later Ubuntu versions before applying advice.</p>'+
      l.sections.map(s=>'<section><h2>'+esc(s.heading)+'</h2><p>'+esc(s.body)+'</p>'+codeBlock(s.code)+'</section>').join('')+
      '<section class="lesson-check"><h2>Check your understanding</h2><p>'+esc(l.check.prompt)+'</p><div role="group" aria-label="Knowledge check" class="lesson-options">'+
      l.check.options.map((o,i)=>'<button type="button" data-lesson-option="'+i+'" aria-pressed="false">'+esc(o.text)+'</button>').join('')+'</div><div id="lesson-feedback" aria-live="polite" role="status"></div><p id="lesson-save-status" class="muted small" role="status"></p><button class="btn ghost" type="button" id="lesson-save-retry" hidden>Retry save</button></section>'+
      '<section class="lesson-takeaway"><h2>Remember</h2><p>'+esc(l.takeaway)+'</p></section>'+
      (canLearn('practice') ? '<button class="btn wide" id="lesson-practice">Practice '+esc(tierName(l.tier))+'</button><p class="muted lesson-practice-note">Optional topic-wide practice at this level, not just this lesson. No points or timer.</p>' : '')+
      (next?'<a class="btn ghost wide" href="#/lesson/'+esc(next.id)+'">Next lesson</a>':'')+
      '<details class="lesson-references"><summary>Read the documentation</summary><ul>'+l.sources.map((s,i)=>'<li><a href="'+esc(s)+'" target="_blank" rel="noopener noreferrer">Reference '+(i+1)+' · '+esc(new URL(s).hostname)+'</a></li>').join('')+'</ul></details></article>');
    const buttons = [...app.querySelectorAll('[data-lesson-option]')];
    const feedback = app.querySelector('#lesson-feedback'), status = app.querySelector('#lesson-save-status'), retry = app.querySelector('#lesson-save-retry');
    let busy = false, pending = null;
    const paint = index => {
      const valid = Number.isInteger(index) && !!l.check.options[index];
      buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',String(valid&&i===index)); b.classList.toggle('lesson-correct',valid&&i===index&&index===l.check.correct); b.classList.toggle('lesson-retry',valid&&i===index&&index!==l.check.correct);});
      if (!valid) { feedback.textContent=''; return; }
      const correct = index === l.check.correct;
      feedback.textContent = (correct?'Correct. ':'Try again. ')+l.check.options[index].feedback.replace(/^Correct\.\s*/,'');
    };
    const savedMessage = () => saved?.completed ? 'Check completed · saved to your account.' : 'Progress saved to your account.';
    const save = async action => {
      if (busy || !active()) return;
      busy=true; pending=action; retry.hidden=true;
      buttons.forEach(b=>b.disabled=true); status.textContent='Saving progress…';
      try {
        const wasCompleted=saved?.completed===true;
        const out = await api('/lessons/progress','POST',action);
        if (!active()) return;
        saved = out.progress?.lessons?.[l.id] || null;
        pending=null;
        if(action.action==='answer'&&!out.conflict){const cue=battleCue(out.battle);sound(cue||(action.choice===l.check.correct?(saved?.completed&&!wasCompleted?'lesson-complete':'correct'):'miss'));}
        if (action.action==='answer' && saved?.completed && action.choice!==l.check.correct) {
          paint(action.choice); status.textContent='Your previously completed check remains saved.';
        } else {
          paint(saved?.choice);
          status.textContent=out.conflict?'A newer answer from another device is saved. Review it and choose again if you wish.':savedMessage();
        }
      } catch(e) {
        if (!active()) return;
        sound('error');status.textContent='Progress not confirmed. Retry to save it to your account.';
        retry.hidden=false;
      } finally {
        busy=false;
        if(active()) buttons.forEach(b=>b.disabled=false);
      }
    };
    buttons.forEach((b,i)=>b.onclick=()=>save({action:'answer',lesson:l.id,choice:i,revision:saved?.revision??0}));
    retry.onclick=()=>{if(pending)save(pending);};
    paint(saved?.choice);
    if(openFailed){
      pending={action:'open',lesson:l.id};
      status.textContent='Progress unavailable. You can read this lesson or retry saving your place.';
      retry.hidden=false;
    }else if(saved)status.textContent=savedMessage();
    const practiceButton = app.querySelector('#lesson-practice');
    if (practiceButton) practiceButton.onclick=e=>start('practice',e.currentTarget,l.category,undefined,l.tier);
  } catch (e) {
    if (!active()) return;
    retryView('Lessons', connectionError('Could not load lessons. Try again when connected.'));
  }
}

/* ---------- Dedicated topic hubs ---------- */
// Curated links to existing public reference groups. Topics with no relevant
// authored commands (for example ITIL) do not display an empty reference section.
const TOPIC_REFERENCES = {
  'linux-cli': [['linux-cli','Linux command line']],
  'linux-admin': [['services','Services & processes'],['storage','Storage & filesystems'],['permissions','Users & permissions'],['packages','Packages & updates']],
  'ansible-core': [['ansible','Ansible']],
  'ansible-playbooks': [['ansible','Ansible']],
  'networking-dns': [['networking','Networking & DNS']],
  'incident-response': [['logs','Logs & incident evidence'],['services','Services & processes']],
  'ssh-troubleshooting': [['ssh','SSH'],['networking','Networking & DNS']],
  'log-collection': [['logs','Logs & incident evidence']],
  'boot-recovery': [['boot','Boot & recovery'],['services','Services & processes']],
  'network-troubleshooting': [['networking','Networking & DNS']]
};
const topicReferences = id => Object.hasOwn(TOPIC_REFERENCES,id) ? TOPIC_REFERENCES[id] : [];
const topicHref = id => '#/topic/' + encodeURIComponent(id);
function openTopic(id) { location.hash = topicHref(id); }
function topicReferenceHtml(id) {
  const groups = canLearn('reference') ? topicReferences(id) : [];
  return groups.length ? '<section class="hub-section" aria-labelledby="hub-reference"><h2 id="hub-reference">Quick Reference</h2><p class="muted">Find and copy commands relevant to this topic.</p><ul class="hub-reference-list">'+
    groups.map(([group,label])=>'<li><a class="hub-link" href="#/reference/'+esc(group)+'/'+esc(id)+'"><span>'+esc(label)+'</span><span aria-hidden="true">›</span></a></li>').join('')+'</ul></section>' : '';
}
async function topicRoute(id) {
  stopClock();
  const account = ACCOUNT, active = beginView();
  show('<a class="lesson-back" href="#/">‹ All topics</a>'+uiState('loading','Loading topic…'));
  try {
    // Fresh account-scoped progress and feature policy, including direct links.
    const [cats, me] = await Promise.all([api('/categories'),api('/me')]);
    if (!active()) return;
    if (cats.features) account.features = cats.features;
    CATS = Object.fromEntries(cats.categories.map(c=>[c.id,c])); ME = me;
    const c = Object.hasOwn(CATS,id) ? CATS[id] : null;
    if (!c || !topicCanOpen(c)) {
      show('<h1>Topic not available</h1><p class="muted">This topic is not available for your team or is still in development.</p><a class="btn ghost" href="#/">Back to topics</a>');
      return;
    }
    const best = me.best?.[id], coverage = cov(id), p = prestigeCycle(id);
    const practice = canLearn('practice') && c.count >= 10;
    const quiz = canLearn('quiz') && c.count >= 10;
    const lessons = lessonEntry(id);
    const progress = coverageHtml(id) || uiState('empty','No recorded question coverage yet.');
    show('<article class="topic-hub"><a class="lesson-back" href="#/">‹ All topics</a><header class="hub-header"><div class="hub-title"><span aria-hidden="true">'+badge(id,coverage?.of ? Math.round(100*coverage.seen/coverage.of) : 0)+'</span><h1>'+esc(c.name)+'</h1></div>'+
      (c.blurb ? '<p class="muted">'+esc(c.blurb)+'</p>' : '')+'</header>'+
      '<section class="hub-section" aria-labelledby="hub-progress"><h2 id="hub-progress">Your progress</h2><p class="muted small">Personal question coverage · only visible to you here</p>'+progress+
      (best && quiz ? '<p class="muted small">Your best knowledge check: '+esc(best.score.toLocaleString())+' points · '+esc(best.right)+'/10 correct</p>' : '')+
      (quiz||practice ? (p?.rank ? prestigePanel(id) : p?.ready ? prestigeReadyHtml(id) : '') : '')+'</section>'+
      '<section class="hub-section" aria-labelledby="hub-activities"><h2 id="hub-activities">Learn at your own pace</h2><p class="muted small">Choose any available activity. No required order.</p>'+lessons+
      '<div class="choices">'+
      (practice ? practiceDifficultyHtml(c)+'<button class="mode" data-m="practice"><span class="e" aria-hidden="true">◎</span><span><b>Practice</b><span>No clock or points · learn at your selected level</span></span></button>' : '')+
      (quiz ? '<button class="mode" data-m="play"><span class="e" aria-hidden="true">✓</span><span><b>Knowledge check</b><span>10 scored questions · no time limit · speed bonus applies</span></span></button>' : '')+
      '</div></section>'+topicReferenceHtml(id)+'</article>');
    const hub = app.querySelector('.topic-hub');
    wirePrestige(hub);
    const playButton = hub.querySelector('[data-m="play"]');
    if (playButton) playButton.onclick = e => start(id,e.currentTarget);
    const selector = hub.querySelector('#practice-tier');
    if (selector) {
      const updateHint = () => { hub.querySelector('#practice-tier-hint').textContent = practiceHint(c,selector.value); };
      selector.onchange = () => { practiceTier=selector.value; updateHint(); };
      updateHint();
      hub.querySelector('[data-m="practice"]').onclick = e => start('practice',e.currentTarget,id,undefined,selector.value);
    }
  } catch (e) {
    if (active()) retryView('Topic',e);
  }
}

/* ---------- A round ---------- */
/** The phone's clock may not match the server's: count down from when the question arrived, by the time the server says is left. */
const arrived = q => Object.assign(q, { until: q.seconds == null ? null : Date.now() + (typeof q.left === 'number' ? q.left : q.seconds * 1000) });
let R = null;   // { round, category, practice, total, score, combo, question, pick, result, final, done }
// Do not cancel an in-flight server mutation: it may already have committed.
// Serialize this account's round actions and wait before reopening a round.
let ROUND_ACTION = null;
function roundPointer(account = ACCOUNT, value) {
  if (!account?.id) return null;
  const key = 'rt-round:' + account.id;
  try {
    if (value === null) sessionStorage.removeItem(key);
    else if (typeof value === 'string') sessionStorage.setItem(key, value);
    else return sessionStorage.getItem(key);
  } catch {} // storage is optional; server still resumes open rounds.
  return null;
}
const pendingRoundAction = () => ROUND_ACTION?.account === ACCOUNT ? ROUND_ACTION : null;
function beginRoundAction() {
  if (!ACCOUNT || pendingRoundAction()) return null;
  let resolve;
  const done = new Promise(r => { resolve = r; });
  const action = { account: ACCOUNT, done, resolve };
  ROUND_ACTION = action;
  return action;
}
function finishRoundAction(action) {
  if (ROUND_ACTION === action) ROUND_ACTION = null;
  action.resolve();
}
async function waitForRoundAction(active) {
  while (active() && pendingRoundAction()) await pendingRoundAction().done;
  return active();
}
let CLOCK = null;
function stopClock() { if (CLOCK) { cancelAnimationFrame(CLOCK); CLOCK = null; } }

async function start(category, btn, from, replace, tier = 'all', reviewRound, enchanted=false) {
  const active = viewGuard();
  if (btn) btn.disabled = true;
  let action;
  const previous = R;
  try {
    if (!await waitForRoundAction(active)) return;
    action = beginRoundAction();
    if (!action) return;
    let out;
    try { out = await api('/rounds', 'POST', Object.assign({ category, from, ...(category === 'practice' ? { tier, ...(enchanted?{enchanted:true}:{}), ...(from === 'review' ? {reviewRound} : {}) } : {}) }, replace ? { replace } : {})); }
    catch (e) {
      if (!active()) return;
      if (e.body && e.body.resume) { R=null; if(location.hash==='#/play')play();else location.hash='#/play'; return; }
      // A round in progress (design review PR 3): it's only thrown away if you say so here.
      if (e.body && e.body.conflict && e.body.inProgress) {
        if (btn) btn.disabled = false;
        const o = e.body.inProgress;
        const what = o.daily ? 'today’s challenge' : o.practice ? 'a Practice round' : 'a ' + (o.category === 'mixed' ? 'Mixed' : catName(o.category) || 'RootTrainer') + ' round';
        const sheet = openSheet('<h3>Finish your round first?</h3><p class="muted">You’re partway through ' + esc(what) + ': question ' + (o.n + 1) + ' of ' + o.total +
          (o.practice ? '' : ', ' + Number(o.score || 0).toLocaleString() + ' points so far') + '. Starting something new throws it away.</p>' +
          '<div class="row-btns"><a class="btn ok" href="#/play" id="carry">Carry on</a><button class="btn ghost" id="fresh">Start new</button></div>', 'Finish your round first?');
        sheet.querySelector('#carry').onclick = () => { closeSheet(); R = null; if(location.hash==='#/play')play(); };
        sheet.querySelector('#fresh').onclick = e2 => { closeSheet(); start(category, e2.currentTarget, from, o.round, tier, reviewRound,enchanted); };
        return;
      }
      if (e.body && e.body.dailyOpen) {
        if (btn) btn.disabled = false;
        const sheet = openSheet('<h3>Finish today’s challenge first</h3><p class="muted">You’re partway through the daily challenge. Starting something else would throw the rest of it away.</p>' +
          '<div class="row-btns"><a class="btn gold" href="#/play" id="carry">Carry on</a><button class="btn ghost" id="later">Not now</button></div>', 'Finish today’s challenge first');
        sheet.querySelector('#later').onclick = closeSheet;
        sheet.querySelector('#carry').onclick = () => {closeSheet(); if(location.hash==='#/play'){R=null;play();}};
        return;
      }
      throw e;
    }
    if (ACCOUNT === action.account && out.round) roundPointer(action.account, out.round);
    if (!active()) {
      if (ACCOUNT === action.account && R === previous && out.round) R = null;
      return;
    }
    if (out.error) { toast(out.error); if (btn) btn.disabled = false; return; }
    R = { round: out.round, category, practice: !!out.practice, total: out.total, score: 0, combo: 0, question: arrived(out.question), pick: null, result: null };
    sound('round-start');
    location.hash === '#/play' ? render() : (location.hash = '#/play');
  } catch (e) {
    if (e.connection && action && ACCOUNT === action.account && R === previous) R = null;
    if (active() && e.connection) {
      const sheet = openSheet('<h3>Round status unavailable</h3><p>RootTrainer could not confirm whether the round started. Check your existing round before starting another.</p><a class="btn wide" href="#/play" id="check-round">Check round</a><button class="btn ghost wide" id="cancel-check">Close</button>', 'Round status unavailable');
      sheet.querySelector('#check-round').onclick = () => { closeSheet(); R = null; if (location.hash === '#/play') play(); };
      sheet.querySelector('#cancel-check').onclick = closeSheet;
    } else if (active()) toast(e.message);
  } finally { if (action) finishRoundAction(action); if (btn) btn.disabled = false; }
}

/** #/play: the round in memory, or the open one on the server after a reload. */
async function play() {
  const active = beginView();
  if (pendingRoundAction()) {
    showBare(uiState('loading','Loading your round…',{center:true}));
    if (!await waitForRoundAction(active)) return;
  }
  if (R && (R.question || R.result || R.done)) return render();
  showBare(uiState('loading','Loading your round…',{center:true}));
  try {
    const open = await api('/rounds/open');
    if (!active()) return;
    if (open.none) {
      const remembered = roundPointer();
      if (remembered && !open.closed) {
        const kept = await api('/rounds/last');
        if (!active()) return;
        if (kept.round === remembered && kept.done) {
          R = { round: remembered, done: true, final: kept.done };
          render(); return;
        }
      }
      roundPointer(ACCOUNT, null);
      if (open.closed) toast('That round closed. Your score so far counts.');
      location.hash = '#/'; return;
    }
    roundPointer(ACCOUNT, open.round);
    const resumed = { round: open.round, category: open.category, practice: !!open.practice, total: open.total, score: open.score, combo: 0, question: null, pick: null, result: null };
    // Between questions (design review PR 3): show the last answer's feedback again, then Next as usual.
    if (open.feedback) {
      const f = open.feedback;
      resumed.question = Object.assign(f.question, { until: null }); resumed.pick = f.result.enchanted ? f.result.firstPicked : f.choice === undefined ? null : f.choice;
      resumed.result = Object.assign({}, f.result, { picked: resumed.pick, more: true }); resumed.combo = f.result.combo || 0;
      R = resumed; render(); return;
    }
    const action = beginRoundAction();
    if (!action) return;
    let nx;
    try { nx = await api('/rounds/' + open.round + '/next', 'POST'); }
    finally { finishRoundAction(action); }
    if (!active()) return;
    if (nx.gone) { roundPointer(ACCOUNT, null); toast(nx.error); location.hash = '#/'; return; }
    if (!nx.question || nx.error) throw new Error(nx.error || 'Could not load the question.');
    resumed.question = arrived(nx.question); resumed.combo = nx.question.combo || 0;
    R = resumed; render();
  } catch (e) { if (!active()) return; retryView('Your round', e, true); }
}

const catName = id => (CATS && CATS[id] && CATS[id].name) || '';
function render() {
  stopClock();
  if (R.done) return renderDone();
  const q = R.question, res = R.result, enchanted=q.enchanted===true, untimed=R.practice&&!enchanted;
  const done = q.n + (res ? 1 : 0);
  const keys = ['A', 'B', 'C', 'D'];
  const [e] = look(q.category);
  const subject = q.categoryName || catName(q.category) || q.category || 'Not specified';
  const mode = q.daily ? 'Daily' : q.duel ? 'Duel' : q.retention ? 'Knowledge review' : enchanted ? 'Enchanted' : R.practice ? 'Practice' : 'Quiz';
  const context = '<footer class="question-context" aria-label="Question details"><span>Subject: <b><span aria-hidden="true">'+esc(e)+'</span> '+esc(subject)+'</b></span>' +
    '<span>Difficulty: <b>'+esc([1,2,3].includes(q.difficulty) ? tierName(['','foundation','applied','advanced'][q.difficulty]) : 'Not specified')+'</b></span>' +
    (typeof (q.version || res?.version) === 'string' && (q.version || res?.version).trim() ? '<span>Version: <b>'+esc(q.version || res.version)+'</b></span>' : '') + '</footer>';
  showBare('<div class="playbar"><button class="x" id="quit" aria-label="Quit this round">✕</button>' + quickSound() +
      '<div class="prog' + (R.practice ? ' practice' : '') + '" role="progressbar" aria-label="Round progress" aria-valuemin="0" aria-valuemax="' + q.of + '" aria-valuenow="' + done + '"><i style="width:' + (100 * done / q.of) + '%"></i></div>' +
      '<span class="qn" aria-label="Question ' + (q.n + 1) + ' of ' + q.of + '">' + (q.n + 1) + '/' + q.of + '</span>' +
      '<div class="combo' + (R.combo >= 2 ? ' on' : '') + '" id="combo" title="'+(enchanted?'Enchanted combo (may be protected)':'Right answers in a row')+'"><span class="e" aria-hidden="true">🔥</span><span>' + R.combo + '</span><span class="sr"> in a row</span></div></div>' +
    '<div class="qmeta"><div class="question-status">'+(untimed ? '<span class="muted small">'+esc(mode)+' · No time limit</span>' : '<span class="score" aria-label="Score so far">'+(enchanted?'Enchanted · ':'')+R.score.toLocaleString()+' pts'+'</span>')+'</div><div class="question-timer-slot">' +
      (untimed ? '<span class="timer off" id="timer" role="img" title="Untimed practice" aria-label="No time limit"><span>∞</span></span>'
        : res ? '' : '<span class="timer" id="timer" role="img" title="Speed bonus: answer sooner for up to +50. There’s no time limit." aria-label="Speed bonus, no time limit"><span id="secs">+50</span></span>') + '</div></div>' +
    '<h1 class="qtext" id="qtext" tabindex="-1">' + esc(q.q) + '</h1>' +
    codeBlock(q.code) +
    '<div class="answers" role="group" aria-label="Answers" aria-describedby="qtext">' + q.answers.map((a, i) => {
      const cls = !res ? '' : i === res.right ? ' right' : i === res.picked ? ' wrong' : ' dim';
      const mark = !res ? '' : i === res.right ? '<span class="mark" aria-label="Right answer">✓</span>' : i === res.picked ? '<span class="mark" aria-label="Your answer">✗</span>' : '';
      return '<button class="ans' + cls + '" data-i="' + i + '" aria-pressed="' + (!res && R.pick === i) + '"' + (res || (!res&&enchanted&&(i===q.eliminated||i===q.retry?.eliminated)) ? ' disabled' : '') + '><span class="k" aria-hidden="true">' + keys[i] + '</span><span class="answer-text">' + esc(a) + '</span>' + (!res&&enchanted&&(i===q.eliminated||i===q.retry?.eliminated)?'<span class="muted small">Eliminated</span>':'') + mark + '</button>';
    }).join('') + '</div>' +
    (res ? verdict(res)
      : (enchanted?questionRelicsHtml(q):'')+'<div class="checkbar"><fieldset class="confidence" aria-describedby="confidence-help"><legend>How confident are you? <span class="muted">(optional)</span></legend>' +
        '<div class="confidence-options"><label class="confidence-choice"><input type="radio" name="confidence" id="confident"' + (R.confidence === 'confident' ? ' checked' : '') + '> <span>Confident</span></label>' +
        '<label class="confidence-choice"><input type="radio" name="confidence" id="guess"' + (R.guess ? ' checked' : '') + '> <span>Not sure</span></label></div>' +
        '<p id="confidence-help" class="muted small">'+(q.enchanted?'Your first answer is used for learning records. Relic points are personal and unranked.':q.retention?'Mark Not sure if you would benefit from reviewing this again. No points or penalties.':'No score penalty for uncertainty. Mark Not sure to revisit this question in Practice, even if you answer correctly.')+'</p></fieldset>' +
        '<button class="btn ok wide" id="check"' + (R.pick === null ? ' disabled' : '') + '>Check answer</button>' +
        '<p class="hint">' + (R.pick === null ? 'Choose an answer to continue' : untimed ? 'Take your time' : 'No time limit; earlier answers earn a speed bonus') + '</p></div>') + context);
  document.getElementById('quit').onclick = quitSheet;
  if (res) {
    const go = document.getElementById('next'); go.onclick = next;
    // Bring the explanation into view, not the Continue button. Native page
    // scrolling keeps the question and all answers available above it.
    const heading = document.getElementById('feedback-title');
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'start',behavior:'instant'});
    const rp = document.getElementById('report'); if (rp) rp.onclick = () => reportSheet(res.id, q.q);
    return;
  }
  // A new question replaces the Continue control. Restore keyboard context.
  if(document.activeElement===document.body)document.getElementById('qtext').focus({preventScroll:true});
  app.querySelectorAll('.ans').forEach(b => b.onclick = () => pick(Number(b.dataset.i)));
  document.getElementById('check').onclick = check;
  if(enchanted)app.querySelectorAll('[data-question-relic]').forEach(b=>b.onclick=()=>activateQuestionRelic(b.dataset.questionRelic));
  app.querySelectorAll('input[name="confidence"]').forEach(input => input.onchange = () => {
    if (!input.checked || !R || R.pendingAnswer || pendingRoundAction()) return;
    R.guess = input.id === 'guess';
    R.confidence = R.guess ? 'unsure' : 'confident';sound('select');
  });
  if (R.pendingAnswer) {
    const pending = R.pendingAnswer;
    app.querySelectorAll('.ans, #check, input[name="confidence"]').forEach(b => b.disabled = true);
    roundRetry('Answer confirmation was lost. Retry the same answer, or leave and resume your round.', () => answer(pending.choice), 'Retry answer');
  } else if (!untimed) tick();
}

/** Inline feedback: outcome, answer, explanation, source and Continue. */
function verdict(res) {
  const q = R.question, good = res.correct, late = !good && (res.late || res.picked === null);
  const title = good ? 'Correct' : late ? 'No answer recorded' : 'Not quite';
  return '<section class="verdict ' + (good ? 'ok' : 'no') + '" aria-labelledby="feedback-title"><div class="in">' +
    '<h2 id="feedback-title" tabindex="-1"><span class="medal" aria-hidden="true">' + (good ? '✓' : '✗') + '</span>' + esc(title) + (good && res.points ? '<span class="pts">+' + res.points + '</span>' : '') + '</h2>' +
    (good && res.points > 100 ? '<p class="split">100 for the answer + ' + (res.points - 100) + ' speed bonus</p>' : good && res.points === 100 ? '<p class="split">100 for the answer (no speed bonus left)</p>' : '') +
    (res.enchanted?'<p class="relic-feedback">'+(res.points?'+'+Number(res.points)+' enchanted points · ':'')+(res.retryCorrect===true?'Retry correct. First answer remains incorrect. ':res.retryCorrect===false?'Retry missed. ':'')+(res.relicUsed?.length?'Relic: '+esc(res.relicUsed.map(id=>RELIC_UI[id]?.name||'Relic').join(', ')):'')+'</p>':'')+
    (good ? '' : '<p class="ans-was">Answer: ' + esc(q.answers[res.right]) + '</p>') +
    (q.retention?'<p class="guessed">'+(res.guess?'Marked not sure. ':'')+(good&&!res.guess?'Next review scheduled using your recall interval.':'This question will be scheduled for another review.')+'</p>':
      res.guess ? '<p class="guessed">Marked not sure. ' + (R.practice ? 'This question stays available in Practice.' : 'This question will return in Practice and later rounds.') + (good && !R.practice ? ' You earned full credit for your correct answer.' : '') + '</p>' : '') +
    (res.explain ? '<h3 class="feedback-label">Explanation</h3><p class="why">' + esc(res.explain) + '</p>' : '') +
    '<div class="tools">' + (res.source ? '<a href="' + esc(res.source) + '" target="_blank" rel="noopener">Source ›</a>' : '<span></span>') +
      '<button class="link" id="report">⚑ Report</button></div>' +
    '<button class="btn ' + (good ? 'ok' : 'no') + ' wide" id="next">' + (res.more ? 'Continue' : 'See results') + '</button></div></section>';
}

function pick(i) {
  if (!R || R.result || R.pendingAnswer || pendingRoundAction() || R.question?.enchanted&&(i===R.question.eliminated||i===R.question.retry?.eliminated)) return;
  R.pick = R.pick === i ? null : i;sound(R.pick===null?'back':'select');
  app.querySelectorAll('.ans').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === R.pick)));
  const ck = document.getElementById('check'); ck.disabled = R.pick === null;
  const hint = app.querySelector('.hint'); if (hint) hint.textContent = R.pick === null ? 'Choose an answer to continue' : R.practice&&!R.question?.enchanted ? 'Take your time' : 'No time limit; earlier answers earn a speed bonus';
}
function check() { if (R.pick !== null) answer(R.pick); }

/** The speed-bonus ring: +50 shrinking to +0 (drawn from the server's clock, so a slow phone can't buy
 * bonus). There's no time limit: when the bonus runs out the question just waits for you. */
let LASTSEC = null;
function tick() {
  const q = R.question, ring = document.getElementById('timer'), secs = document.getElementById('secs');
  if (!ring || q.until == null) return;
  const left = Math.max(0, q.until - Date.now()), bonus = Math.round(50 * left / (q.seconds * 1000));
  ring.style.setProperty('--p', (100 * left / (q.seconds * 1000)).toFixed(1));
  ring.classList.toggle('low', left <= 0);
  if (bonus !== LASTSEC) { secs.textContent = '+' + bonus; LASTSEC = bonus; }
  if (left <= 0) { ring.title = 'No speed bonus now, but a right answer still scores 100'; return; }
  CLOCK = requestAnimationFrame(tick);
}

async function answer(choice) {
  if (!R || R.result || pendingRoundAction()) return;
  const active = viewGuard(), round = R, action = beginRoundAction();
  if (!action) return;
  const submission = round.pendingAnswer || { n: round.question.n, choice, guess: !!round.guess };
  round.pendingAnswer = submission;
  stopClock();
  app.querySelector('#round-retry')?.remove();
  app.querySelectorAll('.ans').forEach(b => b.disabled = true);
  const ck = document.getElementById('check'); if (ck) ck.disabled = true;
  app.querySelectorAll('input[name="confidence"]').forEach(input => input.disabled = true);
  const current = () => ACCOUNT === action.account && R === round;
  const visible = () => current() && active();
  try {
    const out = await api('/rounds/' + round.round + '/answer', 'POST', submission);
    if (ACCOUNT !== action.account) return;
    if (out.gone) {
      if (current()) roundPointer(action.account, null);
      if (visible()) { toast(out.error); R = null; location.hash = '#/'; }
      else if (current()) R = null;
      return;
    }
    if (out.error) throw new Error(out.error);
    if(out.retry===true&&out.question){
      if(current()){round.pendingAnswer=null;round.question=arrived(out.question);round.pick=null;round.guess=false;round.confidence=null;if(visible()){sound('retry','retry:'+round.round+':'+submission.n);render();}}return;
    }
    if (typeof out.correct !== 'boolean' || typeof out.score !== 'number') throw connectionError('Answer confirmation was incomplete.');
    // A successful final receipt is useful even if the player left the round.
    if (out.done) LAST = out.done;
    if (!current()) return;
    round.score = out.score; round.combo = out.enchanted?out.relicCombo||0:out.combo || 0;
    round.pendingAnswer = null;
    round.result = { ...out, picked: out.enchanted?out.firstPicked:submission.choice };
    if (out.done) round.final = out.done;
    if (!visible()) return;
    const comboCue=!round.question?.retention&&!round.question?.enchanted&&competition()!=='collaborative'&&out.correct&&[3,5,10].includes(round.combo);
    const relicCue=out.relicUsed?.some(id=>['kernel-crown','devourer-hourglass','devourer-seal'].includes(id))?'protect':out.relicUsed?.length?'relic-trigger':null;
    const combat=battleCue(out.battle);
    sound((combat==='boss-victory'||combat==='cat-nap'||combat==='loot')?combat:relicCue||(comboCue?'combo':out.correct?(combat||'correct'):'miss'),'answer:'+round.round+':'+submission.n);
    if(!out.correct)buzz(60);
    render();
    if(comboCue)celebrate(round.combo);
  } catch (e) {
    if (!visible()) {
      // A transport error may conceal a committed answer. Re-read on resume.
      if (current()) R = null;
      return;
    }
    if (e.connection) {
      // Keep the exact selection/guess locked; retries get the server's same-answer receipt.
      roundRetry('Answer confirmation was lost. Retry the same answer, or leave and resume your round.', () => answer(submission.choice), 'Retry answer');
    } else {
      round.pendingAnswer = null;
      roundRetry(e.message + ' Resume to check the server’s current question.', () => { R = null; play(); }, 'Resume round');
    }
  } finally { finishRoundAction(action); }
}

/** 3, 5 and 10 in a row get a pop-up. */
function celebrate(n) {
  if (calm()) return;
  const c = document.getElementById('combo'); if (c) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
  const el = document.createElement('div');
  el.className = 'burst'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<b>🔥 ' + n + ' in a row!</b><span>' + (n >= 10 ? 'Flawless!' : n >= 5 ? 'On fire!' : 'Heating up!') + '</span>';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1400);
}

async function next() {
  if (!R || pendingRoundAction()) return;
  if (R.final) { R.done = true;const f=R.final;sound(f.achievements?.length?'achievement':f.daily?'daily-complete':f.duel?'duel-complete':'round-complete','complete:'+R.round); if (location.hash === '#/play') render(); return; }
  const btn = document.getElementById('next');
  if (!btn) return;
  const active = viewGuard(), round = R, action = beginRoundAction();
  if (!action) return;
  btn.disabled = true;
  app.querySelector('#round-retry')?.remove();
  const current = () => ACCOUNT === action.account && R === round;
  const visible = () => current() && active();
  try {
    const out = await api('/rounds/' + round.round + '/next', 'POST');
    if (out.gone) {
      if (current()) roundPointer(action.account, null);
      if (visible()) { toast(out.error); R = null; location.hash = '#/'; }
      else if (current()) R = null;
      return;
    }
    if (!current()) return;
    if (out.error || !out.question) throw new Error(out.error || 'Could not load the next question.');
    round.question = arrived(out.question); if(out.question.enchanted)round.combo=out.question.combo||0; round.result = null; round.pick = null; round.guess = false; round.confidence = null; LASTSEC = null;
    if (visible()) { sound('next');render(); window.scrollTo(0, 0); }
  } catch (e) {
    if (visible()) { roundRetry(e.message, () => next(), 'Retry next question'); btn.disabled = true; }
    else if (current()) R = null;
  } finally { finishRoundAction(action); }
}

function quitSheet() {
  const daily = R.question && R.question.daily;
  const sheet = openSheet('<h3>Leave this round?</h3><p class="muted">' +
    (R.question?.retention ? 'Your knowledge review stays open. Completed answers are saved; resume when you want.' : R.question?.enchanted?'Your enchanted round stays open. Used relic charges are not restored.':R.practice ? 'Practice doesn’t count, so nothing’s lost.' : daily ? 'Your daily challenge stays open: carry on whenever you like (the speed bonus keeps shrinking on this question).'
      : 'It stays open, so you can carry on from RootTrainer (the speed bonus keeps shrinking on this question).') + '</p>' +
    '<div class="row-btns"><button class="btn ok" id="stay">Keep playing</button><button class="btn ghost" id="leave">Leave</button></div>', 'Leave this round?');
  sheet.querySelector('#stay').onclick = closeSheet;
  sheet.querySelector('#leave').onclick = () => { closeSheet(); stopClock(); R = null; location.hash = '#/'; };
}

/* ---------- The end of a round ---------- */
// Correctness and uncertainty are independent: a correct but uncertain answer
// earns full credit and is still a useful review target. Never infer uncertainty.
function reviewStats(f) {
  const rows = Array.isArray(f.recap) ? f.recap : [];
  const incorrect = rows.filter(x=>x.correct===false).length, uncertain = rows.filter(x=>x.guess===true).length;
  return {rows,incorrect,uncertain,targets:rows.filter(x=>x.correct===false||x.guess===true).length};
}
function reviewPracticeHtml(f,stats) {
  if(f.from==='retention')return canLearn('practice')?'<section class="review-next"><h2>Review intervals updated</h2><p>Return to your private queue whenever you want. There is no daily requirement.</p><a class="btn ghost wide" href="#/retention">Knowledge review</a></section>':'';
  if (!canLearn('practice') || !stats.targets || !f.reviewRound) return '';
  return '<section class="review-next"><h2>Recommended next step</h2><p>Practice the missed or uncertain questions from this round. Untimed, unscored, using the current question bank. Questions no longer available are skipped.</p><button class="btn ok wide" type="button" id="practice-review">Practice these questions</button></section>';
}
function wireReviewPractice(f) {
  const btn = app.querySelector('#practice-review');
  if(btn)btn.onclick=e=>start('practice',e.currentTarget,'review',undefined,'all',f.reviewRound);
}
function renderDone() {
  const f = R.final, of = f.of, stats = reviewStats(f);
  // Legacy in-memory receipts have an authoritative round ID on the round itself.
  if (!f.reviewRound) f.reviewRound = R.round;
  const name = f.categoryName || catName(f.category) || f.category;
  const pills = [];
  if (f.duel) pills.push(f.duel.result ? '<span class="pill">' + (f.duel.result.outcome === 'won' ? '🏆 You won ' : f.duel.result.outcome === 'lost' ? esc(f.duel.opponent.name) + ' won ' : '🤝 A tie ') + f.duel.result.you.score.toLocaleString() + '–' + f.duel.result.them.score.toLocaleString() + '</span>'
    : '<span class="pill v">⚔️ Waiting for ' + esc(f.duel.opponent.name) + ': check Duels for the result</span>');
  else if (f.daily) { if (competition() === 'competitive' && f.daily.rank != null) pills.push('<span class="pill">#' + f.daily.rank + ' of ' + f.daily.of + ' today</span>'); if (competition() !== 'collaborative') pills.push('<span class="pill v">🔥 ' + f.daily.streak + '-day streak</span>'); }
  else if (f.record && competition() === 'competitive') pills.push('<span class="pill">🏆 Category record!</span>');
  else if (f.best && !f.practice) pills.push('<span class="pill">' + (f.previousBest === null ? 'First score here' : '⬆ New personal best (was ' + Number(f.previousBest).toLocaleString() + ')') + '</span>');
  const completeRecap=stats.rows.length===of && of>0;
  showBare('<section class="final learning-result"><h1>Round complete</h1><p class="muted">' + esc(name + (f.practice && f.tier && f.tier !== 'all' ? ' · ' + tierName(f.tier) : '')) + '</p>' +
    (f.enchanted?'<p class="note">Enchanted round · '+Number(f.enchantedScore||0).toLocaleString()+' personal points. Not ranked. Accuracy reflects first answers.</p>':'')+'<h2>Your learning outcomes</h2><p class="result-accuracy"><strong>'+esc(f.right)+' / '+esc(of)+'</strong> correct</p>'+
    (completeRecap?'<div class="learning-counts"><div><strong>'+stats.incorrect+'</strong><span>Incorrect</span></div><div><strong>'+stats.uncertain+'</strong><span>Marked not sure</span></div></div><p class="muted small">Uncertainty can include correct and incorrect answers. It does not reduce your score.</p>':'<p class="muted small">Detailed outcomes are unavailable for this saved round.</p>')+
    (completeRecap&&!stats.targets?'<p class="muted">No missed or marked-uncertain answers in this round.</p>':'')+
    '<a class="btn ghost wide" href="#/review">Review answers</a></section>'+
    reviewPracticeHtml(f,stats)+
    (f.from==='retention'?'':'<details class="result-details"><summary>'+(f.practice?'Practice details':'Personal score · '+Number(f.score||0).toLocaleString()+' points')+'</summary><dl>'+
    (f.practice?'<div><dt>Practice backlog</dt><dd>'+esc(f.missed??'Unavailable')+'</dd></div>':'<div><dt>Points</dt><dd>'+Number(f.score||0).toLocaleString()+'</dd></div>')+
    '<div><dt>Best consecutive correct answers</dt><dd>'+esc(f.bestCombo||0)+'</dd></div></dl>'+pills.join('')+'</details>')+
    (f.achievements && f.achievements.length ? '<div class="unlocked" role="status"><h2>🏅 Unlocked</h2>' + achList(f.achievements) + '</div>' : '') +
    '<div class="row-btns result-actions"><a class="btn ghost wide" href="#/">Continue</a></div>' +
    '<div class="row-btns result-actions">'+
    (f.duel ? '<a class="btn ghost" href="#/duel/' + esc(f.duel.id) + '">The duel</a>' : f.daily ? '<a class="btn ghost" href="#/leaderboard">' + (competition() === 'collaborative' ? 'Team progress' : 'Today’s board') + '</a>' : ['review','retention'].includes(f.from) || !canLearn(f.practice?'practice':'quiz') ? '' : '<button class="btn ghost" id="again">' + (f.practice ? 'Practice again' : 'Play again') + '</button>') + '</div>');
  const doneAccount = ACCOUNT;
  app.querySelector('a[href="#/"]').addEventListener('click', () => roundPointer(doneAccount, null));
  const again = document.getElementById('again');
  if (again) again.onclick = e => { const cat = f.practice ? 'practice' : f.category, from = f.from; start(cat, e.currentTarget, from, undefined, f.tier || 'all',undefined,f.enchanted===true); };
  wireReviewPractice(f);
  // Completion audio is emitted once on the explicit Continue transition, not on result rendering.
  LAST = f;
  const node=app.querySelector('.final'), active = viewGuard();
  api('/me').then(me=>{
    if(!active()||!node?.isConnected||LAST!==f||!me.prestige)return;
    ME=me;if(f.from==='retention')return;const box=document.createElement('div');box.innerHTML=prestigeReadyHtml();
    if(box.firstElementChild){node.after(box);wirePrestige(box);}
  }).catch(()=>{});
}
function confetti() {
  if(calm())return;
  const box = document.createElement('div'), colours = ['#dcb462', '#9b82e0', '#8fd46f', '#ff9e8c', '#7fb0d8', '#f2d38e'];
  box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: 70 }, (_, i) => '<i style="left:' + (Math.random() * 100) + '%;background:' + colours[i % colours.length] + ';animation-duration:' + (1.6 + Math.random() * 1.6) + 's;animation-delay:' + (Math.random() * .5) + 's;transform:rotate(' + (Math.random() * 360) + 'deg)"></i>').join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 4000);
}

/* ---------- Private knowledge review ---------- */
async function retentionView(){
  const active=beginView();
  show('<h1>Knowledge review</h1>'+uiState('loading','Loading your private review queue…'));
  let data;
  try{data=await api('/retention');if(!active())return;}catch(e){if(active())retryView('Knowledge review',e);return;}
  const number=n=>Number(n||0).toLocaleString();
  const next=data.nextDue===null||!Number.isFinite(data.nextDue)?'':new Date(data.nextDue).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const topics=Object.entries(data.topics||{}).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  show('<a class="review-back" href="#/">‹ RootTrainer</a><h1>Knowledge review</h1><p class="sub">See what you still remember from questions you answered before. Questions come back after a delay so you can practice recalling the answer, not just recognize it. Private, optional, no scores or deadlines.</p>'+
    '<section class="retention-panel"><h2>Ready to review</h2><p class="retention-due"><strong>'+number(data.due)+'</strong> questions ready</p>'+
    (data.resume?'<p>You have a review in progress ('+number(data.resume.answered)+' of '+number(data.resume.total)+' answered).</p><a id="resume-retention" class="btn ok wide" href="#/play">Resume knowledge review</a>':
     data.due>0?'<p>Answer up to 10 past questions. If you remember an answer, you will see it less often; if you miss it or are not sure, it returns sooner. No clock.</p><button class="btn ok wide" id="start-retention">Start knowledge review</button>':
     '<p>'+(data.tracked?'You’re caught up. Previously answered questions will appear again when it is time to check your memory.' : 'Answer questions in a normal round or Practice first. We will bring those questions back later to check what you remember.')+'</p>')+
    (next?'<p class="muted small">Next scheduled review: '+esc(next)+'</p>':'')+
    (topics.length?'<details class="retention-topics"><summary>Ready by topic</summary><ul>'+topics.map(([id,n])=>'<li><span>'+esc(catName(id)||id.replaceAll('-',' '))+'</span><b>'+number(n)+'</b></li>').join('')+'</ul></details>':'')+'</section>'+
    '<section class="retention-panel"><h2>How your memory review is going</h2><dl class="retention-stats"><div><dt>Questions answered</dt><dd>'+number(data.tracked)+'</dd></div><div><dt>Recalled after an interval</dt><dd>'+number(data.recalled)+'</dd></div><div><dt>Longer interval</dt><dd>'+number(data.stable)+'</dd></div></dl>'+
    '<p class="muted small">Questions answered counts unique questions you have answered. Recalled after an interval means you remembered the answer when it came back, without marking Not sure. Longer interval means the next check is at least seven days apart and is not yet due. These counts are private learning signals, not a rank.</p></section>'+
    '<details class="result-details"><summary>When do questions come back?</summary><p>Correct answers begin at one day. Correct answers when due gradually extend the interval (1, 3, 7, 14, 30, 60 days). Incorrect answers return in 10 minutes; correct answers marked Not sure return in one day. Correct answers before they are due do not advance the schedule. Your previous exposure, points and Prestige do not count as recall. Review is always optional.</p></details>');
  const startBtn=app.querySelector('#start-retention');if(startBtn)startBtn.onclick=e=>start('practice',e.currentTarget,'retention');
  const resumeBtn=app.querySelector('#resume-retention');if(resumeBtn)resumeBtn.onclick=()=>{R=null;};
}

/* ---------- Personal learning dashboard ---------- */
async function progressView(){
  stopClock();
  const account=ACCOUNT,active=beginView();
  show('<h1>My progress</h1>'+uiState('loading','Loading your private learning records…'));
  let data;
  try{data=await api('/progress');if(!active())return;if(!data.scored||!data.coverage||!data.achievements||!data.features)throw Error('Progress response incomplete. Try again.');}
  catch(e){if(active())retryView('My progress',e);return;}
  account.features=data.features;
  const n=value=>Number.isFinite(value)?Number(value).toLocaleString():'—';
  const fraction=(a,b)=>n(a)+' / '+n(b);
  const metric=(label,value)=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>';
  const score=data.scored,c=data.coverage,recall=data.retention,lessons=data.lessons,awards=data.achievements,prestige=data.prestige;
  const rows=Array.isArray(c.topics)?c.topics:[];
  const pct=score.answered>0?Math.round(score.correct/score.answered*100)+'%':'—';
  const topicAllowed=id=>canLearn('quiz')||canLearn('practice')||(canLearn('lessons')&&LESSON_CATEGORIES.has(id));
  const section=(id,title,body)=>'<section class="personal-panel" aria-labelledby="'+id+'"><h2 id="'+id+'">'+esc(title)+'</h2>'+body+'</section>';
  const earned=Array.isArray(awards.recent)?awards.recent:[];
  show('<a class="review-back" href="#/">‹ RootTrainer</a><h1>My progress</h1><p class="sub">Your own learning records. Private in every team mode. Not a measure of job performance.</p>'+
    section('personal-coverage','Question coverage','<dl class="personal-metrics">'+metric('Recorded coverage',fraction(c.seen,c.of))+metric('Distinct scored-correct',n(c.right))+metric('Correct on first record',n(c.first))+'</dl>'+
      '<p class="muted small">Coverage is based on recorded question history in the current active bank, including older exposure records. It is not recall or proof of mastery. Scored-correct counts distinct questions answered correctly in scored play.</p>'+
      (rows.length?'<details class="personal-topics"><summary>Coverage by topic</summary><ul>'+rows.map(t=>{
        const label=esc(t.name),count=esc(fraction(t.seen,t.of)),detail=esc(n(t.right)+' distinct scored-correct');
        return '<li>'+(topicAllowed(t.id)?'<a href="'+esc(topicHref(t.id))+'"><span>'+label+'</span><span class="personal-topic-count">'+count+' ›</span></a>':'<div><span>'+label+'</span><span class="personal-topic-count">'+count+'</span></div>')+'<p class="muted small">'+detail+'</p></li>';
      }).join('')+'</ul></details>':'<p class="muted">No active topics are available.</p>'))+
    (canLearn('practice')&&recall?section('personal-recall','Knowledge retention','<dl class="personal-metrics">'+metric('Distinct answered',n(recall.tracked))+metric('Recalled when due',n(recall.recalled))+metric('Longer interval (7+ days)',n(recall.stable))+metric('Ready to review',n(recall.due))+'</dl><p class="muted small">Recall evidence begins with recorded answers after spaced review was introduced. Recalled when due means correct without marking Not sure. Longer intervals are current, not yet due. No mastery rank.</p><a class="btn ghost wide" href="#/retention">Open knowledge review</a>'):'')+
    (canLearn('lessons')&&lessons?section('personal-lessons','Lessons','<dl class="personal-metrics">'+metric('Knowledge checks completed',fraction(lessons.completed,lessons.total))+metric('Started, not completed',n(lessons.started))+'</dl><p class="muted small">Saved lesson checks, separate from quiz scores.</p><ul class="personal-lesson-links">'+Object.entries(lessons.topics||{}).filter(([id])=>LESSON_CATEGORIES.has(id)).map(([id,t])=>'<li><a href="#/lessons/'+esc(id)+'"><span>'+esc(rows.find(r=>r.id===id)?.name||id.replaceAll('-',' '))+'</span><span>'+esc(fraction(t.completed,t.total))+' ›</span></a></li>').join('')+'</ul>'):'')+
    section('personal-awards','Earned achievements','<p><strong>'+n(awards.count)+'</strong> earned</p>'+
      (earned.length?'<ul class="personal-awards">'+earned.map(a=>'<li><b>'+esc(a.name)+'</b><small>'+esc(a.description)+'</small><small class="muted">'+esc(new Date(a.earned).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))+(a.retired?' · Retired, yours to keep':'')+'</small></li>').join('')+'</ul>':uiState('empty','No recorded awards yet. Explore at your own pace.'))+
      '<a class="btn ghost wide" href="#/achievements">View achievements</a>')+
    (prestige?.ranks?.length?section('personal-prestige','Prestige','<p>'+n(prestige.total)+' earned ranks across '+n(prestige.ranks.length)+' topics. Prestige reflects completed question cycles, not recall.</p><ul class="personal-prestige">'+prestige.ranks.map(r=>'<li>'+prestigeEmblem(r.id,r.rank)+'<span><b>'+esc(r.name)+'</b><small>Prestige '+n(r.rank)+' · '+esc(prestigeName(r.rank))+'</small></span></li>').join('')+'</ul><p class="muted small">Your earned ranks are unchanged. Manage emblems from the Prestige collection on Home.</p>'):'')+
    '<details class="result-details personal-score"><summary>Personal score history</summary><dl class="personal-metrics">'+metric('Completed scored rounds',n(score.rounds))+metric('Answers in those rounds',n(score.answered))+metric('Correct in those rounds',pct)+metric('Lifetime scored points',n(score.points))+'</dl><p class="muted small">Completed category and daily rounds only; excludes Practice, knowledge review and Duels. Scores are historical personal records, not a team ranking.</p></details>'+
    '<p class="muted small">There is no required target, deadline or comparison with other engineers.</p>');
}

/* ---------- The review ---------- */
let LAST = null;
async function review() {
  stopClock();
  const account=ACCOUNT,active=beginView();
  show('<h1>Review</h1>'+uiState('loading','Loading your latest completed round…'));
  try {
    const [kept,me]=await Promise.all([api('/rounds/last'),api('/auth/me')]);
    if(!active())return;
    if(!me.ok || me.id!==account.id)throw new Error('Your session changed. Reopen Review.');
    account.features=me.features;
    if(!kept.done){show('<h1>Review</h1><p class="muted">Finish a round to review your answers.</p><a class="btn ghost" href="#/">Back to topics</a>');return;}
    LAST={...kept.done,reviewRound:kept.round};
  }catch(e){if(active())retryView('Review',e);return;}
  const f=LAST,stats=reviewStats(f);
  const filters=[['all','All',stats.rows.length],['incorrect','Incorrect',stats.incorrect],['uncertain','Not sure',stats.uncertain]];
  show('<a class="review-back" href="#/">‹ RootTrainer</a><h1>Review</h1><p class="sub">Latest completed round · '+esc(f.right)+' of '+esc(f.of)+' correct. Incorrect and uncertain answers can overlap.</p>'+
    '<div class="review-filters" role="group" aria-label="Filter answers">'+filters.map(([id,label,n])=>'<button type="button" class="btn ghost" data-review-filter="'+id+'" aria-pressed="'+(id==='all')+'">'+esc(label)+' ('+n+')</button>').join('')+'</div>'+
    '<p class="muted small" id="review-count" role="status"></p><p id="review-empty" class="muted" hidden>No answers match this filter.</p>'+
    '<ol class="rv">'+stats.rows.map((x,i)=>'<li class="'+(x.correct?'y':'n')+'" data-review-index="'+i+'"><div class="review-item-meta"><span>Question '+(i+1)+'</span><b>'+(x.correct?'Correct':'Incorrect')+'</b>'+(x.guess===true?'<span class="gtag">Not sure</span>':'')+'</div>'+
      '<p class="q">'+esc(x.q)+'</p>'+
      (typeof x.version==='string'&&x.version.trim()?'<p class="review-version">Original version: '+esc(x.version)+'</p>':'')+
      (typeof x.code==='string'&&x.code.length?codeBlock(x.code):'')+
      (x.correct ? '<p class="a">✓ <b>'+esc(x.answer)+'</b></p>' : '<p class="a">Your answer: '+(x.picked===null?'<span>No answer</span>':'<span>'+esc(x.picked)+'</span>')+'</p><p class="a">Correct answer: <b>'+esc(x.answer)+'</b></p>')+
      (x.explain?'<h3 class="review-explanation">Explanation</h3><p class="why">'+esc(x.explain)+'</p>':'')+
      '<div class="tools">'+(x.source?'<a href="'+esc(x.source)+'" target="_blank" rel="noopener">Source ›</a>':'<span></span>')+
      (x.id?'<button class="link" data-rep="'+i+'">⚑ Report</button>':'')+'</div></li>').join('')+'</ol>'+
      reviewPracticeHtml(f,stats)+'<div class="row-btns"><a class="btn ghost wide" href="#/">Done</a></div>');
  const selectFilter=id=>{
    let count=0;
    app.querySelectorAll('[data-review-index]').forEach(li=>{
      const x=stats.rows[Number(li.dataset.reviewIndex)];
      const visible=id==='all'||(id==='incorrect'&&x.correct===false)||(id==='uncertain'&&x.guess===true);
      li.hidden=!visible;if(visible)count++;
    });
    app.querySelectorAll('[data-review-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.reviewFilter===id)));
    app.querySelector('#review-count').textContent='Showing '+count+' of '+stats.rows.length+' saved answers';
    app.querySelector('#review-empty').hidden=count!==0;
  };
  app.querySelectorAll('[data-review-filter]').forEach(b=>b.onclick=()=>selectFilter(b.dataset.reviewFilter));
  selectFilter('all');
  app.querySelectorAll('[data-rep]').forEach(b=>b.onclick=()=>{const x=stats.rows[Number(b.dataset.rep)];reportSheet(x.id,x.q);});
  wireReviewPractice(f);
}

/* ---------- Reports ---------- */
const REASONS = { wrong: 'The answer is wrong', unclear: 'The question is unclear', outdated: 'It’s out of date', link: 'The source link is broken or doesn’t back it up', other: 'Something else' };
function reportSheet(id, text) {
  const sheet = openSheet('<h3>⚑ Report this question</h3><p class="muted" style="font-size:14px">“' + esc(text) + '”</p>' +
    '<div class="reasons" role="radiogroup" aria-label="What’s wrong?">' + Object.entries(REASONS).map(([k, v]) => '<label><input type="radio" name="why" value="' + k + '">' + esc(v) + '</label>').join('') + '</div>' +
    '<label for="note" class="muted" style="font-size:14px">Anything to add? (optional)</label><textarea id="note" maxlength="300" placeholder="e.g. This flag changed in ansible-core 2.16"></textarea><p class="muted small">Do not include credentials, customer data or confidential information. Use synthetic examples.</p>' +
    '<div class="row-btns"><button class="btn" id="send" disabled>Send report</button><button class="btn ghost" id="cancel">Cancel</button></div>', 'Report this question');
  const send = sheet.querySelector('#send');
  sheet.querySelectorAll('input[name=why]').forEach(r => r.onchange = () => { send.disabled = false; });
  sheet.querySelector('#cancel').onclick = closeSheet;
  send.onclick = async () => {
    const reason = (sheet.querySelector('input[name=why]:checked') || {}).value;
    send.disabled = true;
    const active = viewGuard();
    try {
      const out = await api('/questions/' + encodeURIComponent(id) + '/report', 'POST', { reason, note: sheet.querySelector('#note').value });
      if (active() && sheet.isConnected) { closeSheet();if(!out.already)sound('save');toast(out.already ? 'You’ve already reported this one. Thanks!' : 'Thanks! Reported for a look.'); }
    } catch (e) { if (active() && sheet.isConnected) { toast(e.message); send.disabled = false; } }
  };
}
/* Reported questions are reviewed by the moderator in the Admin app (1 Dec 2026): the queue carries answers. */

/* ---------- Leaderboards ---------- */
/* Weekly Encounters: original pixel-grid sprites, inline JRPG dialogue; never a blocking modal. */
const ENCOUNTER_MONSTERS=Object.freeze({
  "kernel-golem": {
    "id": "kernel-golem",
    "name": "The Kernel Golem",
    "theme": "Linux administration",
    "personality": "Stoic, impossibly stubborn",
    "description": "A walking mountain of ancient stone and emerald circuitry. Its living kernel powers layers of runic armor.",
    "lines": [
      "The system stands. Prove what you know.",
      "You have found the cracks in my defenses.",
      "My core… is destabilizing.",
      "The kernel yields. You worked as one.",
      "I endure. Another challenge awaits."
    ],
    "cat": false
  },
  "packet-wraith": {
    "id": "packet-wraith",
    "name": "The Packet Wraith",
    "theme": "Networking and DNS",
    "personality": "Elusive, sarcastic",
    "description": "A storm-born specter with lightning wings and a body woven from electric-blue routes and spectral packets.",
    "lines": [
      "Your packets must pass through me.",
      "Your signals pierce the fog.",
      "My routes are collapsing.",
      "Connection established. You prevailed.",
      "The network awaits another attempt."
    ],
    "cat": false
  },
  "automation-hydra": {
    "id": "automation-hydra",
    "name": "The Automation Hydra",
    "theme": "Automation and Ansible",
    "personality": "Meticulous, pedantic",
    "description": "Three molten mechanical heads share an immense clockwork body, each executing a different contingency plan.",
    "lines": [
      "Every task is a trial. Begin.",
      "Your solutions dismantle my routines.",
      "My final task is failing.",
      "All tasks complete. The hydra is defeated.",
      "I remain online. Another week, another trial."
    ],
    "cat": false
  },
  "incident-devourer": {
    "id": "incident-devourer",
    "name": "The Incident Devourer",
    "theme": "Incident response",
    "personality": "Theatrical, chaotic",
    "description": "A ravenous violet breach wrapped in chains and broken clocks, swallowing time until a crisis is resolved.",
    "lines": [
      "Chaos approaches. Bring your knowledge.",
      "Your evidence weakens the chaos.",
      "The incident is nearly contained.",
      "Incident resolved. Your team stands together.",
      "The chaos fades, but I shall return."
    ],
    "cat": false
  },
  "root-revenant": {
    "id": "root-revenant",
    "name": "The Root Revenant",
    "theme": "Permissions and security",
    "personality": "Regal, imperious",
    "description": "An undead sovereign draped in scarlet velvet, wielding an ancient golden key and the authority of a lost system.",
    "lines": [
      "Kneel before the keeper of root.",
      "You have challenged my privileges.",
      "My authority is slipping away.",
      "I relinquish the master key. Well earned.",
      "My permissions remain. Return when you are ready."
    ],
    "cat": false
  },
  "cache-mimic": {
    "id": "cache-mimic",
    "name": "The Cache Mimic",
    "theme": "Caching and storage",
    "personality": "Greedy, mischievous",
    "description": "A gilded treasure chest with spider legs and a cavernous jaw, forever hoarding stale entries and shiny objects.",
    "lines": [
      "Come closer. I have exactly what you need.",
      "That entry should not have expired!",
      "My hoard is running low.",
      "Fine! Take a treasure. Leave the chest.",
      "I shall keep your reward cached for next time."
    ],
    "cat": false
  },
  "bastion-behemoth": {
    "id": "bastion-behemoth",
    "name": "The Bastion Behemoth",
    "theme": "Firewalls and infrastructure",
    "personality": "Militaristic, honorable",
    "description": "An armored siege tortoise carrying an entire citadel, its molten furnace glowing beneath layered stone walls.",
    "lines": [
      "No passage through these gates.",
      "You have breached the outer walls.",
      "The inner keep is under siege.",
      "The gates are open. Your resolve is proven.",
      "The fortress endures another week."
    ],
    "cat": false
  },
  "log-lich": {
    "id": "log-lich",
    "name": "The Log Lich",
    "theme": "Logs and observability",
    "personality": "Scholarly, ominous",
    "description": "A spectral archivist surrounded by glowing records and scrolls, preserving every forgotten event in its forbidden tome.",
    "lines": [
      "Every event has been recorded. Begin.",
      "You have deciphered the first entries.",
      "The final record approaches.",
      "The evidence is conclusive. You prevailed.",
      "The archive is not yet complete."
    ],
    "cat": false
  },
  "deadlock-twins": {
    "id": "deadlock-twins",
    "name": "The Deadlock Twins",
    "theme": "Concurrency and troubleshooting",
    "personality": "Bickering, synchronized",
    "description": "Ice and flame knights bound by unbreakable chains, each waiting on a resource the other refuses to release.",
    "lines": [
      "Ice: After you. Flame: No, after YOU.",
      "One of our chains has broken!",
      "We cannot keep waiting like this.",
      "Fine. We agree: you win.",
      "We are still waiting. Naturally."
    ],
    "cat": false
  },
  "null-sovereign": {
    "id": "null-sovereign",
    "name": "The Null Sovereign",
    "theme": "Debugging and recovery",
    "personality": "Ancient, cryptic",
    "description": "A cosmic dragon crowned in silver thorns, holding an impossibly dark singularity at its chest.",
    "lines": [
      "From the void comes the final question.",
      "Your answers illuminate the void.",
      "The singularity is collapsing.",
      "Something has prevailed over nothing.",
      "The void persists. I shall return."
    ],
    "cat": false
  },
  "purrminator": {
    "id": "purrminator",
    "name": "The Purrminator",
    "theme": "A well-earned break",
    "personality": "Adorable, completely unbothered",
    "description": "A little tabby with a bell, a very comfortable scarf, and absolutely no understanding of why it is a boss.",
    "lines": [
      "Mrrp. Is this keyboard warm?",
      "Prrr… excellent chin scratches.",
      "I am becoming dangerously sleepy.",
      "Purrrrr. You have earned a treat. I am taking a nap.",
      "I was napping. We can play again next week."
    ],
    "cat": true
  }
});
/* Personal enchantments: never alter competitive scores or first-answer accuracy. */
const RELIC_UI={
 'kernel-heart':{name:'Heart of the Kernel',ability:'Gain +1 personal enchanted point on a missed question.',button:'Arm +1 on miss',icon:'gem',rarity:'Epic'},
 'kernel-crown':{name:'Crown of the Corrupted Kernel',ability:'Automatically preserve an enchanted combo on a miss.',icon:'crown',rarity:'Legendary'},
 'wraith-compass':{name:'Compass of the Lost Packet',ability:'Remove one incorrect option before answering.',button:'Eliminate one answer',icon:'compass',rarity:'Epic'},
 'wraith-lantern':{name:'Lantern of the Last Hop',ability:'Add 15 seconds to the current bonus window, never a deadline.',button:'Extend bonus +15s',icon:'lantern',rarity:'Legendary'},
 'hydra-grimoire':{name:'Grimoire of Many Tasks',ability:'Retry once before the answer is revealed; the first miss still counts.',button:'Arm one retry',icon:'book',rarity:'Epic'},
 'hydra-staff':{name:'Staff of the Three Handlers',ability:'Double eligible encounter damage on a correct answer. An active boss and a question not already credited this week are needed; otherwise the charge may have no damage effect.',button:'Arm double damage',icon:'staff',rarity:'Legendary'},
 'devourer-hourglass':{name:'Hourglass of Containment',ability:'Automatically protect a daily streak across one missed Eastern day. No missed day is counted as played.',icon:'hourglass',rarity:'Epic'},
 'devourer-seal':{name:'Seal of the Final Resolution',ability:'Pledge one personal charge to protect an active team victory streak if this week’s monster survives. Refunded after victory.',icon:'seal',rarity:'Legendary'}
};
function questionRelicsHtml(q){
 const available=(q.relics||[]).filter(r=>r.charges>0&&RELIC_UI[r.id]?.button);
 if(q.retry)return '<p class="note relic-question-note" role="status">Grimoire retry: choose another answer. Your first answer remains a recorded miss.</p>';
 const armed=q.armed?RELIC_UI[q.armed]:null;
 if(!available.length&&!armed)return '';
 return '<details class="question-relics"'+(armed?' open':'')+'><summary>✦ '+(armed?esc(armed.name)+' ready':'Use a relic (optional)')+'</summary>'+
 (armed?'<p class="muted small">'+esc(armed.ability)+'</p>':available.map(r=>'<button class="btn ghost small" type="button" data-question-relic="'+esc(r.id)+'">'+esc(RELIC_UI[r.id].button)+' · '+Number(r.charges)+' left</button>').join('')+'<p class="muted small">One manual relic per question. Heart, Grimoire and Staff consume a charge only when their effect triggers.</p>')+'</details>';
}
async function activateQuestionRelic(item){
 if(!R?.question?.enchanted||R.result||R.pendingAnswer||pendingRoundAction())return;
 const round=R,active=viewGuard(),action=beginRoundAction();if(!action)return;
 app.querySelectorAll('[data-question-relic],.ans,#check,input[name=confidence]').forEach(b=>b.disabled=true);
 try{
  const out=await api('/rounds/'+round.round+'/relic','POST',{item,n:round.question.n});
  if(ACCOUNT!==action.account||R!==round)return;
  if(!out.question)throw Error('Could not confirm relic use.');
  round.question=arrived(out.question);if(round.pick===round.question.eliminated)round.pick=null;
  LASTSEC=null;if(active()){sound('relic-arm','relic:'+round.round+':'+round.question.n+':'+item);render();}
 }catch(e){if(active()){toast(e.message);R=null;finishRoundAction(action);await play();}else if(R===round)R=null;}
 finally{finishRoundAction(action);}
}
async function relicsView(){
 stopClock();const account=ACCOUNT,active=beginView();
 show('<a href="#/account">‹ Account</a><h1>Relics &amp; Enchantments</h1>'+uiState('loading','Loading your relics…'));
 try{
  const inventory=await api('/relics');if(!active())return;
  const rows=[...(inventory.items||[]),...(inventory.seal?[inventory.seal]:[])];
  const row=r=>{
   const d=RELIC_UI[r.id];if(!d)return '';
   return '<section class="relic-inventory-item">'+relicArt(d)+'<div><h2>'+esc(d.name)+'</h2><p class="relic-rarity '+d.rarity.toLowerCase()+'">'+esc(d.rarity)+' · '+Number(r.charges)+' / '+Number(r.cap)+' charges</p><p>'+esc(d.ability)+'</p>'+
    (['kernel-crown','devourer-hourglass'].includes(r.id)?'<label class="feature-choice"><input type="checkbox" data-equip-relic="'+esc(r.id)+'"'+(r.equipped?' checked':'')+'><span>Automatic protection</span></label>':'')+
    (r.id==='devourer-seal'?(inventory.shield?.yours?'<button class="btn ghost small" data-seal="disarm">Withdraw my pledge</button>':inventory.shield?'<p class="muted small">The team already has a pledged Seal.</p>':'<button class="btn ghost small" data-seal="arm"'+(!inventory.canShield||!r.charges?' disabled':'')+'>Pledge this week</button>'):'')+'</div></section>';
  };
  show('<a href="#/account">‹ Account</a><h1>Relics &amp; Enchantments</h1><p class="muted small">Your own charges, earned through team victories. Spending a charge never removes the collectible. Maximum three charges per item.</p>'+
   (inventory.shield?'<p class="note">Team Seal pledged for '+esc(inventory.shield.week)+'.</p>':'')+
   (rows.length?rows.map(row).join(''):'<p class="note">Defeat a weekly monster to unlock your first relic.</p>')+
   (canLearn('practice')&&rows.some(x=>RELIC_UI[x.id]?.button||x.id==='kernel-crown')?'<section class="acct-sec"><h2>Enchanted round</h2><p class="muted">A solo mixed-topic round with optional speed bonuses and relic abilities. Not ranked; first-answer learning records remain accurate.</p><button class="btn wide" id="start-enchanted">Start enchanted round</button></section>':'')+
   '<p id="relic-status" role="status" class="muted small"></p><a href="#/leaderboard" class="btn ghost wide">Weekly Encounter</a>');
  const status=app.querySelector('#relic-status');
  const mutate=async body=>{app.querySelectorAll('[data-equip-relic],[data-seal],#start-enchanted').forEach(b=>b.disabled=true);try{await api('/relics','POST',body);if(active()){sound(body.action==='arm'?'protect':'save');relicsView();}}catch(e){if(active()){sound('error');status.textContent=e.message;app.querySelectorAll('[data-equip-relic],[data-seal],#start-enchanted').forEach(b=>b.disabled=false);}}};
  app.querySelectorAll('[data-equip-relic]').forEach(b=>b.onchange=()=>mutate({action:'equip',id:b.dataset.equipRelic,enabled:b.checked}));
  app.querySelectorAll('[data-seal]').forEach(b=>b.onclick=()=>mutate({action:b.dataset.seal}));
  const startButton=app.querySelector('#start-enchanted');if(startButton)startButton.onclick=e=>start('practice',e.currentTarget,'mixed',undefined,'all',undefined,true);
 }catch(e){if(active())retryView('Relics & Enchantments',e);}
}

let ENCOUNTER_LAST=null;
function encounterCharacter(id,generation=0){
 const base=ENCOUNTER_MONSTERS[id];if(!base)return null;
 if(!generation)return base;
 if(base.cat)return {...base,evolved:true,generation};
 const prefix=generation>=3?'Ascendant':generation===2?'Empowered':'Corrupted';
 return {...base,name:'The '+prefix+' '+base.name.replace(/^The /,''),evolved:true,generation};
}
const RELIC_PIXELS={
 gem:['..3333..','.322223.','32244223','32444423','.322223.','..3223..','...33...','...3....'],
 crown:['3......3','33.33.33','32322323','32422423','32222223','.333333.','........','........'],
 compass:['..3333..','.322223.','32244223','32244223','32422223','34222223','.322223.','..3333..'],
 lantern:['...33...','..3333..','..3443..','.334433.','.344443.','.344443.','.333333.','..3333..'],
 book:['333.333.','32233223','32433423','32233223','32233223','32233223','33333333','...33...'],
 staff:['....333.','...34443','...34443','....333.','...33...','..33....','.33.....','33......'],
 hourglass:['33333333','.344443.','..3443..','...33...','...33...','..3443..','.344443.','33333333'],
 seal:['..3333..','.322223.','32444423','32433423','32433423','32444423','.322223.','..3333..']
};
function relicArt(item){
 const rows=RELIC_PIXELS[item.icon]||RELIC_PIXELS.gem,colors=item.rarity==='Legendary'?['','#69430f','#bc8940','#e1c16e','#fff1b0']:['','#35294d','#7650a4','#b08cde','#f0d9ff'];
 return '<svg class="relic-art" viewBox="0 0 8 8" aria-hidden="true" shape-rendering="crispEdges">'+rows.map((row,y)=>[...row].map((v,x)=>v==='.'?'':'<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+colors[Number(v)]+'"/>').join('')).join('')+'</svg>';
}
function relicTile(item,drop=false){
 return '<div class="relic-tile'+(drop?' relic-drop':'')+'">'+relicArt(item)+'<div><span class="muted small">'+(drop?'MAGIC ITEM ACQUIRED':'')+'</span><b>'+esc(item.name)+'</b><span class="relic-rarity '+(item.rarity==='Legendary'?'legendary':'epic')+'">'+esc(item.rarity)+' · '+esc(item.kind)+(item.count?' · ×'+esc(item.count):'')+'</span><p class="muted small">'+esc(item.lore)+'</p></div></div>';
}
function encounterRewardsHtml(rewards){
 if(!rewards)return '';
 return '<div class="encounter-rewards">'+(rewards.protectedWeek?'<p class="muted small">Seal protected the streak for '+esc(rewards.protectedWeek)+'.</p>':'')+'<div class="encounter-streak"><span>Victory streak <b>'+Number(rewards.streak||0)+'</b></span><span>Best streak <b>'+Number(rewards.bestStreak||0)+'</b></span><span>Victories <b>'+Number(rewards.wins||0)+'</b></span></div>'+
  (rewards.drop?relicTile(rewards.drop,true)+(rewards.redemption?'<p class="encounter-award">🏆 Redemption trophy earned</p>':'')+(rewards.perfectMonth?'<p class="encounter-award">🏆 Perfect month trophy earned</p>':''):'')+
  '<details class="encounter-loot"><summary>Magic item collection</summary><a class="btn ghost wide" href="#/relics">My relics &amp; enchantments</a><p class="muted small">Shared collection. Personal charges and abilities are separate from ranked scores.</p>'+(rewards.loot?.length?rewards.loot.map(x=>relicTile(x)).join(''):'<p class="muted small">Defeat your first monster to earn a magic item.</p>')+'<p class="muted small">Redemption trophies: '+Number(rewards.redemptions||0)+' · Perfect months: '+Number(rewards.perfectMonths||0)+'</p></details></div>';
}

function encounterSprite(monster,state,hit,lazy=false){
 return '<img class="encounter-sprite encounter-'+state+(monster.evolved?' encounter-evolved':'')+(monster.cat?' encounter-cat':'')+(hit?' encounter-hit':'')+'" src="/assets/monsters/'+esc(monster.id)+'.webp" alt="'+esc(monster.name)+'" decoding="async"'+(lazy?' loading="lazy"':'')+'>';
}
function encounterDialog(monster,line){
 return '<div class="encounter-dialog" role="group" aria-label="'+esc(monster.name)+' dialogue"><span class="encounter-speaker">'+esc(monster.name)+'</span><p>'+esc(line)+'</p></div>';
}
// A confirmed damage receipt updates the same observation baseline used by the Team view.
function battleCue(b){
 if(!b||!ENCOUNTER_MONSTERS[b.monster]||!['hit','enraged','victory'].includes(b.kind)||!(b.damage>0))return null;
 const key=ACCOUNT?.id+':'+b.week,state=b.hp===0?'defeated':b.hp<=b.maxHp/4?'enraged':b.hp<b.maxHp*.75?'damaged':'idle';
 ENCOUNTER_LAST={key,damage:b.yourDamage,hp:b.hp,state,monster:b.monster};
 return b.kind==='victory'?(ENCOUNTER_MONSTERS[b.monster].cat?'cat-nap':'boss-victory'):b.kind==='enraged'?'battle-enraged':'battle-correct';
}
function encounterHtml(encounter,unavailable=false){
 if(!encounter?.enabled)return unavailable?'<section class="encounter-card"><h2>Weekly Encounter</h2><p class="muted small">Encounter unavailable. Your learning progress is safe; reopen this page to try again.</p></section>':ACCOUNT?.developer?'<a class="ref-entry monster-portal-link" href="#/account/monsters"><span aria-hidden="true">🐉</span><span><b>Monster Portal</b><small>Weekly Encounters are off for this team. Manage monster settings.</small></span><span aria-hidden="true">›</span></a>':'';
 const monster=encounterCharacter(encounter.monster,encounter.generation);if(!monster)return '<section class="encounter-card"><h2>Weekly Encounter</h2><p class="muted small">Unknown monster. Refresh to load the updated bestiary.</p></section>';
 const ratio=Math.max(0,Math.min(1,encounter.hp/encounter.maxHp)),state=encounter.status==='defeated'?'defeated':ratio<=.25?'enraged':ratio<.75?'damaged':'idle';
 const key=ACCOUNT?.id+':'+encounter.week,hit=ENCOUNTER_LAST?.key===key&&encounter.yourDamage>ENCOUNTER_LAST.damage&&state!=='defeated';
 const previousEncounter=ENCOUNTER_LAST;
 ENCOUNTER_LAST={key,damage:encounter.yourDamage,hp:encounter.hp,state,monster:monster.id};
 // Only newly observed transitions, not historical results or passive first loads.
 if(previousEncounter?.key===key&&previousEncounter.monster===monster.id){
   if(previousEncounter.hp>0&&encounter.hp===0)sound(monster.cat?'cat-nap':'boss-victory','victory:'+key);
   else if(hit)sound(state==='enraged'&&previousEncounter.state!=='enraged'?'boss-enraged':'boss-hit','hit:'+key+':'+encounter.yourDamage);
 }
 const line=monster.lines[state==='defeated'?3:state==='enraged'?2:state==='damaged'||hit?1:0]+(encounter.rewards?.drop?' Take '+encounter.rewards.drop.name+'. You have earned it.':state==='idle'&&monster.evolved&&!monster.cat?' I have returned with new defenses.':''),number=v=>Number(v||0).toLocaleString();
 return '<section class="encounter-card" aria-labelledby="encounter-title"><div class="encounter-heading"><h2 id="encounter-title">Weekly Encounter</h2><span class="muted small">'+(monster.evolved?'Rematch · ':'')+'Resets Monday · Eastern</span></div>'+(ACCOUNT?.developer?'<a class="muted small" href="#/account/monsters">Monster Portal · developer settings</a>':'')+'<div class="encounter-arena">'+encounterSprite(monster,state,hit)+'</div>'+encounterDialog(monster,line)+'<div class="encounter-hp-label"><b>'+ (state==='defeated'?(monster.cat?'Nap achieved':'Defeated'):'Remaining health')+'</b><span>'+number(encounter.hp)+' / '+number(encounter.maxHp)+' HP</span></div><div class="encounter-hp" role="progressbar" aria-label="Monster health" aria-valuemin="0" aria-valuemax="'+Number(encounter.maxHp)+'" aria-valuenow="'+Number(encounter.hp)+'"><i style="width:'+Math.round(ratio*100)+'%"></i></div><div class="encounter-totals"><span>Team damage <b>'+number(encounter.maxHp-encounter.hp)+'</b></span><span>Your damage <b>'+number(encounter.yourDamage)+'</b></span></div><p class="muted small">'+(state==='defeated'?'🏆 Your team earned this week’s trophy. Keep learning at your own pace.':'Correct answers and completed lessons help defeat this monster. No speed bonuses, penalties or damage rankings.')+'</p>'+encounterRewardsHtml(encounter.rewards)+'<details class="encounter-history"><summary>Encounter Chronicle</summary>'+(encounter.history.length?'<ul>'+encounter.history.map(r=>{const m=encounterCharacter(r.monster,r.generation),item=encounter.rewards?.loot?.find(x=>x.id===r.dropId);return '<li><span aria-hidden="true">'+(r.status==='defeated'?'🏆':'◇')+'</span> <b>'+esc(m?.name||'Encounter')+'</b> <span class="muted small">'+esc(r.week)+' · '+(r.status==='defeated'?'Defeated':'Survived')+'</span>'+(item?'<span class="muted small">✦ '+esc(item.name)+'</span>':'')+'</li>';}).join('')+'</ul>'+(encounter.history[0].status==='survived'&&ENCOUNTER_MONSTERS[encounter.history[0].monster]?encounterDialog(encounterCharacter(encounter.history[0].monster,encounter.history[0].generation),ENCOUNTER_MONSTERS[encounter.history[0].monster].lines[4]):''):'<p class="muted small">Your first encounter is in progress.</p>')+'</details></section>';
}

/* Monster Intrusions: only safe, completed browsing views. Never overlay controls. */
let INTRUSION_NAV=0,INTRUSION_TRIED=-1,INTRUSION_INTERACTION=0,INTRUSION=null,INTRUSION_PREF=null,INTRUSION_PREF_ACCOUNT=null;
function intrusionContext(hash){
 if(hash===''||hash==='#'||hash==='#/')return 'home';
 if(hash==='#/reference')return 'reference';
 if(hash==='#/playbooks')return 'playbooks';
 if(hash==='#/progress')return 'progress';
 if(hash==='#/achievements')return 'achievements';
 if(/^#\/topic\/[a-z0-9-]+$/.test(hash))return 'topic';
 return null;
}
function dismissIntrusion(){
 if(!INTRUSION)return;
 const {el,timer}=INTRUSION;INTRUSION=null;clearTimeout(timer);const focused=el.contains(document.activeElement);el.remove();if(focused){const heading=app.querySelector('main h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}
}
function intrusionSafe(){
 const main=app.querySelector('main'),focus=document.activeElement;
 return AUTH_STATE==='ready'&&ACCOUNT?.encounters===true&&document.visibilityState==='visible'&&!SHEET&&main&&app.querySelector('.bottomnav')&&!main.querySelector('.sk,[data-ui-state=loading],.note.err,[role=alert]')&&!focus?.closest?.('input,textarea,select,[contenteditable=true]')&&!main.querySelector('.playbar,.pb-detail,.lesson-body')&&!!intrusionContext(location.hash);
}
function considerIntrusion(){
 if(!intrusionSafe()||INTRUSION_TRIED===INTRUSION_NAV)return;
 const account=ACCOUNT,nav=INTRUSION_NAV,context=intrusionContext(location.hash),hash=location.hash,active=viewGuard(),interaction=INTRUSION_INTERACTION;
 INTRUSION_TRIED=nav;
 if(INTRUSION_PREF_ACCOUNT!==account){INTRUSION_PREF_ACCOUNT=account;INTRUSION_PREF=null;}
 if(INTRUSION_PREF===false||Math.random()>=.05)return;
 // Claim only on a randomly selected safe page transition, not per render or poll.
 api('/encounters/intrusion','POST',{context}).then(out=>{
   if(!active()||ACCOUNT!==account||nav!==INTRUSION_NAV||interaction!==INTRUSION_INTERACTION||hash!==location.hash||INTRUSION_PREF===false||!intrusionSafe()||!out.intrusion)return;
   const taunt=out.intrusion,monster=encounterCharacter(taunt.monster,taunt.generation);
   if(!monster||typeof taunt.line!=='string'||!['idle','damaged','enraged','defeated'].includes(taunt.state))return;
   dismissIntrusion();
   const el=document.createElement('aside');el.className='monster-intrusion';el.setAttribute('aria-label','Weekly monster');
   el.innerHTML='<div class="intrusion-art" aria-hidden="true">'+encounterSprite(monster,taunt.state,false)+'</div>'+encounterDialog(monster,taunt.line)+'<button class="intrusion-close" type="button" aria-label="Dismiss monster">×</button>';
   // A reserved-flow card below the header, never a fixed overlay. No focus stealing.
   el.querySelector('.encounter-dialog').setAttribute('aria-live','polite');
   const main=app.querySelector('main');main.insertBefore(el,main.firstChild);
   sound('cry-'+monster.id,'intrusion:'+account.id+':'+taunt.week+':'+taunt.id);
   el.querySelector('button').onclick=()=>{sound('back');dismissIntrusion();};
   INTRUSION={el,timer:setTimeout(()=>{if(INTRUSION?.el===el)dismissIntrusion();},8000)};
   el.addEventListener('focusin',()=>{if(INTRUSION?.el===el)clearTimeout(INTRUSION.timer);});
   el.addEventListener('focusout',()=>{if(INTRUSION?.el===el){clearTimeout(INTRUSION.timer);INTRUSION.timer=setTimeout(dismissIntrusion,8000);}});
 }).catch(()=>{}); // Decorative speech must never block a learning page.
}
function intrusionPreferenceHtml(){
 return '<section class="acct-sec" id="monster-intrusion-settings" hidden><h2>Monster dialogue</h2><label class="haptic-choice"><input type="checkbox" id="monster-intrusions" disabled><span>Allow occasional monster taunts</span></label><p class="muted small">Rare, dismissible dialogue while browsing. This does not affect encounter damage, rewards or participation. Saved to your account.</p><p id="intrusion-preference-status" class="muted small" role="status"></p></section>';
}
function wireIntrusionPreference(account,active){
 const section=app.querySelector('#monster-intrusion-settings'),input=app.querySelector('#monster-intrusions'),status=app.querySelector('#intrusion-preference-status');
 if(!section||!input||!status)return;
 section.hidden=false;input.disabled=true;
 const read=async()=>{
  try{const out=await api('/encounters/intrusion/preference');if(!active())return;if(typeof out.enabled!=='boolean')throw Error('Preference unavailable.');INTRUSION_PREF_ACCOUNT=account;INTRUSION_PREF=out.enabled;input.checked=out.enabled;input.disabled=false;status.textContent='';}
  catch{if(active())status.textContent='Could not load your preference. Reopen Account to retry.';}
 };
 input.onchange=async()=>{
  const wanted=input.checked;input.disabled=true;if(!wanted){INTRUSION_PREF_ACCOUNT=account;INTRUSION_PREF=false;dismissIntrusion();}
  try{const out=await api('/encounters/intrusion/preference','POST',{enabled:wanted});if(!active())return;INTRUSION_PREF_ACCOUNT=account;INTRUSION_PREF=out.enabled;input.checked=out.enabled;status.textContent='Preference saved.';sound('save');input.disabled=false;}
  catch{if(active()){status.textContent='Could not verify the saved preference. Checking again…';await read();}}
 };
 read();
}
for(const event of ['pointerdown','keydown','wheel','touchmove'])document.addEventListener(event,()=>{INTRUSION_INTERACTION++;},{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible'){INTRUSION_INTERACTION++;dismissIntrusion();}});
document.addEventListener('focusin',e=>{if(e.target?.closest?.('input,textarea,select,[contenteditable=true]'))dismissIntrusion();});

let BOARD_TAB = 'today', BOARD_CAT = 'mixed';
async function boardsView(restoreTab=false,restoreCategory=false) {
  stopClock();
  show('<a href="#/" style="display:inline-block;margin-top:14px">‹ RootTrainer</a><h1>Leaderboards</h1>'+uiState('loading','Loading…'));
  const account=ACCOUNT, active=beginView();
  let b;
  // Do not advertise other players' emblems to a viewer who has not discovered Prestige.
  let viewerUnlocked=false;
  try {
    const [boards, viewer] = await Promise.all([api('/boards'), api('/me').catch(()=>null)]);
    if (!active()) return;
    b=boards; viewerUnlocked=competition()==='competitive' && hasPrestiged(viewer?.prestige);
    if (b.competitionMode !== competition()) { show('<h1>Team Progress</h1><p class="note">Team policy changed. Reopen this page to refresh.</p><a class="btn ghost" href="#/">Back to topics</a>'); return; }
    if (competition()==='collaborative') {
      const tile = (label,value) => '<div class="tile"><div class="h">'+label+'</div><div class="v">'+esc(Number(value || 0).toLocaleString())+'</div></div>';
      show('<a href="#/">‹ RootTrainer</a><h1>Team Progress</h1><p class="muted">Learn together at your own pace. Participation is voluntary. Your learning activity and scores are private, not employee performance measures.</p>'+
        encounterHtml(b.encounter,b.encounterUnavailable)+'<h2>Your progress</h2>'+ (viewer ? '<div class="tiles team-progress-tiles">'+tile('Questions answered',viewer.answered)+tile('Rounds completed',viewer.rounds)+tile('Topics explored',Object.entries(viewer.coverage||{}).filter(([id,c])=>id!=='mixed'&&c.seen>0).length)+'</div>' : '<p class="note">Your progress is unavailable. Reopen this page to try again.</p>')+
        '<p class="muted small">Only you can see these totals. '+(b.encounter?.enabled?'Only shared monster health and encounter history are published; no individual damage rankings.':'Shared activity counts are not published, even for large teams.')+'</p>'+
        '<h2>Learn at your own pace</h2><a class="btn ghost wide" href="#/">Explore topics</a>'+
        (canLearn('reference') ? '<a class="btn ghost wide" href="#/reference">Quick Reference</a>' : '')+
        '<a class="btn ghost wide" href="#/achievements">Your achievements</a>'+
        '<p class="muted small">Optional direct duels share results with the two participants, not the team.</p>');
      return;
    }
    if (!CATS) {
      const cats = await api('/categories');
      if (!active()) return;
      CATS = Object.fromEntries(cats.categories.map(c => [c.id, c]));
    }
  }
  catch (e) { if (!active()) return; retryView(boardLabel(), e); return; }
  const draw = (focusTab=false,focusCategory=false) => {
    if (!active()) return;
    const friendly=competition()==='friendly';
    const tabs = [['today', '☀️', 'Today'], ['week', '📅', 'Week'], ['overall', '🏆', 'Overall'], ['cats', '🎲', 'Topics'], ['ach', '🏅', 'Awards']].filter(([k])=>!friendly||k==='today'||k==='week');
    if (!tabs.some(([k])=>k===BOARD_TAB)) BOARD_TAB='today';
    let body = '';
    if (BOARD_TAB === 'today') {
      body = '<p class="muted" style="font-size:14px">' + (friendly ? 'Completed daily challenges only.' : 'Today’s daily challenge. Unfinished rounds count at their score so far.') + '</p>' +
        list(b.daily, r => r.done ? r.right + '/10 right' : r.n + '/10 so far', friendly ? 'No rankings published for this period.' : 'No one has played today’s challenge yet. Be the first!', undefined, viewerUnlocked) +
        (b.dailyYesterday.length ? '<h2>Yesterday</h2>' + list(b.dailyYesterday.slice(0, 10), r => r.right + '/10 right', undefined, undefined, viewerUnlocked) : '');
    } else if (BOARD_TAB === 'week') {
      body='<p class="muted">Week of '+esc(b.weeklyStart)+'. Only completed daily challenges count. Resets Monday (Eastern).</p>'+list(b.weekly||[],r=>r.days+' completed daily challenges',friendly ? 'No rankings published for this period.' : 'No completed challenges this week.',undefined,viewerUnlocked);
    } else if (BOARD_TAB === 'overall') {
      body = '<p class="muted" style="font-size:14px">Your best round in each topic, added up. Play every topic to climb.</p>' +
        list(b.overall, r => r.categories + ' of ' + Object.values(CATS).filter(c=>c.id!=='mixed'&&c.count>=10).length + ' topics' + (r.ach ? ' · 🏅 ' + r.ach : ''), 'No rounds played yet.', undefined, viewerUnlocked);
    } else if (BOARD_TAB === 'ach') {
      body = '<p class="muted" style="font-size:14px">Achievement points: Bronze 5, Silver 10, Gold 25, Platinum 50. <a href="#/achievements">Yours ›</a></p>' +
        list(b.achievements || [], r => r.count + ' earned', 'No achievements earned yet.', 'points', viewerUnlocked);
    } else {
      const cats = [['mixed', 'Mixed'], ...Object.values(CATS).filter(c => c.id !== 'mixed').map(c => [c.id, c.name])];
      const rec = b.records[BOARD_CAT];
      body = '<div class="chips" role="group" aria-label="Topic">' + cats.map(([k, n]) => '<button class="chip" data-bcat="' + esc(k) + '" aria-pressed="' + (k === BOARD_CAT) + '">' + look(k)[0] + ' ' + esc(n) + '</button>').join('') + '</div>' +
        (rec ? '<p class="rec">Record: <b>' + esc(rec.you ? 'You' : rec.name) + '</b>, ' + rec.score.toLocaleString() + ' points</p>' : '') +
        list(b.categories[BOARD_CAT] || [], r => r.right + '/10 right', 'No rounds in this topic yet.', undefined, viewerUnlocked);
    }
    show('<a href="#/" style="display:inline-block;margin-top:14px">‹ RootTrainer</a><h1>Leaderboards</h1>' +
      encounterHtml(b.encounter,b.encounterUnavailable)+(friendly ? '<p class="muted">Names are hidden. Only completed challenges in groups of at least five are shown. Scores may still be recognizable. Participation is voluntary; do not use scores to assess coworkers.</p>' : '') + '<div class="tabs board-tabs' + (friendly ? ' friendly-tabs' : '') + '" role="tablist" aria-label="Leaderboard views">' + tabs.map(([k,icon,n])=>uiViewButton(k,n,k===BOARD_TAB,{board:true,icon,accessibleName:k==='ach'?'Achievements':''})).join('') + '</div>' + body);
    const controls=[...app.querySelectorAll('[data-tab]')];
    controls.forEach((x,i)=>{
      x.id='board-tab-'+x.dataset.tab;
      x.tabIndex=x.dataset.tab===BOARD_TAB?0:-1;
      x.setAttribute('aria-controls','board-panel');
      x.onclick=e=>{BOARD_TAB=x.dataset.tab;boardsView(e.detail===0);};
      x.onkeydown=e=>{
        const idx=e.key==='ArrowRight'?(i+1)%controls.length:e.key==='ArrowLeft'?(i+controls.length-1)%controls.length:e.key==='Home'?0:e.key==='End'?controls.length-1:-1;
        if(idx<0)return;e.preventDefault();BOARD_TAB=controls[idx].dataset.tab;boardsView(true);
      };
    });
    const tablist=app.querySelector('.board-tabs'),panel=document.createElement('section');
    panel.id='board-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','board-tab-'+BOARD_TAB);panel.tabIndex=0;
    while(tablist.nextSibling)panel.append(tablist.nextSibling);
    tablist.after(panel);
    app.querySelectorAll('[data-bcat]').forEach(x=>x.onclick=e=>{BOARD_CAT=x.dataset.bcat;boardsView(false,e.detail===0);});
    if(focusTab)controls.find(x=>x.dataset.tab===BOARD_TAB)?.focus({preventScroll:true});
    if(focusCategory)[...app.querySelectorAll('[data-bcat]')].find(x=>x.dataset.bcat===BOARD_CAT)?.focus({preventScroll:true});
  };
  draw(restoreTab,restoreCategory);
}
/** A ranked list: medal or rank, name (with a detail line), points. */
function list(rows, detail, empty, key, viewerUnlocked=false) {
  if (!rows.length) return uiState('empty',empty || 'Nobody yet.');
  const medal = ['🥇', '🥈', '🥉'];
  return '<ol class="lb">' + rows.map(r => '<li class="' + (r.you ? 'you' : '') + '"><span class="rk">' + (medal[r.rank - 1] || r.rank) + '</span>' +
    '<span class="nm">' + esc(r.name || 'Someone') + (r.you && r.name !== 'You' ? ' <span class="muted">(you)</span>' : '') + '<small>' + esc(detail(r)) + '</small>' + (viewerUnlocked?prestigeIdentity(r.prestige):'') + '</span><span class="pts">' + (r[key || 'score'] || 0).toLocaleString() + '</span></li>').join('') + '</ol>';
}

/* ---------- Achievements ---------- */
const RARITY = { mythic: ['Platinum', '💎'], gold: ['Gold', '🏆'], silver: ['Silver', '⭐'], bronze: ['Bronze', '🎖️'] };
const MODES = { duel: 'Duels', survival: 'Survival', party: 'Party games' };
/** The Hall's wings, in order: each achievement's journey group. */
const WINGS = [['journey', 'First steps', 'Your first rounds'], ['skill', 'Skill', 'Scores, streaks and speed'], ['accuracy', 'Accuracy', 'Getting them right'],
  ['mastery', 'Mastery', 'Topic by topic'], ['learning', 'Learning', 'Coming back to what you missed'], ['daily', 'Daily challenge', 'Every day’s ten'],
  ['duel', 'Duels', 'Head to head with a friend'], ['special', 'Special', 'Odd and rare feats'], ['legendary', 'Legendary', 'The very top'],
  ['survival', 'Survival', ''], ['party', 'Party', '']];
/** Achievement cards: earned date, authored condition and measurable progress.
 * The overview never adds comparisons or point totals to cards. Competitive
 * comparisons, where enabled by policy, remain a secondary catalog detail. */
function achList(items,{catalog=false,players=0}={}) {
  return '<ul class="achs">' + items.map(a => {
    const [label, icon] = RARITY[a.rarity] || ['', '🏅'];
    const measured=Number.isFinite(a.progress)&&Number.isFinite(a.need)&&a.need>0;
    const pct=measured?Math.round(100*Math.max(0,Math.min(a.progress,a.need))/a.need):0;
    const compare=catalog&&competition()==='competitive'&&typeof a.by==='number'&&players>=2
      ? (a.earned?(a.by<=1?'Only you so far':'You and '+(a.by-1)+(a.by===2?' other':' others')):(a.by?'Earned by '+a.by+' of '+players:'Nobody has this yet')):'';
    return '<li class="ach r-' + esc(a.rarity) + (a.earned ? ' got' : '') + '" data-achievement-id="'+esc(a.id)+'"><span class="gem" aria-hidden="true">' + icon + '</span><span class="t"><b>' + esc(a.name) + '</b><small>' + esc(a.description) + '</small>' +
      (a.earned ? '<small>' + esc(label) + ' · earned ' + new Date(a.earned).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + (a.retired ? ' · retired, yours to keep' : '') + '</small>'
        : a.available===false?'<small class="muted">Not currently available to earn with your team’s learning access.</small>':
        measured ? '<div class="bar" role="progressbar" aria-label="' + esc(a.name) + ' progress" aria-valuemin="0" aria-valuemax="' + a.need + '" aria-valuenow="' + Math.max(0,Math.min(a.progress,a.need)) + '"><i style="width:' + pct + '%"></i></div><small>' + Math.max(0,Math.min(a.progress,a.need)).toLocaleString() + ' of ' + a.need.toLocaleString() + '</small>' : '') +
      (compare ? '<small class="who">' + esc(compare) + '</small>' : '') +
      '</span>'+(catalog?'<span class="pt">' + esc(a.points) + '</span>':'')+'</li>';
  }).join('') + '</ul>';
}
async function achievementsView() {
  stopClock();
  const active = beginView();
  show('<a class="review-back" href="#/">‹ RootTrainer</a><h1>Hall of Achievements</h1>'+uiState('loading','Loading your achievements…'));
  let a;
  try { a = await api('/achievements'); if(!Array.isArray(a.list))throw Error('Achievement records unavailable. Try again.'); }
  catch (e) { if (active()) retryView('Hall of Achievements', e); return; }
  if (!active()) return;
  // Overview is the default on every visit, including linked devices and after
  // a team-policy refresh. The full catalog remains available in one tap.
  let tab='overview';
  const ratio=x=>Number.isFinite(x.progress)&&x.need>0?x.progress/x.need:0;
  const idOrder=(x,y)=>x.id<y.id?-1:x.id>y.id?1:0;
  const earned=a.list.filter(x=>x.earned).sort((x,y)=>y.earned-x.earned||idOrder(x,y));
  const milestoneIds=Array.isArray(a.milestones)?a.milestones.slice(0,3):[];
  const milestones=milestoneIds.map(id=>a.list.find(x=>x.id===id)).filter(x=>x&&!x.earned&&x.available===true);
  const section=(id,title,body)=>'<section class="award-section" aria-labelledby="'+id+'"><h2 id="'+id+'">'+title+'</h2>'+body+'</section>';
  const draw=(focusTab=false)=>{
    if(!active())return;
    let body='';
    if(tab==='overview'){
      body=section('award-recent','Recently earned',earned.length?achList(earned.slice(0,5))+(earned.length>5?'<button class="btn ghost wide" data-award-view="got">See all earned achievements</button>':''):uiState('empty','No achievements recorded yet. They will appear as you learn.'))+
        section('award-milestones','Optional milestones','<p class="muted small">A few learning goals within reach. There is no deadline or required target.</p>'+
          (milestones.length?achList(milestones):uiState('empty','No suggested milestone right now. Continue learning at your own pace.')))+
        '<a class="btn ghost wide" href="#/progress">My learning progress</a>';
    }else if(tab==='got'){
      body=section('award-earned','Earned collection',earned.length?achList(earned):uiState('empty','No achievements recorded yet.'));
    }else{
      const known=new Set(WINGS.map(w=>w[0]));
      const wings=WINGS.concat([['other','More','']]).map(([g,name,blurb])=>[g,name,blurb,a.list.filter(x=>g==='other'?!known.has(x.group):x.group===g)]).filter(w=>w[3].length);
      body='<p class="muted small">Browse the full available and retired collection. These are optional achievements, not professional qualifications.</p>'+
        wings.map(([g,name,blurb,xs])=>{
          xs.sort((x,y)=>Number(!!y.earned)-Number(!!x.earned)||(y.earned||0)-(x.earned||0)||ratio(y)-ratio(x)||idOrder(x,y));
          const count=xs.filter(x=>x.earned).length;
          return '<details class="award-wing" data-award-wing="'+esc(g)+'"><summary><span>'+esc(name)+'</span><small>'+count+' / '+xs.length+' earned</small></summary>'+
            (blurb?'<p class="muted small">'+esc(blurb)+'</p>':'')+achList(xs,{catalog:true,players:a.players||0})+'</details>';
        }).join('')+
        '<details class="result-details award-history"><summary>Collection statistics</summary><p>'+esc(Number(a.points||0).toLocaleString())+' achievement points</p><p>'+earned.length+' earned, including retired achievements.</p></details>';
      const soon=Object.entries(a.waiting||{}).filter(([k])=>MODES[k]).map(([k,n])=>n+' with '+MODES[k]).join(', ');
      if(soon)body+='<p class="muted small">Future catalog entries: '+esc(soon)+'.</p>';
    }
    show('<a class="review-back" href="#/">‹ RootTrainer</a><h1>Hall of Achievements</h1><p class="sub">Recognize what you have learned, at your own pace. Achievements are not a measure of job performance.</p>'+
      '<p class="award-total"><strong>'+earned.length+'</strong> earned · including retired awards</p>'+
      '<div class="tabs award-tabs" role="group" aria-label="Achievement views">'+[['overview','Overview'],['got','Earned'],['hall','Catalog']].map(([k,name])=>uiViewButton(k,name,tab===k)).join('')+'</div>'+body);
    const switchTab=next=>{tab=next;draw(true);};
    app.querySelectorAll('[data-atab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.atab));
    const all=app.querySelector('[data-award-view]');if(all)all.onclick=()=>switchTab(all.dataset.awardView);
    if(focusTab)app.querySelector('[data-atab="'+tab+'"]')?.focus();
  };
  draw();
}

/* ---------- Routing ---------- */
/* ---------- Duels (NEX-199, 1 Dec 2026) ----------
 * Challenge a friend to the same 10 questions; 24 hours to play. Their score stays hidden until you've
 * finished yours. #/duels lists them; #/duel/<id> is one (a shared link opens it). */
const ago = t => { const m = Math.round((t - Date.now()) / 60000); const h = Math.round(Math.abs(m) / 60); return Math.abs(m) < 60 ? Math.abs(m) + ' min' : h + ' h'; };
function duelLine(d) {
  const them = esc(d.opponent.name);
  if (d.status === 'declined') return 'Challenge closed · no result';
  if (d.status === 'expired') return 'Ran out of time';
  if (d.result) return (d.result.outcome === 'won' ? '🏆 You won ' : d.result.outcome === 'lost' ? 'You lost ' : '🤝 A tie ') + d.result.you.score.toLocaleString() + '–' + d.result.them.score.toLocaleString();
  if (d.canPlay && !d.mine.started) return 'Your turn · ' + ago(d.expires) + ' left';
  if (d.canPlay) return 'You’re partway through · ' + ago(d.expires) + ' left';
  if (d.mine.done) return 'Waiting for ' + them + (d.theirs.started ? ' (playing)' : '') + ' · ' + ago(d.expires) + ' left';
  return 'Open · ' + ago(d.expires) + ' left';
}
// The private account setting never exposes another member's preference.
function duelPreferenceControl(){
  return '<details class="acct-sec duel-preferences"><summary>Duel participation</summary><p class="muted small">Turn off new challenges in either direction. Existing invitations and records stay available. Your setting is not shown to teammates.</p><div class="duel-pref-content" role="status">Open to check your preference.</div></details>';
}
function wireDuelPreference(active){
  const panel=app.querySelector('.duel-preferences');if(!panel)return;
  const content=panel.querySelector('.duel-pref-content');let busy=false,loaded=false;
  const load=async()=>{
    if(busy||!active())return;
    busy=true;content.textContent='Checking your preference…';
    try{
      const saved=await api('/duels/preference');
      if(!active()||!panel.isConnected)return;
      if(typeof saved.enabled!=='boolean')throw Error('Preference unavailable.');
      loaded=true;
      content.innerHTML='<label class="duel-pref-label"><input type="checkbox" id="duel-enabled"'+(saved.enabled?' checked':'')+'> Allow new duel challenges</label><p class="muted small" id="duel-pref-message" role="status"></p>';
      const toggle=content.querySelector('#duel-enabled'),message=content.querySelector('#duel-pref-message');
      let confirmed=saved.enabled;
      toggle.onchange=async()=>{
        const desired=toggle.checked;
        toggle.disabled=true;
        message.textContent='Saving…';
        try{
          const result=await api('/duels/preference','POST',{enabled:desired});
          if(!active()||!panel.isConnected)return;
          if(typeof result.enabled!=='boolean')throw Error('Could not confirm preference.');
          confirmed=result.enabled;toggle.checked=confirmed;
          message.textContent=confirmed?'New challenges enabled.':'New challenges paused.';sound('save');
        }catch(e){if(active()){toggle.checked=confirmed;sound('error');message.textContent='Could not confirm the change. Refresh before relying on this setting.';}}
        finally{if(active())toggle.disabled=false;}
      };
    }catch(e){if(active()){content.innerHTML=uiRetry('Could not load your duel preference.','duel-pref-retry');content.querySelector('#duel-pref-retry').onclick=load;}}
    finally{busy=false;}
  };
  panel.ontoggle=()=>{if(panel.open&&!loaded)load();};
}
function duelItem(d) {
  return '<li><a class="duelrow" href="#/duel/' + esc(d.id) + '"><span class="ico" aria-hidden="true">⚔️</span><span><b>' + esc(d.opponent.name) + ' · ' + esc(d.categoryName) + '</b>' +
    '<span>' + duelLine(d) + '</span></span><i aria-hidden="true">›</i></a>'+(d.canDecline?'<button type="button" class="btn ghost small duel-decline" data-decline-duel="'+esc(d.id)+'" aria-label="Decline challenge from '+esc(d.opponent.name)+'">Decline</button>':'')+'</li>';
}
async function duelsView() {
  stopClock();
  const active = beginView();
  show('<a href="#/" style="display:inline-block;margin-top:14px">‹ RootTrainer</a><h1>Duels</h1>'+uiState('loading','Loading…'));
  let r;
  try { r = await api('/duels'); } catch (e) { if (!active()) return; retryView('Duels', e); return; }
  if (!active()) return;
  const allowed=r.enabled===true,enabled=r.preference?.enabled===true;
  if(ACCOUNT.features)ACCOUNT.features.duels=allowed;
  const turn = r.duels.filter(d => d.canPlay), waiting = r.duels.filter(d => !d.canPlay && d.status === 'open'), done = r.duels.filter(d => d.status !== 'open').slice(0, 12);
  const sec = (title, list) => list.length ? '<h2>' + title + '</h2><ul class="duels">' + list.map(duelItem).join('') + '</ul>' : '';
  show('<a href="#/" style="display:inline-block;margin-top:14px">‹ RootTrainer</a><h1>Duels</h1>' +
    '<p class="sub">The same 10 questions for you and a friend. ' + r.hours + ' hours to play, whenever suits you. You see their score once you’ve finished yours.</p>' +
    (competition() === 'collaborative' ? '<p class="muted small">Optional head-to-head challenges. Results are shared only with the participants.</p>' : '<div class="strip" aria-label="Your duel record"><div><span class="e" aria-hidden="true">🏆</span>' + r.record.w + '<span class="sr"> won</span></div><div><span class="e" aria-hidden="true">💀</span>' + r.record.l + '<span class="sr"> lost</span></div><div><span class="e" aria-hidden="true">🤝</span>' + r.record.t + '<span class="sr"> tied</span></div></div>') +
    '<p class="muted small">Participation is optional. Declining never costs points or counts as a loss.</p>'+
    (!allowed?'<p class="muted">New duels are disabled for your team. You can still view or decline existing invitations.</p>':!enabled?'<p class="muted">New challenges are paused or your preference could not be confirmed.</p>':'')+
    '<a class="btn ghost wide" href="#/account">Manage duel participation in Account</a>'+
    '<button class="btn ok wide" id="challenge"' + (allowed&&enabled&&r.friends.length ? '' : ' disabled') + '>⚔️ Challenge a friend</button>' +
    (allowed&&enabled&&!r.friends.length ? '<p class="muted">No eligible team members to invite.</p>' : '') +
    sec('Your turn', turn) + sec('Waiting', waiting) + sec('Finished', done) +
    (r.duels.length ? '' : '<p class="muted" style="margin-top:18px">No duels yet.</p>'));
  const ch = document.getElementById('challenge'); if (ch) ch.onclick = () => challengeSheet(r.friends);
  app.querySelectorAll('[data-decline-duel]').forEach(btn=>btn.onclick=async()=>{
    btn.disabled=true;
    try{await api('/duels/'+btn.dataset.declineDuel+'/decline','POST');if(active()){sound('remove');toast('Challenge declined. No result recorded.');duelsView();}}
    catch(e){if(active()){btn.disabled=false;toast(e.message);}}
  });
}
function challengeSheet(friends, preset) {
  let who = preset && friends.some(f=>f.id===preset.to) ? preset.to : null, topic = preset && preset.category || 'mixed';
  const topics = [{ id: 'mixed', name: 'Mixed' }].concat(Object.values(CATS || {}).filter(c => c.id !== 'mixed' && c.count >= 10));
  const sheet = openSheet('<h3>Challenge a friend</h3><p class="muted">Who?</p><div class="pickgrid" role="group" aria-label="Friend">' +
    friends.map(f => '<button class="chipbtn" data-who="' + esc(f.id) + '" aria-pressed="' + (f.id === who) + '">' + esc(f.name) + '</button>').join('') + '</div>' +
    '<p class="muted small">Send one invitation at a time. Your teammate can decline or ignore it without penalty.</p><p class="muted">Topic</p><div class="pickgrid" role="group" aria-label="Topic">' + topics.map(t => '<button class="chipbtn" data-topic="' + esc(t.id) + '" aria-pressed="' + (t.id === topic) + '">' + esc(t.name) + '</button>').join('') + '</div>' +
    '<p class="err" id="cherr" role="alert"></p><div class="row-btns"><button class="btn ok" id="send"' + (who ? '' : ' disabled') + '>Send challenge</button><button class="btn ghost" id="nope">Cancel</button></div>', 'Challenge a friend');
  const sync = () => { sheet.querySelectorAll('[data-who]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.who === who))); sheet.querySelectorAll('[data-topic]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.topic === topic))); sheet.querySelector('#send').disabled = !who; };
  sheet.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { who = b.dataset.who; sync(); });
  sheet.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => { topic = b.dataset.topic; sync(); });
  sheet.querySelector('#nope').onclick = closeSheet;
  sheet.querySelector('#send').onclick = async e => {
    e.currentTarget.disabled = true;
    const active = viewGuard();
    try { const out = await api('/duels', 'POST', Object.assign({ to: who, category: topic }, preset && preset.rematchOf ? { rematchOf: preset.rematchOf } : {})); if (!active() || !sheet.isConnected) return; closeSheet();sound('duel-send');toast('Challenge sent. It’s waiting for them in Duels.'); location.hash = '#/duel/' + out.duel.id; }
    catch (x) { if (active() && sheet.isConnected) { sheet.querySelector('#cherr').textContent = x.message; sheet.querySelector('#send').disabled = false; } }
  };
}
async function duelPage(id) {
  stopClock();
  const active = beginView();
  show('<a href="#/duels" style="display:inline-block;margin-top:14px">‹ Duels</a><h1>Duel</h1>'+uiState('loading','Loading…'));
  let d;
  try { const result=await api('/duels/' + id);d=result.duel;if(active()&&ACCOUNT.features)ACCOUNT.features.duels=result.enabled===true; } catch (e) { if (!active()) return; retryView('Duel', e); return; }
  if (!active()) return;
  const them = esc(d.opponent.name);
  const side = (label, s) => '<div class="tile" style="--c:var(--accent)"><div class="h">' + label + '</div><div class="v">' + (s.score !== undefined ? s.score.toLocaleString() : s.done ? '✓' : s.started ? '…' : '—') + '</div>' +
    '<div class="h">' + (s.right !== undefined ? s.right + '/10 right' : s.done ? 'finished' : s.started ? 'playing' : 'not started') + '</div></div>';
  show('<a href="#/duels" style="display:inline-block;margin-top:14px">‹ Duels</a><h1>You vs ' + them + '</h1><p class="sub">' + esc(d.categoryName) + ' · 10 questions' + (d.rematchOf ? ' · rematch' : '') + '</p>' +
    '<div class="final"><div class="tiles">' + side('You', d.mine) + side(them, d.theirs) + '</div><p class="muted">' + duelLine(d) + '</p>' +
    (d.status === 'open' && d.mine.done && d.theirs.score === undefined ? '' : '') + '</div>' +
    '<div class="row-btns">' + (canLearn('duels')&&d.canPlay ? '<button class="btn ok wide" id="play">' + (d.mine.started ? 'Carry on' : 'Play your round') + '</button>' : '') +
      (d.canDecline ? '<button class="btn ghost" id="decline">Decline</button>' : '') +
      (canLearn('duels')&&d.status === 'done' ? '<button class="btn ok" id="rematch">⚔️ Rematch</button>' : '') + '</div>' +
    (d.canPlay ? '<p class="muted">Same questions as ' + them + ', answers in a different order. No time limit on a question: quicker answers just score a bonus.</p>' : ''));
  const play = document.getElementById('play'); if (play) play.onclick = e => start('duel', e.currentTarget, d.id);
  const dec = document.getElementById('decline'); if (dec) dec.onclick = async e => { e.currentTarget.disabled = true; try { await api('/duels/' + d.id + '/decline', 'POST'); if (active()) {sound('remove');toast('Challenge declined. No result recorded.');location.hash='#/duels';} } catch (x) { if (active()) toast(x.message); e.target.disabled = false; } };
  const re = document.getElementById('rematch'); if (re) re.onclick = async () => { try { const r = await api('/duels'); if (active()){if(r.preference?.enabled!==true)return toast('New challenges are paused. Manage your preference in Account.');challengeSheet(r.friends, { to: d.opponent.id, category: d.category, rematchOf: d.id });} } catch (e) { if (active()) toast(e.message); } };
}
function duelCard(me) {
  const s = me.duels;
  if (!s) return '';
  const text = s.yourTurn ? s.yourTurn + ' waiting for you' : s.waiting ? 'Waiting on ' + s.waiting + ' friend' + (s.waiting === 1 ? '' : 's') : 'Challenge a friend: same 10 questions, 24 hours';
  return '<a class="misses duelcard" href="#/duels"><span class="ico" aria-hidden="true">⚔️</span><span><b>Duels' + (s.yourTurn ? ' <span class="dot-badge">' + s.yourTurn + '</span>' : '') + '</b><span>' + esc(text) + '</span></span><i aria-hidden="true">›</i></a>';
}

// Recheck current policy for learning deep links, including already loaded modules.
async function learningRoute(feature, render) {
  const account = ACCOUNT, hash = location.hash, active = beginView();
  try {
    const me = await api('/auth/me');
    if (!active()) return;
    account.features = me.features;

    if (canLearn(feature)) return render(hash);
    show('<h1>Not available</h1><p class="muted">This learning feature is not enabled for your team.</p><a class="btn ghost" href="#/">Back to topics</a>');
  } catch (e) {
    if (active()) {retryView('Learning', e);if(e.connection){const a=document.createElement('a');a.href='/offline.html';a.textContent='Open previously downloaded learning materials';app.querySelector('main')?.append(a);}}
  }
}
function route() {
  dismissIntrusion();
  if(lastRoute!==location.hash)INTRUSION_NAV++;
  VIEW_REVISION++;
  stopClock();
  closeSheet();
  document.querySelectorAll('.confetti, .burst').forEach(el => el.remove());
  if (AUTH_STATE !== 'ready') return;
  if (!ACCOUNT) { if (!SIGNIN_BUSY) return loginView(); return; }
  if(lastRoute!==location.hash){lastRoute=location.hash;focusRoute=location.hash;}
  window.scrollTo(0, 0);
  if(location.hash==='#/account') return accountView();
  if(location.hash==='#/relics') return relicsView();
  if(location.hash==='#/account/admin') return adminView();
  if(location.hash==='#/account/monsters') return monsterPortalView();
  if (/^#\/(?:lessons|lesson)\/[a-z0-9-]+$/.test(location.hash)) return learningRoute('lessons', lessonRoute);
  const topic = location.hash.match(/^#\/topic\/([a-z0-9-]+)$/); if (topic) return topicRoute(topic[1]);
  if (/^#\/reference(?:\/[a-z0-9-]+\/[a-z0-9-]+)?$/.test(location.hash)) return learningRoute('reference', referenceView);
  if (/^#\/playbooks(?:\/[a-z0-9-]+)?$/.test(location.hash)) return learningRoute('reference', playbooksView);
  if (location.hash === '#/play') return play();
  if (location.hash === '#/review') return review();
  if (location.hash === '#/progress') return progressView();
  if (location.hash === '#/retention') return learningRoute('practice', retentionView);
  if (location.hash === '#/leaderboard') return boardsView();
    if (location.hash === '#/achievements') return achievementsView();
  if (location.hash === '#/duels') return duelsView();
  const dm = location.hash.match(/^#\/duel\/(d[0-9a-f]{20})$/); if (dm) return duelPage(dm[1]);
  return home();
}
/* ---------- passkeys (RT-02c) ---------- */
const PASSKEYS = !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
const b64 = { enc: b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0)) };
function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return os + (br ? ' · ' + br : '');
}
const passkeyError = e => e && e.name === 'NotAllowedError' ? 'Cancelled, or no passkey was chosen.' : e && e.name === 'InvalidStateError' ? 'This device already has a passkey for your account.' : (e && e.message) || 'Passkeys aren’t available here.';
async function savePasskey() {
  const account = ACCOUNT;
  const { publicKey: o } = await api('/auth/passkey/register/options', 'POST', {});
  const cred = await navigator.credentials.create({ publicKey: { ...o, challenge: b64.dec(o.challenge), user: { ...o.user, id: b64.dec(o.user.id) },
    excludeCredentials: o.excludeCredentials.map(c => ({ ...c, id: b64.dec(c.id) })) } });
  if (!account || ACCOUNT !== account) throw new Error('Your session changed. Try again after signing in.');
  return api('/auth/passkey/register', 'POST', { label: deviceLabel(), credential: { id: cred.id, clientDataJSON: b64.enc(cred.response.clientDataJSON), attestationObject: b64.enc(cred.response.attestationObject) } });
}
async function passkeySignIn() {
  const { publicKey: o } = await authPost('passkey/login/options', {});
  const cred = await navigator.credentials.get({ publicKey: { ...o, challenge: b64.dec(o.challenge) } });
  const r = cred.response;
  return authPost('passkey/login', { credential: { id: cred.id, clientDataJSON: b64.enc(r.clientDataJSON), authenticatorData: b64.enc(r.authenticatorData), signature: b64.enc(r.signature), userHandle: r.userHandle ? b64.enc(r.userHandle) : null } });
}
/** Right after joining: a passkey first; the recovery code is the fallback. */
function keepAccess(code) {
  const home = () => { location.hash = '#/'; route(); };
  if (!PASSKEYS) { app.innerHTML = '<main class="login">' + quickSoundBar() + recoveryHtml(code, 'Save your recovery code', 'I saved it — play') + '</main>'; return wireRecovery(code, home); }
  app.innerHTML = '<main class="login">' + quickSoundBar() + BRAND() + '<h2>Keep your way back in</h2><p>Save a passkey and you can sign in on any of your devices with your fingerprint, face or PIN: Windows Hello, Face ID, your phone’s fingerprint, or a password manager (Google, Apple, Microsoft in Edge). Nothing to type or remember.</p>' +
    '<button class="btn wide" id="save-passkey" type="button">Save a passkey</button><p id="login-error" class="note err" role="alert" hidden></p>' +
    '<button class="btn ghost wide" id="use-code" type="button">Use a recovery code instead</button></main>';
  document.getElementById('save-passkey').onclick = async e => {
    e.currentTarget.disabled = true;
    try { await savePasskey(); sound('save');toast('Passkey saved. Sign in anywhere with it.'); home(); }
    catch (err) { const el = document.getElementById('login-error'); el.hidden = false; el.textContent = passkeyError(err); e.target.disabled = false; }
  };
  document.getElementById('use-code').onclick = () => { app.innerHTML = '<main class="login">' + quickSoundBar() + recoveryHtml(code, 'Save your recovery code', 'I saved it — play') + '</main>'; wireRecovery(code, home); };
}
/** An invite or device-link code from the URL (#join=… / #link=…), taken out of the address bar on load. */
const PENDING = {};
function takePending() {
  const m = location.hash.match(/^#(join|link)=([A-Za-z0-9_-]{22})$/);
  if (!m) return;
  PENDING[m[1]] = m[2];
  history.replaceState(null, '', location.pathname + '#/');   // the code doesn't stay in history or the address bar
}
async function signedIn(data) {
  globalThis.OfflineStore?.invalidate();
  ACCOUNT = data; AUTH_STATE = 'ready';
  const account = ACCOUNT, expired = EXPIRED_ACCOUNT;
  EXPIRED_ACCOUNT = null;
  // Keep authentication identity consistent even if the optional profile refresh fails.
  try { const me = await api('/auth/me'); if (ACCOUNT === account) Object.assign(account, me); } catch {}
  if (ACCOUNT !== account) return;
  globalThis.OfflineStore?.observe(account);
  if (data.recovery) { const code = data.recovery; delete ACCOUNT.recovery; keepAccess(code); }
  else { const target = expired?.id === account.id && /^#\//.test(expired.hash) ? expired.hash : '#/'; if (location.hash === target) route(); else location.hash = target; }
}
async function authPost(endpoint, body) {
  const { res: response, out: data } = await requestJson('/api/auth/' + endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw Error(data.error || 'Unable to sign in.');
  return data;
}
let SIGNIN_BUSY = false;
function wireForm(id, submit) {
  const form = document.getElementById(id); if (!form) return;
  form.onsubmit = async e => {
    e.preventDefault(); if (SIGNIN_BUSY) return; SIGNIN_BUSY = true; const btn = form.querySelector('button'); btn.disabled = true;
    try { await signedIn(await submit(Object.fromEntries(new FormData(form)))); sound('confirm'); }
    catch (err) { const el = form.isConnected && document.getElementById('login-error'); if (el) { el.hidden = false; el.textContent = err.message;sound('error'); } btn.disabled = false; }
    finally { SIGNIN_BUSY = false; }
  };
}
const BRAND = () => '<h1 class="brand">' + LOGO + '<span>Root<b>Trainer</b></span></h1><p class="sub">Train your brain. Elevate your privileges.</p>';
const NAME_FIELD = '<label>Display name<input name="name" maxlength="32" required autocomplete="nickname" placeholder="A nickname is fine"></label>';
const LEGAL_LINK = '<p class="muted small"><a href="/legal.html" target="_blank" rel="noopener noreferrer">Legal &amp; Privacy (opens in a new tab)</a></p>';
const FOOT = '<p id="login-error" class="note err" role="alert" hidden></p><p class="muted small">Voluntary play. Use a nickname. No employer credentials required.</p>' + LEGAL_LINK;
function loginView() {
  stopClock(); closeSheet();
  const expired = EXPIRED_ACCOUNT ? '<p class="note" role="status">Your session expired. Sign in again to continue.</p>' : '';
  if (PENDING.link) {
    app.innerHTML = '<main class="login">' + quickSoundBar() + BRAND() + '<h2>Sign in on this device?</h2><p class="muted">You scanned a sign-in code from RootTrainer on another device. It works once, for a few minutes.</p>' +
      '<form id="link"><button class="btn wide">Sign in here</button></form>' + FOOT + '</main>';
    const code = PENDING.link;
    return wireForm('link', () => authPost('link/claim', { link: code }).then(d => { delete PENDING.link; return d; }));
  }
  if (PENDING.join) {
    app.innerHTML = '<main class="login">' + quickSoundBar() + BRAND() + '<h2>You’re invited</h2><p class="muted">Daily challenges, duels and technical labs with your team: Linux, Ansible, networking, incidents and code review. Pick a name and you’re in.</p>' +
      '<form id="join">' + NAME_FIELD + '<button class="btn wide">Join &amp; play</button></form>' + FOOT + '</main>';
    const code = PENDING.join;
    return wireForm('join', f => authPost('join', { name: f.name, invite: code }).then(d => { delete PENDING.join; return d; }));
  }
  app.innerHTML = '<main class="login">' + quickSoundBar() + BRAND() + expired +
    '<p>RootTrainer is invite-only. Scan the QR code or open the link your organizer sent you.</p>' +
    (PASSKEYS ? '<form id="pk"><button class="btn wide" type="submit">Sign in with a passkey</button></form>' : '') +
    '<details><summary>Other ways to sign in</summary><p class="muted">On a device where you’re signed in, open <b>Account → Link a device</b> and scan the code with this device’s camera. Or use your recovery code:</p>' +
    '<form id="recover"><label>Recovery code<input name="recovery" required type="password" autocomplete="off"></label><button class="btn ghost wide">Recover account</button></form></details>' +
    FOOT + '</main>';
  wireForm('pk', () => passkeySignIn().catch(e => { throw new Error(passkeyError(e)); }));
  wireForm('recover', f => authPost('recover', f));
}
/** Shows a recovery code once, grouped for reading, with a copy button. */
function recoveryHtml(code, title, then) {
  const grouped = String(code).match(/.{1,8}/g).join('-');
  return '<h1>' + esc(title) + '</h1><p>This code signs you in on another device or after your session ends. Anyone with it can use your account, so store it somewhere private (a password manager is ideal). It won’t be shown again.</p>' +
    '<pre class="code recovery" id="recovery-code">' + esc(grouped) + '</pre><div class="row"><button class="btn ghost" id="copy-code" type="button">Copy code</button></div>' +
    '<button class="btn wide" id="continue" type="button">' + esc(then) + '</button>';
}
function wireRecovery(code, done) {
  const copy = document.getElementById('copy-code');
  if (copy) copy.onclick = async () => { try { await navigator.clipboard.writeText(code); copy.textContent = 'Copied';sound('copy'); } catch { toast('Select the code and copy it.'); } };
  document.getElementById('continue').onclick = done;
}
/** A time today, or a date and time. */
function clock(t) { const d = new Date(t), today = d.toDateString() === new Date().toDateString(); return d.toLocaleString([], today ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
/** A QR code with its link, copy button and (for rooms) a full-screen view. */
function qrSheet(url, title, note, big) {
  const sheet = openSheet('<h3>' + esc(title) + '</h3>' + RTQR.svg(url, title + ' QR code') + '<p class="muted">' + esc(note) + '</p>' +
    '<div class="row"><button class="btn ghost" id="qr-copy" type="button">Copy link</button>' + (big ? '<button class="btn ghost" id="qr-full" type="button">Full screen</button>' : '') + '</div>' +
    '<button class="btn wide" id="qr-done" type="button">Done</button>');
  const q = id => sheet.querySelector('#' + id);
  q('qr-copy').onclick = async () => { try { await navigator.clipboard.writeText(url); q('qr-copy').textContent = 'Copied';sound('copy'); } catch { toast('Couldn’t copy. Long-press the code instead.'); } };
  if (big) q('qr-full').onclick = () => { const el = sheet.querySelector('.qr'); (el.requestFullscreen ? el.requestFullscreen() : Promise.reject()).catch(() => el.classList.toggle('qr-big')); };
  q('qr-done').onclick = closeSheet;
}
// All administrator requests use the server's current grant. If a grant is
// revoked while this page is open, clear the privileged DOM on a denied request.
function adminDenied(){
  if(ACCOUNT){ACCOUNT.developer=false;ACCOUNT.owner=false;}
  beginView();
  show('<a class="review-back" href="#/account">‹ Account</a><h1>Administration unavailable</h1><p class="muted" role="alert">Team administration requires a current developer grant.</p>');
}
async function adminApi(path,method,body){
  const active=viewGuard();
  try{return await api(path,method,body);}
  catch(e){if(e.status===403&&active()&&['#/account/admin','#/account/monsters'].includes(location.hash))adminDenied();throw e;}
}
async function loadInvites() {
  const box = document.getElementById('invites'); if (!box) return;
  try {
    const team = document.getElementById('invite-team')?.value;
    if (team === '') return;
    const requestId = (box.inviteRequestId || 0) + 1;
    box.inviteRequestId = requestId;
    const r = await adminApi('/invites' + (team ? '?team=' + encodeURIComponent(team) : ''));
    if (!box.isConnected || box.inviteRequestId !== requestId || document.getElementById('invite-team')?.value !== team) return;
    const label = { active: 'Active', used: 'Used', expired: 'Expired', cancelled: 'Cancelled' };
    box.innerHTML = r.invites.length ? '<h3>Recent invites</h3><ul class="invite-list">' + r.invites.map(i =>
      '<li><span><b>' + (i.kind === 'room' ? 'Room · ' + i.used + '/' + i.max : 'One person') + '</b> <span class="pill">' + label[i.status] + '</span><br><span class="muted small">' +
      (i.joined.length ? 'Joined: ' + i.joined.map(j => esc(j.name)).join(', ') : (i.status === 'active' ? 'Until ' + esc(clock(i.expires)) : 'Nobody joined')) + '</span></span>' +
      (i.status === 'active' ? '<button class="btn ghost small" data-cancel="' + esc(i.iid) + '">Cancel</button>' : '') + '</li>').join('') + '</ul>' : '';
    box.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try {
        await adminApi('/invites/revoke', 'POST', { iid: b.dataset.cancel, ...(team ? { team } : {}) });
        if (box.isConnected && document.getElementById('invite-team')?.value === team) loadInvites();
      } catch (e) { if (box.isConnected) { b.disabled = false; toast(e.message); } }
    });
  } catch { if (box.isConnected) box.textContent = 'Could not load invitations. Refresh Team administration to try again.'; }
}
/** Only the server-authorized developer can load or change teams. */
function wireManageTeams(refreshTeams, selector, inviteBusy) {
  const panel = document.getElementById('manage-teams');
  if (!panel) return;
  const account = ACCOUNT, list = document.getElementById('team-list'), form = document.getElementById('team-create');
  const field = document.getElementById('team-name'), status = document.getElementById('team-status');
  let busy = false, loaded = false;
  const active = () => panel.isConnected && ACCOUNT === account;
  const lock = value => {
    busy = value;
    form.querySelectorAll('input,button').forEach(el => { el.disabled = value; });
    list.querySelectorAll('button,input,select').forEach(el => { el.disabled = value || el.dataset.fixed === 'true'; });
  };
  const draw = async () => {
    const data = await adminApi('/teams');
    if (!active()) return;
    list.innerHTML = data.teams.map(t => '<section class="team-row"><p><b>' + esc(t.name) + '</b> <span class="pill">' + (t.active ? 'Active' : 'Disabled') + '</span></p>' +
      (t.managed ? '<label>Rename team<input data-rename="' + esc(t.id) + '" maxlength="40" value="' + esc(t.name) + '"></label><div class="row-btns"><button class="btn ghost small" type="button" data-save-team="' + esc(t.id) + '">Save name</button>' +
        '<button class="btn ghost small" type="button" data-toggle-team="' + esc(t.id) + '" data-active="' + t.active + '"' + (t.id === account.team && t.active ? ' data-fixed="true" disabled' : '') + '>' + (t.active ? 'Disable' : 'Reactivate') + '</button></div>' :
        '<p class="muted small">Configured team — managed through the deployment secret.</p>') +
      '<p class="muted small">Collaborative publishes no team activity totals unless Weekly Encounters is enabled. Friendly hides names but cannot guarantee anonymity. Competitive shows named comparisons.</p><label>Competition mode<select data-competition="'+esc(t.id)+'">'+[['collaborative','Collaborative — private progress'],['friendly','Friendly — limited daily and weekly rankings'],['competitive','Competitive — full rankings']].map(([id,label])=>'<option value="'+id+'"'+(id===(t.competitionMode||'competitive')?' selected':'')+'>'+label+'</option>').join('')+'</select></label><button class="btn ghost small" type="button" data-save-competition="'+esc(t.id)+'">Save competition mode</button>' +
      '<a class="btn ghost small" href="#/account/monsters">Monster Portal · encounter settings</a>' +
      '<details class="team-features"><summary>Learning access</summary><p class="muted small">Choose the learning activities this team can start. Current rounds can finish.</p>' +
      (data.catalog || []).map(f => '<label class="feature-choice"><input type="checkbox" data-learning-feature="' + esc(f.id) + '"' + (t.features?.[f.id] !== false ? ' checked' : '') + '><span>' + esc(f.label) + '</span></label>').join('') +
      '<button class="btn ghost small" type="button" data-save-features="' + esc(t.id) + '">Save learning access</button></details>' +
      '<button class="btn ghost small" type="button" data-team-members="' + esc(t.id) + '">View members</button><div class="team-members" aria-live="polite"></div></section>').join('');
    loaded = true;
    lock(busy);
    list.querySelectorAll('[data-save-team]').forEach(button => button.onclick = () => {
      const id = button.dataset.saveTeam;
      const name = button.closest('.team-row').querySelector('[data-rename]').value;
      mutate('/teams/update', { team: id, name }, 'Team renamed.', id);
    });
    list.querySelectorAll('[data-toggle-team]').forEach(button => button.onclick = () => {
      const id = button.dataset.toggleTeam, active = button.dataset.active !== 'true';
      if (!active && !confirm('Disable this team? Members cannot sign in or play while it is disabled. Existing progress is kept.')) return;
      mutate('/teams/update', { team: id, active }, active ? 'Team reactivated.' : 'Team disabled.', active ? id : account.team);
    });
    list.querySelectorAll('[data-save-competition]').forEach(button => button.onclick = () => {
      const mode=button.closest('.team-row').querySelector('[data-competition]').value;
      if (mode==='competitive' && !confirm('Show named rankings and comparative records to this team?')) return;
      mutate('/teams/competition',{team:button.dataset.saveCompetition,mode},'Competition mode saved.',selector.value);
    });
    list.querySelectorAll('[data-save-features]').forEach(button => button.onclick = () => {
      const enabled = [...button.closest('.team-features').querySelectorAll('[data-learning-feature]:checked')].map(el => el.dataset.learningFeature);
      mutate('/teams/features', { team: button.dataset.saveFeatures, enabled }, 'Learning access saved.', selector.value);
    });
    list.querySelectorAll('[data-team-members]').forEach(button => button.onclick = async () => {
      const target = button.closest('.team-row').querySelector('.team-members');
      button.disabled = true;
      target.textContent = 'Loading members…';
      try {
        const r = await adminApi('/teams/members?team=' + encodeURIComponent(button.dataset.teamMembers));
        if (!active() || !target.isConnected) return;
        target.textContent = r.members.length ? r.members.map(m => m.name).join(', ') : 'No members yet.';
      } catch (e) { if (active() && target.isConnected) target.textContent = e.message; }
      finally { if (active() && button.isConnected) button.disabled = busy; }
    });
  };
  const mutate = async (path, body, message, preferred) => {
    if (busy || !active()) return;
    if (inviteBusy()) { status.textContent = 'Finish generating the invitation first.'; return; }
    lock(true); status.textContent = 'Saving…';
    try {
      const result = await adminApi(path, 'POST', body);
      if (!active()) return;
      if (path === '/teams/create') field.value = '';
      status.textContent = message;sound('save');
      // Creation selects the new team immediately; no extra account switch or deploy.
      if (path === '/teams/features' && body.team === account.team) account.features = result.features;
      if (path === '/teams/encounters' && body.team === account.team) account.encounters=result.encounters;
      if (path === '/teams/competition' && body.team === account.team) { POLICY_APPLIED=++POLICY_REQUEST; account.competitionMode=result.competitionMode; const nav=app.querySelector('.bottomnav a[href="#/leaderboard"]'); if(nav) nav.lastChild.textContent=competition()==='collaborative'?'Team':'Rankings'; }
      await refreshTeams(preferred || result.team?.id || account.team);
      if (panel.open) await draw();
      else loaded = false;
      if (path === '/teams/create') toast('Team created. Choose an invitation below.');
    } catch (e) { if (active()) status.textContent = e.message; }
    finally { if (active()) lock(false); }
  };
  form.onsubmit = event => {
    event.preventDefault();
    mutate('/teams/create', { name: field.value }, 'Team created. Choose an invitation below.');
  };
  panel.addEventListener('toggle', async () => {
    if (!panel.open || loaded || busy || !active()) return;
    lock(true);
    try { await draw(); }
    catch (e) { if (active()) status.textContent = e.message; }
    finally { if (active()) lock(false); }
  });
}

const ACCOUNT_FEATURE_LABELS=[['quiz','Scored quizzes'],['practice','Practice and knowledge review'],['lessons','Lessons'],['reference','Quick Reference'],['daily','Daily challenge'],['duels','Duels']];
const TEAM_MODE_COPY={
 collaborative:['Collaborative','Your personal learning records stay private. No named rankings. Optional Weekly Encounters shares monster health, and duels are visible to participants.'],
 friendly:['Friendly','Limited daily and weekly rankings use anonymous labels and minimum group sizes. Anonymity is not guaranteed. Optional duels are visible to participants.'],
 competitive:['Competitive','Named rankings and comparative records are available to teammates. Your personal learning dashboard stays private.']
};
function teamPolicyHtml(current){
  const [label,description]=TEAM_MODE_COPY[current.competitionMode]||['Policy unavailable','Refresh to verify the current policy.'];
  return '<p><b>'+esc(label)+'</b></p><p class="muted small">'+esc(description)+'</p><details class="account-feature-list"><summary>Learning access</summary><ul>'+ACCOUNT_FEATURE_LABELS.map(([id,name])=>'<li><span>'+esc(name)+'</span><span class="muted">'+(current.features?.[id]===true?'Enabled':'Disabled')+'</span></li>').join('')+'</ul><p class="muted small">Your team’s settings determine which activities you can start. Previously earned records are kept.</p></details>';
}
/* Monster Portal: developer-only read/write API; never trust a cached client role. */
async function monsterPortalView(selectedTeam,notice=''){
 stopClock();
 const active=beginView(),back='<a class="review-back" href="#/account">‹ Account</a>';
 show(back+'<h1>Monster Portal</h1>'+uiState('loading','Verifying developer access…'));
 try{
  const data=await adminApi('/teams/monsters');
  if(!active())return;
  if(!data.ok||!Array.isArray(data.teams))throw Error('Could not verify monster administration access.');
  ACCOUNT.developer=true;
  const teams=data.teams,chosen=teams.find(t=>t.id===selectedTeam)||teams.find(t=>t.id===ACCOUNT.team)||teams[0];
  const select='<label for="monster-team">Team</label><select id="monster-team">'+teams.map(t=>'<option value="'+esc(t.id)+'"'+(t===chosen?' selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select>';
  const cards=Object.values(ENCOUNTER_MONSTERS).map(m=>'<article class="monster-library-card"><div class="monster-library-art">'+encounterSprite(m,'idle',false,true)+'</div><h3>'+esc(m.name)+'</h3><p class="monster-theme">'+esc(m.theme)+'</p><p class="muted small">'+esc(m.description)+'</p><p class="muted small"><b>Personality:</b> '+esc(m.personality)+'</p><button type="button" class="btn ghost small" data-monster-preview="'+esc(m.id)+'">Preview dialogue</button></article>').join('');
  show(back+'<h1>Monster Portal</h1><p class="muted small">Developer access · all encounter administration in one place. Team members only see their own active monster and shared encounter history.</p>'+
    (chosen?'<section class="acct-sec monster-policy"><h2>Team encounter settings</h2>'+select+'<div id="monster-team-settings"></div><p id="monster-portal-status" role="status" class="muted small">'+esc(notice)+'</p></section>':'<p class="note">No active teams available.</p>')+
    '<section class="acct-sec"><h2>Bestiary · '+Object.keys(ENCOUNTER_MONSTERS).length+' monsters</h2><p class="muted small">Original 32-bit JRPG artwork. Select any monster for a dialogue and battle-state preview without affecting live encounters.</p><div id="monster-preview" class="monster-preview" hidden></div><div class="monster-library">'+cards+'</div></section>');
  const preview=app.querySelector('#monster-preview');
  app.querySelectorAll('[data-monster-preview]').forEach(b=>b.onclick=()=>{
    const m=ENCOUNTER_MONSTERS[b.dataset.monsterPreview];if(!m)return;
    preview.hidden=false;
    preview.innerHTML='<div class="monster-preview-top"><h3>'+esc(m.name)+'</h3><button class="btn ghost small" id="close-monster-preview" type="button">Close</button></div><button type="button" class="btn ghost small" id="preview-monster-cry">Hear monster cry</button><p class="muted small" role="status" id="monster-cry-status"></p><label for="monster-preview-state">Preview state</label><select id="monster-preview-state"><option value="0">Introduction / idle</option><option value="1">Damaged</option><option value="2">Enraged</option><option value="3">Victory / reward</option><option value="4">Survived the week</option></select><div class="encounter-arena" id="monster-preview-arena"></div><div id="monster-preview-dialog"></div>';
    const state=preview.querySelector('#monster-preview-state'),draw=()=>{
      const n=Number(state.value);
      preview.querySelector('#monster-preview-arena').innerHTML=encounterSprite(m,['idle','damaged','enraged','defeated','idle'][n],false);
      preview.querySelector('#monster-preview-dialog').innerHTML=encounterDialog(m,m.lines[n]);
    };
    state.onchange=draw;draw();preview.querySelector('#preview-monster-cry').onclick=async()=>{const audio=globalThis.RootTrainerAudio;const status=preview.querySelector('#monster-cry-status');status.textContent=!audio?.enabled()?'Enable sound effects in Account to listen.':await audio.preview('cry-'+m.id)?'Cry played.':'Sound unavailable on this device.';};preview.querySelector('#close-monster-preview').onclick=()=>{preview.hidden=true;preview.replaceChildren();b.focus();};
    preview.scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});state.focus({preventScroll:true});
  });
  if(!chosen)return;
  const teamSelect=app.querySelector('#monster-team'),settingsBox=app.querySelector('#monster-team-settings'),status=app.querySelector('#monster-portal-status');
  const checked=v=>v?' checked':'',number=(id,label,value,min,max)=>'<label>'+esc(label)+'<input type="number" id="'+id+'" value="'+Number(value)+'" min="'+min+'" max="'+max+'" step="1" required></label>';
  function drawTeam(team){
    const p=team.settings,current=team.current,m=current&&ENCOUNTER_MONSTERS[current.monster];
    settingsBox.innerHTML='<p class="muted small">Encounter status: <b>'+ (team.enabled?'Enabled':'Disabled')+'</b>'+(current?' · Last recorded fight: '+esc(m?.name||current.monster)+' · '+esc(current.week)+' · '+Number(current.hp).toLocaleString()+'/'+Number(current.maxHp).toLocaleString()+' HP':' · No fight started')+'</p>'+
      '<form id="monster-settings-form"><fieldset class="monster-fieldset"><label class="feature-choice"><input type="checkbox" id="monster-enabled"'+checked(team.enabled)+'><span>Enable Weekly Encounters</span></label><p class="muted small">Shared health may reveal activity in a small team. Individual damage totals are never published.</p>'+
      '<h3>Next encounter</h3><label>Next boss<select id="monster-next"><option value="auto">Automatic rotation / rematch</option>'+Object.values(ENCOUNTER_MONSTERS).map(m=>'<option value="'+esc(m.id)+'"'+(m.id===p.nextMonster?' selected':'')+(!p.roster.includes(m.id)?' disabled':'')+'>'+esc(m.name)+'</option>').join('')+'</select></label>'+
      '<label>Health mode<select id="monster-hp-mode"><option value="adaptive"'+(p.hpMode==='adaptive'?' selected':'')+'>Adaptive (recent team activity)</option><option value="fixed"'+(p.hpMode==='fixed'?' selected':'')+'>Fixed health</option></select></label>'+
      number('monster-fixed-hp','Fixed HP (300–25,000)',p.fixedHp,300,25000)+
      '<label class="feature-choice"><input type="checkbox" id="monster-rematches"'+checked(p.rematches)+'><span>Allow surviving monsters to return evolved</span></label>'+
      '<details class="monster-setting-group"><summary>Allowed roster · '+p.roster.length+' / '+Object.keys(ENCOUNTER_MONSTERS).length+'</summary><p class="muted small">At least one monster must remain enabled. A queued boss must be in the allowed roster.</p>'+Object.values(ENCOUNTER_MONSTERS).map(m=>'<label class="feature-choice monster-roster-choice"><input type="checkbox" data-roster="'+esc(m.id)+'"'+checked(p.roster.includes(m.id))+'><span>'+esc(m.name)+'</span></label>').join('')+'</details>'+
      '<details class="monster-setting-group"><summary>Damage and weekly limits</summary><p class="muted small">Applies to the next encounter, not the active fight. No score or accuracy effects.</p><div class="monster-number-grid">'+Object.entries({foundation:'Foundational answer',applied:'Applied answer',advanced:'Advanced answer',recall:'Confident recall',daily:'Daily completion',lesson:'Lesson completion'}).map(([k,label])=>number('monster-damage-'+k,label,p.damage[k],0,100)).join('')+'</div>'+number('monster-cap','Eligible damage cap per player / week',p.personalCap,100,3000)+'</details>'+
      '<details class="monster-setting-group"><summary>Monster taunts</summary><label class="feature-choice"><input type="checkbox" id="monster-taunts"'+checked(p.taunts)+'><span>Allow occasional JRPG taunts</span></label><p class="muted small">Only while browsing. Players can still opt out in Account; active learning is never interrupted. The chance remains 5% per safe navigation.</p>'+number('monster-cooldown','Minimum minutes between taunts',p.cooldownMinutes,45,1440)+number('monster-daily-limit','Maximum taunts per Eastern day',p.dailyLimit,0,3)+'</details>'+
      '<details class="monster-setting-group"><summary>Loot and protection rules</summary><p class="muted small">Team victories award existing relics and personal charges, capped at three per item. Relic effects stay unranked; no individual score or learning-record penalties. These safety rules are not adjustable.</p></details>'+
      '<p class="muted small">Roster, queued boss, HP and damage settings apply to a newly created encounter. Enablement and taunt limits take effect immediately. Existing fights and trophies are preserved.</p><button type="submit" class="btn ok wide" id="save-monster-settings">Save monster settings</button></fieldset></form>';
    const form=settingsBox.querySelector('form'),next=form.querySelector('#monster-next'),hpMode=form.querySelector('#monster-hp-mode'),fixed=form.querySelector('#monster-fixed-hp');
    const roster=()=>[...form.querySelectorAll('[data-roster]:checked')].map(x=>x.dataset.roster);
    const updateRoster=()=>{
      const selected=roster();for(const option of next.options)option.disabled=option.value!=='auto'&&!selected.includes(option.value);
      if(!selected.includes(next.value)&&next.value!=='auto')next.value='auto';
      form.querySelector('.monster-setting-group summary').textContent='Allowed roster · '+selected.length+' / '+Object.keys(ENCOUNTER_MONSTERS).length;
    };
    form.querySelectorAll('[data-roster]').forEach(b=>b.onchange=updateRoster);
    // Keep the fixed value editable and validated even in adaptive mode, so switching is predictable.
    form.onsubmit=async e=>{
      e.preventDefault();const selected=roster();if(!selected.length){status.textContent='Keep at least one monster in the roster.';return;}
      const get=id=>form.querySelector('#'+id),enabled=get('monster-enabled').checked;
      if(enabled&&!team.enabled&&!confirm('Enable shared monster health for this team? In a small team, changes may reveal participation. Individual damage stays private.'))return;
      const payload={team:team.id,enabled,settings:{roster:selected,nextMonster:next.value,hpMode:hpMode.value,fixedHp:fixed.valueAsNumber,rematches:get('monster-rematches').checked,taunts:get('monster-taunts').checked,cooldownMinutes:get('monster-cooldown').valueAsNumber,dailyLimit:get('monster-daily-limit').valueAsNumber,personalCap:get('monster-cap').valueAsNumber,damage:Object.fromEntries(['foundation','applied','advanced','recall','daily','lesson'].map(k=>[k,get('monster-damage-'+k).valueAsNumber]))}};
      form.querySelector('fieldset').disabled=true;teamSelect.disabled=true;status.textContent='Saving…';
      try{const out=await adminApi('/teams/monsters','POST',payload);if(!active())return;if(!out.ok)throw Error('Could not confirm monster settings.');if(team.id===ACCOUNT.team)ACCOUNT.encounters=out.encounters===true;sound('save');await monsterPortalView(team.id,'Monster settings saved.');}
      catch(err){if(active()){sound('error');status.textContent=err.message;form.querySelector('fieldset').disabled=false;teamSelect.disabled=false;}}
    };
  }
  teamSelect.onchange=()=>{status.textContent='';drawTeam(teams.find(t=>t.id===teamSelect.value));};
  drawTeam(chosen);
 }catch(e){if(active()){if(e.status===403)adminDenied();else retryView('Monster Portal',e);}}
}

async function adminView(){
  stopClock();
  const account=ACCOUNT,active=beginView();
  const back='<a class="review-back" href="#/account">‹ Account</a>';
  show(back+'<h1>Team administration</h1>'+uiState('loading','Verifying developer access…'));
  try{
    // Never rely on a cached badge, URL, query string or client role. The existing
    // authenticated /teams API checks the current explicit developer grant.
    const data=await adminApi('/teams');
    if(!active())return;
    if(!data.ok||!Array.isArray(data.teams))throw Error('Could not verify administration access.');
    account.developer=true;
    show(back+'<h1>Team administration</h1><p class="muted small">Developer access · manage team policy and invitations. Changes do not switch your account to another team.</p>'+
    (ACCOUNT.developer ? '<section class="acct-sec developer-teams" id="developer-teams"><h2>Create a team</h2><p class="muted">Create a new private group. Your own team and progress stay the same.</p><form id="team-create"><label>New team name<input id="team-name" required maxlength="40" autocomplete="off" placeholder="e.g. Friends"></label><button type="submit" class="btn wide">Create team</button></form><p id="team-status" class="muted small" role="status" aria-live="polite"></p><details id="manage-teams"><summary>Manage existing teams</summary><div id="team-list"></div></details></section>' : '') +
    (ACCOUNT.developer ? '<section class="acct-sec"><h2>Invite people</h2><p class="muted">Each invite is a QR code and a link; nobody types a code.</p>' +
      (ACCOUNT.developer ? '<label>Destination team<select id="invite-team" disabled><option value="">Loading teams…</option></select></label><p class="muted small">Invitations join the selected team only. Your own team does not change.</p>' : '') +
      '<div class="row-btns"><button id="inv-one" class="btn"' + (ACCOUNT.developer ? ' disabled' : '') + '>Invite one person</button><button id="inv-room" class="btn ghost"' + (ACCOUNT.developer ? ' disabled' : '') + '>Room invite</button></div>' +
      '<div class="room-opts"><label>Seats <input id="room-uses" type="number" min="2" max="100" value="25"></label><label>Open for <select id="room-min"><option value="15">15 min</option><option value="30">30 min</option><option value="60" selected>1 hour</option><option value="120">2 hours</option><option value="240">4 hours</option></select></label></div>' +
      '<div id="invites" class="invites" aria-live="polite"></div></section>' : '') +
      '<p class="muted small">Personal sign-in, recovery and account deletion remain in Account.</p>');
  }catch(e){
    if(!active())return;
    if(e.status===403){adminDenied();return;}
    retryView('Team administration',e);return;
  }
  if (ACCOUNT.developer) {
    const account = ACCOUNT, one = document.getElementById('inv-one'), many = document.getElementById('inv-room');
    const selector = document.getElementById('invite-team'), box = document.getElementById('invites');
    let busy = false;
    const active = () => one.isConnected && ACCOUNT === account;
    const buttons = () => { const disabled = busy || !!selector && !selector.value; one.disabled = many.disabled = disabled; if (selector) selector.disabled = busy || !selector.value; };
    const make = async room => {
      if (busy || !active() || (selector && !selector.value)) return;
      const team = selector?.value;
      busy = true; buttons();
      try {
        const body = room ? { kind: 'room', uses: Number(document.getElementById('room-uses').value), minutes: Number(document.getElementById('room-min').value) } : { kind: 'personal' };
        if (team) body.team = team;
        const r = await adminApi('/invites', 'POST', body);
        if (!active()) return;sound('save');
        const label = team ? selector.selectedOptions[0]?.textContent || team : '';
        const destination = team ? 'Joins ' + label + ' only. ' : '';
        qrSheet(location.origin + '/#join=' + r.code, (room ? 'Room invite' : 'Invite one person') + (team ? ' · ' + label : ''),
          destination + (room ? 'Up to ' + r.invite.max + ' people can join until ' + clock(r.invite.expires) + '. Put it on screen or send the link.' : 'Works once, for 7 days. Send the link to one person, or let them scan it.'), room);
        loadInvites();
      } catch (e) { if (active()) toast(e.message); }
      finally { busy = false; if (active()) buttons(); }
    };
    one.onclick = () => make(false);
    many.onclick = () => make(true);
    if (selector) {
      selector.onchange = () => { box.textContent = ''; buttons(); loadInvites(); };
      let refreshId = 0;
      const refreshTeams = async preferred => {
        const requestId = ++refreshId;
        selector.disabled = one.disabled = many.disabled = true;
        box.textContent = '';
        try {
          const r = await adminApi('/invites/teams');
          if (!active() || requestId !== refreshId) return;
          selector.replaceChildren(...r.teams.map(team => new Option(r.labels?.[team] || team, team)));
          selector.value = r.teams.includes(preferred) ? preferred : r.teams.includes(account.team) ? account.team : '';
          buttons(); loadInvites();
        } catch { if (active() && requestId === refreshId) { selector.replaceChildren(new Option('Teams unavailable', '')); box.textContent = 'Could not load teams. Refresh Team administration to try again.'; } }
      };
      refreshTeams(account.team);
      wireManageTeams(refreshTeams, selector, () => busy);
    } else loadInvites();
  }
}

function accountView() {
  const account = ACCOUNT, active = beginView();
  show('<h1>Account</h1><p><b>' + esc(ACCOUNT.name) + '</b> <span id="account-role"></span></p><p class="muted">Current team: <b id="account-team-name">' + esc(ACCOUNT.teamName || ACCOUNT.team || 'Unavailable — refresh to check') + '</b></p>' +
    '<a class="ref-entry account-progress" href="#/progress"><span aria-hidden="true">▤</span><span><b>My progress</b><small>Private learning records and earned awards</small></span><span aria-hidden="true">›</span></a>'+
    '<details class="acct-sec" id="account-details"><summary>Account details</summary><label>Player ID<input id="account-player-id" readonly value="' + esc(ACCOUNT.id || '') + '" placeholder="Refresh to load your ID"></label><button id="copy-player-id" class="btn ghost" type="button"' + (ACCOUNT.id ? '' : ' disabled') + '>Copy player ID</button>' +
    '</details>' +
    '<section class="acct-sec team-policy" aria-labelledby="account-policy-title"><h2 id="account-policy-title">Team policy</h2><div id="account-policy" role="status">Checking current team policy…</div><button class="btn ghost" id="policy-retry" type="button" hidden>Retry policy</button></section>'+
    '<div id="account-admin-entry"></div><div id="account-relic-entry"></div>'+duelPreferenceControl()+
    '<section class="acct-sec accessibility-settings"><h2>Accessibility preferences</h2><label class="haptic-choice"><input type="checkbox" data-sound-toggle><span>Sound effects</span></label><p class="muted small">Original retro game cues, including monster cries. Off by default, saved on this device. No background music.</p><p class="muted small" data-sound-status role="status"></p><details><summary>Sound preview library</summary><label>Choose a cue<select data-sound-picker aria-label="Choose a sound"></select></label><button type="button" class="btn ghost small" data-sound-preview disabled>Preview sound</button></details><label class="haptic-choice"><input type="checkbox" id="haptic-toggle"'+(hapticEnabled?' checked':'')+'><span>Haptic feedback</span></label><p class="muted small">Vibration for answer feedback, on supported devices. Independent of sound and reduced motion. Saved in this browser.</p><p id="haptic-status" class="muted small" role="status"></p><p class="muted small">RootTrainer respects your device’s reduced-motion preference and browser text size.</p></section>'+
    intrusionPreferenceHtml()+ '<section class="acct-sec"><h2>Offline learning</h2><p class="muted small">Download authorized learning materials for this tab on a trusted device. No ranked rounds or team records are saved.</p><a class="btn ghost" href="/offline.html">Open offline learning</a></section>'+ 
    '<section class="acct-sec account-security" aria-labelledby="account-security-title"><h2 id="account-security-title">Sign-in and security</h2><p class="muted small">Keep at least one safe way to sign in. Manage this account, not your team.</p>'+
    (PASSKEYS ? '<section class="security-group"><h3>Passkeys</h3><p class="muted">Sign in with your fingerprint, face or PIN instead of a code. Passkeys saved to Microsoft, Google or Apple follow you to your other devices.</p><ul id="passkeys" class="invite-list"><li class="muted">Loading passkeys…</li></ul><p id="passkey-status" class="muted small" role="status"></p><button type="button" class="btn ghost" id="passkey-retry" hidden>Retry passkeys</button><button id="add-passkey" class="btn ghost">Add a passkey</button></section>' : '<p class="muted small">Passkeys are not available in this browser. Use a device link or recovery code.</p>') +
    '<section class="security-group"><h3>Link a device</h3><p class="muted">Sign in on your phone or another computer by scanning a code. It works once, for 5 minutes.</p><button id="link-dev" class="btn ghost">Show sign-in code</button></section>' +
    '<section class="security-group"><h3>Recovery code</h3><p class="muted">A backup for when you can’t use a passkey or another device. Lost it, or think someone else has it? Make a new one. The old code stops working and your other devices are signed out.</p><button id="rotate" class="btn ghost">New recovery code</button></section>' +
    '<section class="security-group"><h3>Sessions</h3><button id="logout" class="btn ghost">Sign out</button> <button id="logout-all" class="btn ghost">Sign out everywhere</button><p class="muted">Before signing out, make sure you can get back in: another signed-in device (Link a device) or your recovery code.</p></section></section>' +
    '<section class="acct-sec"><h2>Personal data</h2><p class="muted small">Download a JSON file of your own account and learning records. Some older history and browser-only data are not included. Keep this file private.</p><a class="btn ghost" href="/api/auth/privacy/export" download="roottrainer-personal-data.json">Download my data</a></section>' +
    '<section class="acct-sec danger"><h2>Delete account</h2><p class="muted">Removes your account, progress, achievements and Prestige from this team. Past daily and duel scores stay on the boards as “Former player”. This can’t be undone.</p>' +
    '<label>Type your display name to confirm<input id="confirm-name" autocomplete="off"></label><button id="delete" class="btn danger">Delete my account</button></section>' +
    '<p class="muted small">RootTrainer is voluntary and for fun. Scores are not a measure of job performance.</p>' + LEGAL_LINK);
  globalThis.RootTrainerAudio?.wireControls(app);
  const haptic=app.querySelector('#haptic-toggle'),hapticStatus=app.querySelector('#haptic-status');
  haptic.onchange=()=>{const saved=setHaptics(haptic.checked);hapticStatus.textContent=saved?'Preference saved on this device.':'Preference applied for this visit; browser storage is unavailable.';};
  const policy=app.querySelector('#account-policy'),retryPolicy=app.querySelector('#policy-retry'),adminEntry=app.querySelector('#account-admin-entry');
  const refreshPolicy=async()=>{
    retryPolicy.hidden=true;adminEntry.replaceChildren();app.querySelector('#account-role').textContent='';policy.textContent='Checking current team policy…';
    try{
      const current=await api('/auth/me');
      if(!active())return;
      if(current.id!==account.id||!current.features)throw Error('Account policy unavailable.');
      account.features=current.features;account.encounters=current.encounters===true;account.developer=current.developer===true;account.owner=current.owner===true;
      account.teamName=current.teamName||current.team;
      if(account.encounters){wireIntrusionPreference(account,active);app.querySelector('#account-relic-entry').innerHTML='<a class="ref-entry" href="#/relics"><span aria-hidden="true">✦</span><span><b>Relics &amp; Enchantments</b><small>Personal inventory and protection settings</small></span><span aria-hidden="true">›</span></a>';}else{app.querySelector('#monster-intrusion-settings').hidden=true;app.querySelector('#account-relic-entry').replaceChildren();}
      app.querySelector('#account-team-name').textContent=account.teamName;
      app.querySelector('#account-role').innerHTML=account.developer?'<span class="pill">Developer</span>':'';
      const duelNav=app.querySelector('.bottomnav a[href="#/duels"]');if(!canLearn('duels')&&duelNav)duelNav.remove();
      policy.innerHTML=teamPolicyHtml(current);
      if(account.developer)adminEntry.innerHTML='<a class="ref-entry account-admin" href="#/account/admin"><span aria-hidden="true">⚙</span><span><b>Team administration</b><small>Developer access · teams, invitations and learning policy</small></span><span aria-hidden="true">›</span></a>'+'<a class="ref-entry account-admin monster-portal-link" href="#/account/monsters"><span aria-hidden="true">🐉</span><span><b>Monster Portal</b><small>Developer access · bestiary and encounter settings</small></span><span aria-hidden="true">›</span></a>';
    }catch(e){if(active()){policy.textContent='Could not verify current team policy. Try again.';retryPolicy.hidden=false;}}
  };
  retryPolicy.onclick=refreshPolicy;refreshPolicy();wireDuelPreference(active);
  const out = message => { if (ACCOUNT !== account) return; globalThis.OfflineStore?.invalidate(); roundPointer(account, null); ACCOUNT = null; if (message) { try { sessionStorage.setItem('rt-toast', message); } catch {} } history.replaceState(null, '', '/'); location.reload(); };
  const idInput = document.getElementById('account-player-id');
  document.getElementById('copy-player-id').onclick = async () => {
    if (!idInput.value) return;
    try { await navigator.clipboard.writeText(idInput.value); sound('copy');toast('Player ID copied.'); }
    catch { idInput.focus(); idInput.select(); toast('Player ID selected. Copy it manually.'); }
  };
  if (PASSKEYS) {
    const list = document.getElementById('passkeys');
    const draw = keys => {
      if (!active() || !list.isConnected) return;
      list.innerHTML = keys.length ? keys.map(k => '<li><span><b>' + esc(k.label) + '</b><br><span class="muted small">Added ' + esc(clock(k.created)) + (k.used ? ' · last used ' + esc(clock(k.used)) : '') + '</span></span><button class="btn ghost small" data-rm="' + esc(k.cred) + '">Remove</button></li>').join('') : '<li class="muted">No passkeys yet.</li>';
      list.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { if (!confirm('Remove this passkey? It won’t sign you in here any more.')) return; try { draw((await api('/auth/passkey/remove', 'POST', { cred: b.dataset.rm })).passkeys); } catch (e) { if (active()) toast(e.message); } });
    };
    const retry=document.getElementById('passkey-retry'),status=document.getElementById('passkey-status');
    const refresh=async()=>{retry.hidden=true;status.textContent='Loading passkeys…';try{const r=await api('/auth/passkeys');if(active()){draw(r.passkeys);status.textContent='';}}catch(e){if(active()){list.replaceChildren();status.textContent='Could not load passkeys.';retry.hidden=false;}}};
    retry.onclick=refresh;refresh();
    document.getElementById('add-passkey').onclick = async () => { try { draw((await savePasskey()).passkeys); if (active()) {sound('save');toast('Passkey saved.');} } catch (e) { if (active()) toast(passkeyError(e)); } };
  }
  document.getElementById('link-dev').onclick = async () => {
    const active = viewGuard();
    try { const r = await api('/auth/link', 'POST', {}); if (!active()) return; qrSheet(location.origin + '/#link=' + r.code, 'Sign in on another device', 'Scan with the other device’s camera. Works once, until ' + clock(r.expires) + '. Don’t share it: it signs in as you.', false); }
    catch (e) { if (active()) toast(e.message); }
  };
  document.getElementById('logout').onclick = async () => { try { globalThis.OfflineStore?.invalidate(); await api('/auth/logout', 'POST', {}); out(); } catch (e) { if (active()) toast(e.message); } };
  document.getElementById('logout-all').onclick = async () => { if (!confirm('Sign out on every device, including this one?')) return; try { globalThis.OfflineStore?.invalidate(); await api('/auth/logout-all', 'POST', {}); out(); } catch (e) { if (active()) toast(e.message); } };
  document.getElementById('rotate').onclick = async () => {
    if (!confirm('Make a new recovery code? Your current code will stop working and other devices will be signed out.')) return;
    try { const r = await api('/auth/recovery', 'POST', {}); if (!active()) return; show(recoveryHtml(r.recovery, 'Your new recovery code', 'I saved it')); wireRecovery(r.recovery, accountView); } catch (e) { if (active()) toast(e.message); }
  };
  document.getElementById('delete').onclick = async () => {
    const confirmName = document.getElementById('confirm-name').value;
    if (confirmName !== ACCOUNT.name) return toast('Type your display name exactly to confirm.');
    try { await api('/auth/delete', 'POST', { confirm: confirmName }); out('Your account was deleted.'); } catch (e) { if (active()) toast(e.message); }
  };
}
async function boot() {
  AUTH_STATE = 'checking';
  takePending();
  beginView();
  showBare(uiState('loading','Checking your session…'));
  try {
    const { res, out } = await requestJson('/api/auth/me');
    // Hash changes while checking intentionally do not start login or private views.
    if (AUTH_STATE !== 'checking') return;
    if (res.ok && out.ok && out.id) {ACCOUNT = out;globalThis.OfflineStore?.observe(out);}
    else if (res.status === 401 && out.signIn) {globalThis.OfflineStore?.invalidate();ACCOUNT = null;}
    else throw connectionError('Could not verify your session. Try again.');
  } catch (e) {
    AUTH_STATE = 'retry';
    showBare('<h1>Connection unavailable</h1>'+uiRetry('Could not verify your session. You have not been signed out.','session-retry')+'<p><a href="/offline.html">Open previously downloaded learning materials</a></p>');
    app.querySelector('#session-retry').onclick = boot;
    return;
  }
  AUTH_STATE = 'ready';
  if (ACCOUNT && (PENDING.join || PENDING.link)) { delete PENDING.join; delete PENDING.link; setTimeout(() => toast('You’re already signed in on this device.'), 300); }
  route();
  try { const note = sessionStorage.getItem('rt-toast'); if (note) { sessionStorage.removeItem('rt-toast'); toast(note); } } catch {}
}
window.addEventListener('hashchange', () => {
  // An invite or sign-in link opened in a tab that already has RootTrainer: only the hash changes, no reload.
  if (/^#(join|link)=/.test(location.hash)) {
    takePending();
    if (ACCOUNT) { delete PENDING.join; delete PENDING.link; toast('You’re already signed in on this device.'); }
  }
  route();
});
boot();

// Revalidate sensitive pages on foreground return, not on a polling timer.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !ACCOUNT || SHEET) return;
  if (['', '#/', '#/leaderboard', '#/achievements', '#/duels', '#/review', '#/progress', '#/account/admin', '#/account/monsters', '#/playbooks'].includes(location.hash) || /^#\/(?:duel|topic|lessons|playbooks)\//.test(location.hash)) route();
  else if (location.hash === '#/play' && R?.done) {
    const account = ACCOUNT, active = viewGuard(), before = competition();
    api('/auth/me').then(() => { if (active() && ACCOUNT === account && competition() !== before && R?.done) render(); }).catch(() => {});
  }
});
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('/sw.js').catch(()=>{});
