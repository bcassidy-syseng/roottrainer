import { DurableObject } from 'cloudflare:workers';
import { Hub, easternDay } from './hub.js';
import { POOL, BANK } from './questions.js';
import { Accounts, sessionCookie, readCookie, expiredCookie, sameKey } from './accounts.js';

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
    const url = new URL(request.url), p = url.pathname, body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
    if (p.startsWith('/auth/')) return Response.json(await this.accounts.handle(p, body));
    await this.dailyTick();
    const who = url.searchParams.get('id') || '';
    if (p === '/categories') return Response.json({ categories: this.hub.categories() });
    if (p === '/me') return Response.json(await this.hub.me(who));
    if (p === '/prestige/claim' && request.method === 'POST') return Response.json(await this.hub.claimPrestige(who, body.category, body.expectedRank));
    if (p === '/prestige/equip' && request.method === 'POST') return Response.json(await this.hub.equipPrestige(who, body.category, body.rank));
    if (p === '/boards') return Response.json(await this.hub.boards(who));
    if (p === '/achievements') return Response.json(await this.hub.achievements(who));
    if (p === '/morning') return Response.json(await this.hub.morning());
    if (p === '/start') return Response.json(await this.hub.start(who, url.searchParams.get('name') || '', String(body.category || ''), body.from === undefined || body.from === null ? undefined : String(body.from), body.replace ? String(body.replace) : undefined));
    if (p === '/last') return Response.json(await this.hub.lastResult(who));
    if (p === '/duels') return Response.json(await this.hub.duels(who));
    if (p === '/duel/new') return Response.json(await this.hub.createDuel(who, url.searchParams.get('name') || '', body.to, body.category, body.rematchOf));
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

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
export default {
  async fetch(request, env) {
    try { return await route(request, env, new URL(request.url)); }
    catch (error) { console.error('RootTrainer request failed'); return json({ error: 'Something went wrong. Try again.' }, 500); }
  }
};
async function route(request, env, url) {
  const p = url.pathname;
  if (p.startsWith('/api/') && request.method === 'POST') {
    const size=Number(request.headers.get('Content-Length')||0);
    if(size>16384)return json({error:'Request too large.'},413);
    const type=request.headers.get('Content-Type')||'';
    if(size>0&&!type.startsWith('application/json'))return json({error:'Expected JSON.'},415);
  }
  if (p === '/api/health') return json({ ok: true, build: BUILD, bank: BANK, questions: Object.fromEntries(Object.entries(POOL.byCategory).map(([k, v]) => [k, v.length])) });
  if (!p.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : json({ error: 'Not found' }, 404);
  if (request.method !== 'GET' && (request.method !== 'POST' || request.headers.get('Origin') !== url.origin)) return json({error:'Invalid request origin or method.'},403);
  const auth = (path, body) => env.HUB.get(env.HUB.idFromName('accounts:v1')).fetch('https://hub'+path,{method:'POST',body:JSON.stringify(body)}).then(r=>r.json());
  if (p === '/api/auth/join' && request.method === 'POST') {
    const body=await request.json().catch(()=>({}));
    const out=await auth('/auth/join',{name:body.name,invite:body.invite,ip:request.headers.get('CF-Connecting-IP') || 'local'});
    if (!out.ok) return json({error:out.error},out.status || 403);
    return json({ok:true,name:out.name,team:out.team,recovery:out.recovery},201,{'Set-Cookie':sessionCookie(out.token)});
  }
  if (p === '/api/auth/recover' && request.method === 'POST') {
    const body=await request.json().catch(()=>({}));
    const out=await auth('/auth/recover',{recovery:body.recovery,ip:request.headers.get('CF-Connecting-IP') || 'local'});
    if (!out.ok) return json({error:out.error},out.status || 403);
    return json({ok:true,name:out.name,team:out.team},200,{'Set-Cookie':sessionCookie(out.token)});
  }
  const token=readCookie(request);
  if (p === '/api/auth/logout' && request.method === 'POST') {
    await auth('/auth/logout',{token}); return json({ok:true},200,{'Set-Cookie':expiredCookie()});
  }

  // The Admin app's server only (no Nexus sign-in here: it checked its own admin role and authenticator code).
  if (p.startsWith('/api/admin/')) {
    const supplied = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!env.TRIVIA_ADMIN_KEY || !(await sameKey(supplied, env.TRIVIA_ADMIN_KEY))) return json({ error: 'Not allowed.' }, 403);
    const team=url.searchParams.get('team');
    if (!/^[a-z0-9-]{1,40}$/.test(team || '')) return json({error:'Team required.'},400);
    const stub = env.HUB.get(env.HUB.idFromName('team:'+team));
    const call = (path, body) => stub.fetch('https://hub' + path, body ? { method: 'POST', body: JSON.stringify(body) } : undefined).then(r => r.json());
    if (p === '/api/admin/reports' && request.method === 'GET') return json(await call('/admin/reports'));
    if (p === '/api/admin/reports' && request.method === 'POST') { const b = await request.json().catch(() => ({})); const out = await call('/admin/moderate', { id: b.id, action: b.action }); return json(out, out.error ? 400 : 200); }
    return json({ error: 'Not found' }, 404);
  }

  if(!token) return json({error:'Sign in to RootTrainer.',signIn:true},401);
  const me=await auth('/auth/session',{token});
  if (!me.ok) return json({error:'Sign in to RootTrainer.',signIn:true},401);
  if(p === '/api/auth/me' && request.method === 'GET') return json({ok:true,name:me.name,team:me.team});
  const hub = (path, body) => env.HUB.get(env.HUB.idFromName('team:'+me.team)).fetch('https://hub' + path + (path.includes('?') ? '&' : '?') + 'id=' + encodeURIComponent(me.id) + '&name=' + encodeURIComponent(me.name || ''),
    body ? { method: 'POST', body: JSON.stringify(body) } : undefined).then(r => r.json());

  if (p === '/api/categories' && request.method === 'GET') return json(await hub('/categories'));
  if (p === '/api/me' && request.method === 'GET') return json(await hub('/me'));
  if ((p === '/api/prestige/claim' || p === '/api/prestige/equip') && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const out = await hub(p.slice(4), { category: body.category, expectedRank: body.expectedRank, rank: body.rank });
    return json(out, out.error ? 409 : 200);
  }
  if (p === '/api/boards' && request.method === 'GET') return json(await hub('/boards'));
  if (p === '/api/achievements' && request.method === 'GET') return json(await hub('/achievements'));
  if (p === '/api/rounds/open' && request.method === 'GET') return json(await hub('/open'));
  if (p === '/api/rounds/last' && request.method === 'GET') return json(await hub('/last'));
  // Duels (NEX-199)
  if (p === '/api/duels' && request.method === 'GET') return json(await hub('/duels'));
  if (p === '/api/duels' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const out = await hub('/duel/new', { to: body.to, category: body.category, rematchOf: body.rematchOf });
    return json(out, out.error ? 400 : 201);
  }
  const dm2 = p.match(/^\/api\/duels\/(d[0-9a-f]{20})(\/decline)?$/);
  if (dm2 && request.method === (dm2[2] ? 'POST' : 'GET')) {
    const out = await hub(dm2[2] ? '/duel/decline' : '/duel/get', { id: dm2[1] });
    return json(out, out.gone ? 404 : out.error ? 400 : 200);
  }
  if (p === '/api/rounds' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const out = await hub('/start', { category: body.category, from: body.from, replace: body.replace });
    return json(out, out.error ? (out.played || out.resume || out.dailyOpen || out.conflict ? 409 : 400) : 201);
  }
  if (p === '/api/reports') return json({ error: 'Reported questions are reviewed in the Admin app now.', moved: true }, 410);
  const rq = p.match(/^\/api\/questions\/([a-z0-9-]{3,80})\/report$/);
  if (rq && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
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
    const body = await request.json().catch(() => ({}));
    const out = await hub('/answer', { round: m[1], n: body.n, choice: body.choice, guess: body.guess === true });
    return json(out, out.gone ? 404 : out.error ? 409 : 200);
  }
  return json({ error: 'Not found' }, 404);
}
