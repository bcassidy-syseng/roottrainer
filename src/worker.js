import {TERMS_REGISTRY,currentTerms,termsDocument,termsAllows} from './terms.js';
import {securityResponse} from './security-disclosure.js';
import {teamExport} from './privacy-export.js';
import { DurableObject } from 'cloudflare:workers';
import { Hub, easternDay } from './hub.js';
import { POOL, BANK } from './questions.js';
import { Accounts, sessionCookie, readCookie, expiredCookie, sameKey } from './accounts.js';
import { projectBoard, projectPersonal, privateTeamProgress } from './competition.js';
import {lessonSummary} from './lesson-progress.js';
import {achievementPresentation} from './achievement-presentation.js';

// Not exported: workerd treats every named export of the entry module as an entrypoint (class or handler only).
const BUILD = 'roottrainer-0.1';
export class TriviaHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.hub = new Hub({ storage: ctx.storage, bank: BANK });
    this.accounts = new Accounts(ctx.storage, env);
  }
  /** Once per Eastern day, on the first request: settle yesterday's daily challenge (in place of a cron). */
  async dailyTick() {
    const today = easternDay(Date.now());
    if (this.settled === today) return;
    this.settled = today;
    try { await this.hub.morning(); } catch (e) { this.settled = null; console.error('RootTrainer daily settle failed:', e); }
  }
  async fetch(request) {
    // Serialize object-local operations: deletion must not interleave with a
    // previously authorized write. No cross-object calls occur under this lock.
    if(typeof this.ctx.blockConcurrencyWhile==='function')
      return this.ctx.blockConcurrencyWhile(()=>this.dispatch(request));
    return this.dispatch(request);
  }
  async dispatch(request) {
    const url = new URL(request.url), p = url.pathname, body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    if (p.startsWith('/auth/')) return Response.json(await this.accounts.handle(p, body));
    if(p==='/privacy/recovery/reset'&&request.method==='POST'){
      if(this.env.ROOTTRAINER_RECOVERY_HOLD!=='1'||!/^\d{20}$/.test(body.id||''))return Response.json({ok:false},{status:403});
      await this.hub.storage.put('deleted:'+body.id,{phase:0,cursor:null});
      return Response.json({ok:true});
    }
    if (p === '/forget' && request.method === 'POST') return Response.json(await this.hub.forget(body.id));
    const who = url.searchParams.get('id') || '';
    if(who&&await this.hub.storage.get('deleted:'+who))return Response.json({ok:false,error:'Account removed.',gone:true},{status:403});
    if(p==='/duel/new'&&body.to&&await this.hub.storage.get('deleted:'+body.to))return Response.json({error:'That player is no longer available.'});
    if (p === '/privacy/export' && request.method === 'GET') return Response.json({ok:true,data:await teamExport(this.hub.storage,who)});
    await this.dailyTick();
    if (p === '/categories') return Response.json({ categories: this.hub.categories() });
    if (p === '/me') return Response.json(await this.hub.me(who,body.retention===true));
    if (p === '/progress') return Response.json(await this.hub.personalProgress(who,body.retention===true));
    if (p === '/retention' && request.method==='GET') return Response.json(await this.hub.retention(who));
    if (p === '/prestige/claim' && request.method === 'POST') return Response.json(await this.hub.claimPrestige(who, body.category, body.expectedRank));
    if (p === '/prestige/equip' && request.method === 'POST') return Response.json(await this.hub.equipPrestige(who, body.category, body.rank));
    if (p === '/boards') return Response.json(await this.hub.boards(who));
    if (p === '/team-progress') return Response.json(await this.hub.teamProgress());
    if (p === '/achievements') return Response.json(await this.hub.achievements(who));
    if (p === '/morning') return Response.json(await this.hub.morning());
    if (p === '/start') return Response.json(await this.hub.start(who, url.searchParams.get('name') || '', String(body.category || ''), body.from === undefined || body.from === null ? undefined : String(body.from), body.replace ? String(body.replace) : undefined, body.tier === undefined ? 'all' : body.tier, body.reviewRound));
    if (p === '/last') return Response.json(await this.hub.lastResult(who));
    if (p === '/duel/preference') return Response.json(await this.hub.duelPreference(who,body.enabled));
    if (p === '/duels') return Response.json(await this.hub.duels(who, body.directory));
    if (p === '/duel/new') return Response.json(await this.hub.createDuel(who, url.searchParams.get('name') || '', body.to, body.category, body.rematchOf, body.recipient));
    if (p === '/duel/get') return Response.json(await this.hub.duel(who, String(body.id || '')));
    if (p === '/duel/decline') return Response.json(await this.hub.declineDuel(who, String(body.id || '')));
    if (p === '/report') return Response.json(await this.hub.report(who, url.searchParams.get('name') || '', String(body.id || ''), String(body.reason || ''), body.note));
    if (p === '/admin/reports') return Response.json(await this.hub.adminReports());
    if (p === '/admin/moderate') return Response.json(await this.hub.moderate(body.id, String(body.action || '')));
    if (p === '/ready') return Response.json(await this.hub.ready(who, String(body.round || '')));
    if (p === '/open') return Response.json(await this.hub.resume(who));
    if (p === '/answer') return Response.json(await this.hub.answer(who, String(body.round || ''), Number(body.n), body.choice === null || body.choice === undefined ? null : Number(body.choice), body.guess === true));
    return new Response('Not found', { status: 404 });
  }
}

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', ...headers } });
const MAX_BODY = 16384;
/** The request's JSON body, read with a hard size cap (Content-Length can be absent or wrong). */
async function readJson(request) {
  if (!request.body) return {};
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) { await reader.cancel().catch(() => {}); throw Object.assign(new Error('too large'), { status: 413 }); }
    chunks.push(value);
  }
  if (!size) return {};
  const buf = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { buf.set(c, at); at += c.byteLength; }
  try { const v = JSON.parse(new TextDecoder().decode(buf)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  catch { return {}; }
}
export default {
  async fetch(request, env, ctx) {
    try { return await route(request, env, new URL(request.url),ctx); }
    catch (error) {
      if (error && error.status === 413) return json({ error: 'Request too large.' }, 413);
      console.error('RootTrainer request failed', error && error.message);
      return json({ error: 'Something went wrong. Try again.' }, 500);
    }
  }
};
async function route(request, env, url,ctx) {
  const p = url.pathname;
  if(p==='/.well-known/security.txt')return securityResponse(request,env);
  if(p==='/api/legal/terms'&&request.method==='GET')return json({terms:currentTerms()});
  if(p==='/api/legal/terms/document'&&request.method==='GET'){
    const doc=termsDocument(TERMS_REGISTRY,url.searchParams.get('version'));
    if(!doc)return json({error:'Approved Terms not found.'},404);
    return new Response(doc.text,{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Strict-Transport-Security':'max-age=31536000; includeSubDomains'}});
  }
  const recoveryHold=env.ROOTTRAINER_RECOVERY_HOLD==='1';
  const incidentHold=env.ROOTTRAINER_INCIDENT_HOLD==='1';
  const hold=recoveryHold||incidentHold;
  const recoveryAdmin=['/api/admin/deletions','/api/admin/members/remove','/api/admin/recovery/ledger','/api/admin/recovery/reconcile','/api/admin/maintenance/preview','/api/admin/maintenance/run'];
  // Maintenance hold blocks new sign-ins, protected assets and all ordinary
  // server writes/reads. Public static documentation remains reachable.
  const incidentAdmin=['/api/admin/incident/account'];
  const permittedDuringHold=incidentAdmin.includes(p)||(!incidentHold&&recoveryHold&&recoveryAdmin.includes(p));
  if(hold&&((p.startsWith('/api/')&&p!=='/api/health'&&!permittedDuringHold)||p==='/lessons.mjs'||p==='/reference.mjs'))
    return json({error:'RootTrainer is temporarily unavailable for maintenance.'},503,{'Retry-After':'300'});
  const auth = (path, body) => env.HUB.get(env.HUB.idFromName('accounts:v1')).fetch('https://hub'+path,{method:'POST',body:JSON.stringify(body)}).then(r=>r.json());
  // Protected learning assets must run through this Worker before the assets binding.
  const learningAsset = p === '/lessons.mjs' ? 'lessons' : p === '/reference.mjs' ? 'reference' : null;
  if (learningAsset) {
    const me = await auth('/auth/session', { token: readCookie(request) });
    if (!me.ok) return json({ error: 'Sign in to RootTrainer.' }, 401);
    if(me.terms?.required)return json({error:'Review the current Terms before continuing.',terms:me.terms},428);
    if (!me.features?.[learningAsset]) return json({ error: 'This learning feature is disabled for your team.' }, 403);
    if (!env.ASSETS) return json({ error: 'Not found' }, 404);
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'private, no-store');
    headers.set('Vary', 'Cookie');
    headers.delete('ETag');
    return new Response(response.body, { status: response.status, headers });
  }
  if (p.startsWith('/api/') && request.method === 'POST') {
    const size=Number(request.headers.get('Content-Length')||0);
    if(size>MAX_BODY)return json({error:'Request too large.'},413);
    const type=request.headers.get('Content-Type')||'';
    // A body is present when Content-Length says so, or when it's absent (chunked). workerd gives an empty POST a non-null body.
    const declared=request.headers.get('Content-Length');
    if((size>0||(declared===null&&request.body))&&!type.startsWith('application/json'))return json({error:'Expected JSON.'},415);
  }
  if (p === '/api/health') return json({ ok: true, build: BUILD, bank: BANK, questions: Object.fromEntries(Object.entries(POOL.byCategory).map(([k, v]) => [k, v.length])) });
  if (!p.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: 'Not found' }, 404);
  // CSRF: cookie-authenticated writes must come from this origin. Admin calls use a bearer key, not a cookie.
  if (request.method !== 'GET' && (request.method !== 'POST' || (!p.startsWith('/api/admin/') && request.headers.get('Origin') !== url.origin))) return json({error:'Invalid request origin or method.'},403);
  if (p === '/api/auth/join' && request.method === 'POST') {
    const body=await readJson(request);
    const out=await auth('/auth/join',{name:body.name,invite:body.invite,acceptance:body.acceptance,ip:request.headers.get('CF-Connecting-IP') || 'local'});
    if (!out.ok) return json({error:out.error,...(out.terms?{terms:out.terms}:{})},out.status || 403);
    return json({ok:true,name:out.name,team:out.team,recovery:out.recovery,...(out.owner?{owner:true}:{})},201,{'Set-Cookie':sessionCookie(out.token)});
  }
  if (p === '/api/auth/recover' && request.method === 'POST') {
    const body=await readJson(request);
    const out=await auth('/auth/recover',{recovery:body.recovery,ip:request.headers.get('CF-Connecting-IP') || 'local'});
    if (!out.ok) return json({error:out.error},out.status || 403);
    return json({ok:true,name:out.name,team:out.team},200,{'Set-Cookie':sessionCookie(out.token)});
  }
  // Passkeys are bound to one site. Pinned in config (wrangler.jsonc vars; .dev.vars for local), not taken from the
  // request: wrangler dev rewrites the host to the production route, and a Host header shouldn't decide it anyway.
  const site = { rpId: env.PASSKEY_RP_ID || url.hostname, origin: env.PASSKEY_ORIGIN || url.origin };
  if (p === '/api/auth/passkey/login/options' && request.method === 'POST') { const out = await auth('/auth/passkey/login/options', { ...site, ip: request.headers.get('CF-Connecting-IP') || 'local' }); return json(out.ok ? out : { error: out.error }, out.ok ? 200 : out.status || 400); }
  if (p === '/api/auth/passkey/login' && request.method === 'POST') {
    const body = await readJson(request);
    const out = await auth('/auth/passkey/login', { ...site, credential: body.credential, ip: request.headers.get('CF-Connecting-IP') || 'local' });
    if (!out.ok) return json({ error: out.error }, out.status || 403);
    return json({ ok: true, name: out.name, team: out.team }, 200, { 'Set-Cookie': sessionCookie(out.token) });
  }
  if (p === '/api/auth/link/claim' && request.method === 'POST') {
    const body=await readJson(request);
    const out=await auth('/auth/link/claim',{link:body.link,ip:request.headers.get('CF-Connecting-IP') || 'local'});
    if (!out.ok) return json({error:out.error},out.status || 403);
    return json({ok:true,name:out.name,team:out.team},200,{'Set-Cookie':sessionCookie(out.token)});
  }
  const token=readCookie(request);
  if (p === '/api/auth/logout' && request.method === 'POST') {
    await auth('/auth/logout',{token}); return json({ok:true},200,{'Set-Cookie':expiredCookie()});
  }

  // Owner tools (moderation, team members): a bearer key, never a browser session. Fails closed when unset or short.
  if (p.startsWith('/api/admin/')) {
    const supplied = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!env.TRIVIA_ADMIN_KEY || env.TRIVIA_ADMIN_KEY.length < 32 || !(await sameKey(supplied, env.TRIVIA_ADMIN_KEY))) return json({ error: 'Not allowed.' }, 403);
    const team=url.searchParams.get('team');
    if (!/^[a-z0-9-]{1,40}$/.test(team || '')) return json({error:'Team required.'},400);
    if (p === '/api/admin/bootstrap' && request.method === 'POST') {
      const b = await readJson(request);
      const out = await auth('/auth/admin/bootstrap', { team, name: b.name, invite: b.invite, ip: request.headers.get('CF-Connecting-IP') || 'local' });
      if (!out.ok) return json({ error: out.error }, out.status || 403);
      // Never return the raw session token. Admin can securely save recovery and sign in normally.
      return json({ ok: true, name: out.name, team: out.team, recovery: out.recovery }, 201, { 'Set-Cookie': sessionCookie(out.token) });
    }
    if(p==='/api/admin/incident/account'&&request.method==='POST'){
      const b=await readJson(request);
      const out=await auth('/auth/admin/incident/account',{team,id:b.id,action:b.action});
      return json(out,out.ok?200:out.status||400);
    }
    if (p === '/api/admin/developer' && request.method === 'POST') {
      const b = await readJson(request);
      const out = await auth('/auth/admin/developer', { team, id: b.id, action: b.action });
      return json(out, out.ok ? 200 : out.status || 400);
    }
    const stub = env.HUB.get(env.HUB.idFromName('team:'+team));
    const call = (path, body) => stub.fetch('https://hub' + path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined).then(r => r.json());
    if (p === '/api/admin/reports' && request.method === 'GET') return json(await call('/admin/reports'));
    if (p === '/api/admin/reports' && request.method === 'POST') { const b = await readJson(request); const out = await call('/admin/moderate', { id: b.id, action: b.action }); return json(out, out.error ? 400 : 200); }
    if (p === '/api/admin/owner' && request.method === 'POST') { const b = await readJson(request); const out = await auth('/auth/admin/owner', { team, id: b.id }); return json(out, out.ok ? 200 : out.status || 400); }
    if (p === '/api/admin/members' && request.method === 'GET') { const out = await auth('/auth/admin/members', { team }); return json(out, out.ok ? 200 : out.status || 400); }
    if(p==='/api/admin/maintenance/preview'&&request.method==='GET'){
      const out=await auth('/auth/maintenance/preview',{});
      return json(out,out.ok?200:out.status||503);
    }
    if(p==='/api/admin/maintenance/run'&&request.method==='POST'){
      const out=await runMaintenance(env,auth,true);
      return json(out,out.ok?200:503);
    }
    if(p==='/api/admin/recovery/ledger'&&request.method==='GET'){
      const out=await auth('/auth/recovery/ledger',{team,cursor:url.searchParams.get('cursor')});
      return json(out,out.ok?200:out.status||400);
    }
    if(p==='/api/admin/recovery/reconcile'&&request.method==='POST'){
      if(!recoveryHold||incidentHold)return json({error:'Recovery hold required.'},409);
      const b=await readJson(request);
      const out=await auth('/auth/recovery/reconcile',{id:b.id,team,requested:b.requested});
      if(!out.ok)return json(out,out.status||400);
      const complete=await finishDeletion(env,auth,out);
      return json({ok:true,complete,pending:!complete},complete?200:202);
    }
    if (p === '/api/admin/deletions' && request.method === 'GET') {
      const out=await auth('/auth/admin/deletions',{team});
      return json(out,out.ok?200:out.status||400);
    }
    if (p === '/api/admin/members/remove' && request.method === 'POST') {
      const b=await readJson(request);
      const out=await auth('/auth/admin/remove',{id:String(b.id||''),team});
      if(!out.ok)return json(out,out.status||400);
      const complete=await finishDeletion(env,auth,out);
      return json(complete?{ok:true,removed:out.id}:{ok:true,pending:true,id:out.id},complete?200:202);
    }
    return json({ error: 'Not found' }, 404);
  }

  if(!token) return json({error:'Sign in to RootTrainer.',signIn:true},401);
  const me=await auth('/auth/session',{token});
  if (!me.ok) return json({error:'Sign in to RootTrainer.',signIn:true},401);
  if(!termsAllows(me.terms,p,request.method))return json({error:'Review the current Terms before continuing.',terms:me.terms},428);
  const res = await signedIn(request, env, url, p, token, me, auth);
  // Opportunistic work only after a verified session; the account object owns
  // the global throttle. No cron or additional paid infrastructure.
  if(!hold&&p==='/api/auth/me'&&request.method==='GET'&&res.ok&&typeof ctx?.waitUntil==='function')
    ctx.waitUntil(runMaintenance(env,auth,false).catch(()=>({ok:false})));
  if (p !== '/api/teams/competition') res.headers.set('X-RootTrainer-Competition-Mode', me.competitionMode || 'collaborative');
  if (me.renewed && !res.headers.has('Set-Cookie')) res.headers.append('Set-Cookie', sessionCookie(token));
  return res;
}

// Never acknowledge deletion until both objects have committed. A lost response
// leaves the account-side job available for an idempotent operator retry.
async function runMaintenance(env,auth,manual){
  try{
    const claim=await auth('/auth/maintenance/claim',{manual});
    if(!claim.ok)return {ok:false};
    if(claim.skipped)return {ok:true,skipped:true};
    if(!claim.job)return {ok:true,processed:0,pending:false};
    const complete=await finishDeletion(env,auth,claim.job);
    return {ok:true,processed:1,pending:!complete};
  }catch{return {ok:false};}
}
async function finishDeletion(env,auth,out){
  if(out.complete)return true;
  if(!out.accountReady)return false;
  try{
    if(out.needsReset){
      if(env.ROOTTRAINER_RECOVERY_HOLD!=='1')return false;
      const reset=await env.HUB.get(env.HUB.idFromName('team:'+out.team)).fetch('https://hub/privacy/recovery/reset',{method:'POST',body:JSON.stringify({id:out.id})});
      if(!reset.ok||!(await reset.json()).ok)return false;
      const ack=await auth('/auth/recovery/reset-ack',{id:out.id,team:out.team});
      if(!ack.ok)return false;
    }
    const response=await env.HUB.get(env.HUB.idFromName('team:'+out.team)).fetch('https://hub/forget',{method:'POST',body:JSON.stringify({id:out.id})});
    if(!response.ok)return false;
    const result=await response.json();
    if(result.ok!==true||result.complete!==true)return false;
    const ack=await auth('/auth/deletion/complete',{id:out.id,team:out.team});
    return ack.ok===true;
  }catch{return false;}
}
async function signedIn(request, env, url, p, token, me, auth) {
  if(p === '/api/auth/me' && request.method === 'GET') return json({ok:true,id:me.id,name:me.name,team:me.team,features:me.features,...(me.encounters?{encounters:true}:{}),competitionMode:me.competitionMode,...(me.terms?{terms:me.terms}:{}),...(me.teamName?{teamName:me.teamName}:{}),...(me.owner?{owner:true}:{}),...(me.developer?{developer:true}:{})});
  if(p==='/api/auth/terms/accept'&&request.method==='POST'){
    const b=await readJson(request),out=await auth('/auth/terms/accept',{token,acceptance:b});
    return json(out,out.ok?200:out.status||400);
  }
  if (p === '/api/auth/privacy/export' && request.method === 'GET') {
    const first=await auth('/auth/privacy/export',{token});
    if(!first.ok)return json({error:first.error,signIn:first.status===401},first.status||400);
    const stub=env.HUB.get(env.HUB.idFromName('team:'+me.team));
    const response=await stub.fetch('https://hub/privacy/export?id='+encodeURIComponent(me.id));
    if(!response.ok)return json({error:'Export unavailable. Try again.'},503);
    const team=await response.json();
    if(!team.ok)return json({error:'Export unavailable. Try again.'},503);
    // Recheck identity after reading the separate object; never release a
    // partial export if the session has been revoked in the meantime.
    const current=await auth('/auth/session',{token});
    if(!current.ok||current.id!==me.id||current.team!==me.team)return json({error:'Sign in to RootTrainer.',signIn:true},401);
    return json({schema:1,generatedAt:new Date().toISOString(),scope:'Personal records in this export; bounded history and device-only data are not exhaustive.',account:first.data,learning:team.data},200,{'Content-Disposition':'attachment; filename="roottrainer-personal-data.json"','Cache-Control':'private, no-store'});
  }
  const authed = async (path, extra = {}) => { const out = await auth(path, { token, ...extra }); return json(out.ok ? out : { error: out.error, ...(out.status===401?{signIn:true}:{}) }, out.ok ? 200 : out.status || 400); };
  // Defense in depth for the administration surface. Accounts still rechecks
  // the current grant on every operation; never accept a client-supplied role.
  if ((p==='/api/teams'||p.startsWith('/api/teams/')||p==='/api/invites'||p.startsWith('/api/invites/')) && me.developer!==true) return json({error:'Not allowed.'},403);
  if (p === '/api/auth/developer/activate' && request.method === 'POST') return json({ error: 'Developer access is assigned privately by the site administrator.' }, 403);
  if (p === '/api/auth/link' && request.method === 'POST') return authed('/auth/link');
  if (p === '/api/auth/passkeys' && request.method === 'GET') return authed('/auth/passkeys');
  if (p === '/api/auth/passkey/register/options' && request.method === 'POST') return authed('/auth/passkey/register/options', { rpId: env.PASSKEY_RP_ID || url.hostname });
  if (p === '/api/auth/passkey/register' && request.method === 'POST') { const b = await readJson(request); return authed('/auth/passkey/register', { rpId: env.PASSKEY_RP_ID || url.hostname, origin: env.PASSKEY_ORIGIN || url.origin, credential: b.credential, label: b.label }); }
  if (p === '/api/auth/passkey/remove' && request.method === 'POST') { const b = await readJson(request); return authed('/auth/passkey/remove', { cred: b.cred }); }
  if (p === '/api/teams' && request.method === 'GET') return authed('/auth/teams');
  if (p === '/api/teams/members' && request.method === 'GET') return authed('/auth/teams/members', { team: url.searchParams.get('team') });
  if (p === '/api/teams/features' && request.method === 'POST') { const b = await readJson(request); return authed('/auth/teams/features', { team: b.team, enabled: b.enabled }); }
  if (p === '/api/teams/encounters' && request.method === 'POST') { const b=await readJson(request);return authed('/auth/teams/encounters',{team:b.team,enabled:b.enabled}); }
  if (p === '/api/teams/competition' && request.method === 'POST') { const b = await readJson(request); return authed('/auth/teams/competition', { team: b.team, mode: b.mode }); }
  if (p === '/api/teams/create' && request.method === 'POST') { const b = await readJson(request); return authed('/auth/teams/create', { name: b.name }); }
  if (p === '/api/teams/update' && request.method === 'POST') { const b = await readJson(request); return authed('/auth/teams/update', { team: b.team, name: b.name, active: b.active }); }
  if (p === '/api/invites/teams' && request.method === 'GET') return authed('/auth/invites/teams');
  if (p === '/api/invites' && request.method === 'GET') return authed('/auth/invites', { team: url.searchParams.has('team') ? url.searchParams.get('team') : undefined });
  if (p === '/api/invites' && request.method === 'POST') { const b = await readJson(request); return authed('/auth/invites/create', { kind: b.kind, uses: b.uses, minutes: b.minutes, team: b.team }); }
  if (p === '/api/invites/revoke' && request.method === 'POST') { const b = await readJson(request); return authed('/auth/invites/revoke', { iid: b.iid, team: b.team }); }
  if (p === '/api/auth/recovery' && request.method === 'POST') { const out = await auth('/auth/rotate', { token }); return json(out.ok ? { ok: true, recovery: out.recovery } : { error: out.error }, out.ok ? 200 : out.status || 400); }
  if (p === '/api/auth/logout-all' && request.method === 'POST') { const out=await auth('/auth/logout-all', { token }); if(!out.ok)return json({error:out.error,signIn:out.status===401},out.status||400); return json({ ok: true }, 200, { 'Set-Cookie': expiredCookie() }); }
  if (p === '/api/auth/delete' && request.method === 'POST') {
    const b = await readJson(request);
    if (b.confirm !== me.name) return json({ error: 'Type your display name exactly to confirm.' }, 400);
    const out = await auth('/auth/delete', { token });
    if (!out.ok) return json({ error: out.error }, out.status || 400);
    const complete=await finishDeletion(env,auth,out);
    return json({ok:true,deleted:complete,pending:!complete},complete?200:202,{'Set-Cookie':expiredCookie()});
  }
  const hub = (path, body) => env.HUB.get(env.HUB.idFromName('team:'+me.team)).fetch('https://hub' + path + (path.includes('?') ? '&' : '?') + 'id=' + encodeURIComponent(me.id) + '&name=' + encodeURIComponent(me.name || ''),
    body ? { method: 'POST', body: JSON.stringify(body) } : undefined).then(r => r.json());

  const mode = me.competitionMode;
  // Never publish internal receipts, including in resumed feedback.
  const stripCombat=out=>{if(!out||typeof out!=='object')return out;const {encounterEvent,...clean}=out;for(const k of ['feedback','result','done'])if(clean[k]&&typeof clean[k]==='object')clean[k]=stripCombat(clean[k]);return clean;};
  const personal = out => projectPersonal(mode, stripCombat(out));
  const creditCombat=async out=>{
    const event=out?.encounterEvent||out?.feedback?.result?.encounterEvent;
    if(!me.encounters||!event)return true;
    try{const result=await auth('/auth/encounters/credit',{token,event});return result.ok===true;}catch{return false;}
  };
  const combatRetry=()=>json({error:'Your answer is saved. Retry to synchronize the weekly encounter.'},503);
  const denied = () => json({ error: 'This learning feature is disabled for your team.' }, 403);
  const can = id => me.features?.[id] === true;
  if (p === '/api/categories' && request.method === 'GET') return json({ ...await hub('/categories'), features: me.features, competitionMode: mode });
  if (p === '/api/me' && request.method === 'GET') return json(personal(await hub('/me',{retention:can('practice')})));
  if (p === '/api/progress' && request.method === 'GET') {
    const [progress,lessons]=await Promise.all([
      hub('/progress',{retention:can('practice')}),
      can('lessons')?auth('/auth/lessons/progress',{token}):null
    ]);
    // Recheck authenticated account and feature policy in the lesson read.
    // Never return a partial response containing private records to a revoked session.
    if(lessons&&!lessons.ok)return json({error:lessons.error,...(lessons.status===401?{signIn:true}:{})},lessons.status||400);
    return json({...progress,features:me.features,competitionMode:mode,...(lessons?{lessons:lessonSummary(lessons.progress)}:{})});
  }
  if (p === '/api/retention' && request.method === 'GET') { if(!can('practice'))return denied(); return json(await hub('/retention')); }
  if(p==='/api/playbooks'&&(request.method==='GET'||request.method==='POST')){
    if(!can('reference'))return denied();
    const id=url.searchParams.get('id');
    const action=request.method==='POST'?await readJson(request):id!==null?{action:'get',id}:undefined;
    return authed('/auth/playbooks',{action});
  }
  if(p==='/api/reference/favorites'){
    if(!can('reference'))return denied();
    const action=request.method==='POST'?await readJson(request):undefined;
    const out=await auth('/auth/reference/favorites',{token,action});
    return json(out.ok?out:{error:out.error,...(out.status===401?{signIn:true}:{})},out.ok?200:out.status||400);
  }
  if((p==='/api/offline/status'||p==='/api/offline/pack')&&request.method==='GET')return authed('/auth/offline/'+p.split('/').at(-1));
  if(p==='/api/offline/sync'&&request.method==='POST')return authed('/auth/offline/sync',{payload:await readJson(request)});
  if (p === '/api/lessons/progress') {
    if (!can('lessons')) return denied();
    const action = request.method === 'POST' ? await readJson(request) : undefined;
    const out = await auth('/auth/lessons/progress', { token, action });
    return json(out.ok ? out : { error: out.error, ...(out.status === 401 ? {signIn:true} : {}) }, out.ok ? 200 : out.status || 400);
  }
  if ((p === '/api/prestige/claim' || p === '/api/prestige/equip') && request.method === 'POST') {
    const body = await readJson(request);
    const out = await hub(p.slice(4), { category: body.category, expectedRank: body.expectedRank, rank: body.rank });
    return json(out, out.error ? 409 : 200);
  }
  if (p === '/api/boards' && request.method === 'GET') {
    const board=mode!=='competitive'&&mode!=='friendly'?{competitionMode:'collaborative'}:projectBoard(mode,await hub('/boards'));
    if(me.encounters){try{const {ok,...encounter}=await auth('/auth/encounters/view',{token});if(ok&&encounter.enabled)board.encounter=encounter;else if(!ok)board.encounterUnavailable=true;}catch{board.encounterUnavailable=true;}}
    return json(board);
  }
  if (p === '/api/team-progress' && request.method === 'GET') return json(privateTeamProgress());
  if (p === '/api/achievements' && request.method === 'GET') return json(achievementPresentation(personal(await hub('/achievements')),me.features));
  if (p === '/api/rounds/open' && request.method === 'GET') {const out=await hub('/open');if(!await creditCombat(out))return combatRetry();return json(personal(out));}
  if (p === '/api/rounds/last' && request.method === 'GET') {const out=await hub('/last');if(!await creditCombat(out))return combatRetry();return json(personal(out));}
  // Duels (NEX-199)
  const duelDirectory = async () => {
    const directory = await auth('/auth/duel-directory', { token });
    return directory.ok && directory.team === me.team ? directory.members : null;
  };
  if (p === '/api/duels' && request.method === 'GET') {
    const directory = can('duels') ? await duelDirectory() : [];
    if (can('duels') && !directory) return denied();
    const out=await hub('/duels',{directory});
    return json({...out,enabled:can('duels'),duels:out.duels.map(d=>({...d,canPlay:can('duels')&&d.canPlay}))});
  }
  // This is the caller's preference even when the team disables Duels.
  if(p==='/api/duels/preference'){
    const body=request.method==='POST'?await readJson(request):null;
    if(body&&typeof body.enabled!=='boolean')return json({error:'Invalid preference.'},400);
    return json(await hub('/duel/preference',body?{enabled:body.enabled}:{}));
  }
  if (p === '/api/duels' && request.method === 'POST') {
    if (!can('duels')) return denied();
    const body = await readJson(request);
    const directory = await duelDirectory();
    if(!directory)return denied();
    const recipient=directory.find(member=>member.id===body.to);
    const unavailable={error:'This challenge is not available right now. Try another activity or come back later.'};
    if(!recipient)return json(unavailable,400);
    const out=await hub('/duel/new',{to:recipient.id,category:body.category,rematchOf:body.rematchOf,recipient});
    return json(out,out.error?400:201);
  }
  const dm2 = p.match(/^\/api\/duels\/(d[0-9a-f]{20})(\/decline)?$/);
  if (dm2 && request.method === (dm2[2] ? 'POST' : 'GET')) {
    // Existing participants may view history and decline without starting a
    // disabled activity; new challenges and new rounds retain the feature gate.
    const out = await hub(dm2[2] ? '/duel/decline' : '/duel/get', { id: dm2[1] });
    return json(out.duel?{...out,enabled:can('duels'),duel:{...out.duel,canPlay:can('duels')&&out.duel.canPlay}}:out, out.gone ? 404 : out.error ? 400 : 200);
  }
  if (p === '/api/rounds' && request.method === 'POST') {
    const body = await readJson(request);
    if (typeof body.category !== 'string') return json({ error: 'Pick a category.' }, 400);
    const feature = body.category === 'practice' ? 'practice' : body.category === 'daily' ? 'daily' : body.category === 'duel' ? 'duels' : 'quiz';
    if (!can(feature)) return denied();
    const out = await hub('/start', { category: body.category, from: body.from, replace: body.replace, tier: body.tier, reviewRound: body.reviewRound });
    return json(out, out.error ? (out.played || out.resume || out.dailyOpen || out.conflict ? 409 : 400) : 201);
  }
  if (p === '/api/reports') return json({ error: 'Reported questions are reviewed in the Admin app now.', moved: true }, 410);
  const rq = p.match(/^\/api\/questions\/([a-z0-9-]{3,80})\/report$/);
  if (rq && request.method === 'POST') {
    const body = await readJson(request);
    const out = await hub('/report', { id: rq[1], reason: body.reason, note: body.note });
    return json(out, out.error ? 400 : 200);
  }
  const r = p.match(/^\/api\/rounds\/([0-9a-f]{24})\/next$/);
  if (r && request.method === 'POST') {
    const out = await hub('/ready', { round: r[1] });
    return json(out, out.gone ? 404 : 200);
  }
  const m = p.match(/^\/api\/rounds\/([0-9a-f]{24})\/answer$/);
  if (m && request.method === 'POST') {
    const body = await readJson(request);
    const out = await hub('/answer', { round: m[1], n: body.n, choice: body.choice, guess: body.guess === true });
    if(!await creditCombat(out))return combatRetry();
    return json(personal(out), out.gone ? 404 : out.error ? 409 : 200);
  }
  return json({ error: 'Not found' }, 404);
}
