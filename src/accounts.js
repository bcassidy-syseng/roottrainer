import {TERMS_REGISTRY,currentTerms,termsStatus,validAcceptance,acceptanceReceipt} from './terms.js';
import {accountExport} from './privacy-export.js';
import {encounterView,recordEncounter,encounterPolicyKey,enabledEncounter,memberKey} from './encounters.js';
import {playbookAction,deleteOwnedPlaybooks} from './playbooks.js';
import {OFFLINE_LEASE,OFFLINE_SYNC_WINDOW,offlineCatalog,validOfflineChecks,applyOfflineChecks} from './offline-learning.js';
/*
 * RootTrainer accounts (RT-02, hardened in RT-11): invite-based sign-up, opaque sessions and recovery codes.
 * Runs in one Durable Object ("accounts:v1"), separate from every team's game state.
 *
 * Nothing secret is stored in the clear: sessions, recovery codes and client IPs are kept only as
 * SHA-256 hashes. Tokens and recovery codes are 256-bit random values.
 *
 * Storage keys
 *   acct:<id>          { id, name, team, recovery: <hash>, sessions: [<hash>], created }
 *   lesson-progress:<id>  bounded personal unscored lesson state (deleted with account)
 *   recovery:<hash>    the player id (older records hold { id, name, team })
 *   session:<hash>     { id, name, team, expires }
 *   team:<team>        [player ids] (for the admin's member list and the team size cap)
 *   owner:<team>       the team's organizer id (or vacant)
 *   developer:invites  the single explicitly authorized account id for all organizer and developer features
 *   invite:<hash>      { iid, team, kind: personal|room, by, created, expires, max, used, joined, revoked }
 *   invites:<team>     [invite hashes], newest first
 *   link:<hash>        { id, expires }: a one-time, 5-minute code to sign in another device
 *   pk:<credential id> { id, alg, jwk, signCount, created, label }: a passkey (public key only)
 *   chal:<hash>        { expires }: a one-time passkey sign-in challenge (5 minutes)
 *   fail:<ip hash>     failed invite/recovery attempts in the current window
 *   joins:<ip hash>    accounts created from that address in the current window
 *
 * Joining (RT-02b): players join only through an invite the team owner makes (a QR code or link). The team code in
 * ROOTTRAINER_INVITES is used for legacy team configuration and private admin-only organizer bootstrap.
 * Public registration accepts issued invitations only. Personal invites work once and last 7 days; room invites take up to N people for a
 * short window. Signed-in players can link another device with a one-time code that lasts 5 minutes.
 *
 * Fail-closed rules
 *   - A session is only valid while its team is still in ROOTTRAINER_INVITES. Removing a team from the
 *     secret (or a broken secret) signs everyone in it out without deleting their data.
 *   - Only failed guesses count toward the lockout, so a room of colleagues behind one office NAT can
 *     all join; successful sign-ups have their own, more generous, per-address cap.
 */
export const TTL = 30 * 24 * 60 * 60 * 1000;            // sessions last 30 days...
export const RENEW_AFTER = TTL / 2;                       // ...and slide forward when used after 15
export const FAIL_LIMIT = 10, FAIL_WINDOW = 10 * 60 * 1000;
export const JOIN_LIMIT = 30, JOIN_WINDOW = 60 * 60 * 1000;
export const TEAM_MAX = 250, SESSIONS_MAX = 10;
export const PERSONAL_TTL = 7 * 86400000, ROOM_MAX_USES = 100, ROOM_MAX_MINUTES = 240, LINK_TTL = 5 * 60 * 1000;
const DAY = 86400000;
export const PASSKEYS_MAX = 10, CHALLENGE_TTL = 5 * 60 * 1000;

const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
/** A short, URL- and QR-friendly 128-bit token. */
const shortToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const SHORT = /^[A-Za-z0-9_-]{22}$/;
const hash = async s => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const TOKEN = /^[a-f0-9]{64}$/;
const TEAM = /^[a-z0-9-]{1,40}$/;
const PLAYER = /^\d{20}$/;
const MANAGED_TEAM = /^rt-[a-f0-9]{24}$/;
const MANAGED_LIMIT = 50;
const REGISTRY = 'managed:teams';
export const LEARNING_FEATURES = Object.freeze([
  { id: 'quiz', label: 'Scored quizzes' }, { id: 'practice', label: 'Practice and missed questions' },
  { id: 'lessons', label: 'Lessons' }, { id: 'reference', label: 'Quick Reference' },
  { id: 'daily', label: 'Daily challenge' }, { id: 'duels', label: 'Duels' }
]);
export const COMPETITION_MODES = Object.freeze(['collaborative','friendly','competitive']);
const competitionMode = saved => saved === undefined ? 'competitive' : COMPETITION_MODES.includes(saved) ? saved : 'collaborative';
const featureIds = LEARNING_FEATURES.map(f => f.id);
const featureFlags = saved => Object.fromEntries(featureIds.map(id => [id, saved === undefined || (Array.isArray(saved) && saved.includes(id))]));
const cleanTeamName = v => typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
const validTeamName = v => v.length >= 1 && v.length <= 40 && !/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(v);

/** Constant-time comparison of two secrets (compares their hashes, so lengths don't leak). */
export async function sameKey(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
export const readCookie = req => ((req.headers.get('Cookie') || '').match(/(?:^|;\s*)__Host-roottrainer=([a-f0-9]{64})(?:;|$)/) || [])[1] || '';
export const sessionCookie = token => '__Host-roottrainer=' + token + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + TTL / 1000;
export const expiredCookie = () => '__Host-roottrainer=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';

const bad = (error, status = 403) => ({ ok: false, error, status });

/** The configured teams, or null when the secret is missing or malformed (callers fail closed). */
export function readInvites(env) {
  try {
    const parsed = JSON.parse(env.ROOTTRAINER_INVITES || '');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return Object.fromEntries(Object.entries(parsed).filter(([k, v]) => TEAM.test(k) && typeof v === 'string' && v.length >= 16));
  } catch { return null; }
}

import { verifyRegistration, verifyAssertion, b64u } from './webauthn.js';
import { lessonProgress, changeLessonProgress, validateLessonAction } from './lesson-progress.js';
import {REFERENCE_ENTRIES} from '../public/reference.mjs';
const referenceIds=new Set(REFERENCE_ENTRIES.map(e=>e.id));

export class Accounts {
  constructor(storage, env, { now = () => Date.now(), termsRegistry = TERMS_REGISTRY } = {}) { this.storage = storage; this.env = env; this.now = now; this.termsRegistry=termsRegistry; }

  async handle(path, b = {}) {
    // A failed account-store cleanup may leave credential rows temporarily.
    // The durable tombstone still denies every token-authenticated operation.
    if(typeof b.token==='string'&&TOKEN.test(b.token)){
      const session=await this.storage.get('session:'+await hash(b.token));
      if(session&&(await this.storage.get('deleted:'+session.id)||(await this.storage.get('acct:'+session.id))?.suspendedAt!=null))return bad('Sign in to RootTrainer.',401);
    }
    switch (path) {
      case '/auth/session': return this.session(b.token);
      case '/auth/terms/accept': return this.acceptTerms(b.token,b.acceptance);
      case '/auth/privacy/export': return this.exportPersonal(b.token);
      case '/auth/offline/status': return this.offlineLearning(b.token,'status');
      case '/auth/offline/pack': return this.offlineLearning(b.token,'pack');
      case '/auth/offline/sync': return this.offlineLearning(b.token,'sync',b.payload);
      case '/auth/lessons/progress': return this.lessonsProgress(b.token, b.action);
      case '/auth/reference/favorites': return this.referenceFavorites(b.token,b.action);
      case '/auth/playbooks': return this.playbooks(b.token,b.action);

      case '/auth/duel-directory': return this.duelDirectory(b.token);
      case '/auth/logout': return this.logout(b.token);
      case '/auth/join': return this.join(b);
      case '/auth/admin/bootstrap': return TEAM.test(b.team || '') ? this.join(b, b.team) : bad('Team required.', 400);
      case '/auth/recover': return this.recover(b);
      case '/auth/rotate': return this.rotate(b.token);
      case '/auth/logout-all': return this.logoutAll(b.token);
      case '/auth/delete': return this.deleteSelf(b.token);
      case '/auth/admin/members': return this.members(String(b.team || ''));
      case '/auth/admin/remove': return this.remove(String(b.id || ''), b.team);
      case '/auth/admin/deletions': return this.pendingDeletions(b.team);
      case '/auth/admin/incident/account': return this.incidentAccount(b.team,b.id,b.action);
      case '/auth/maintenance/claim': return this.maintenanceClaim(b.manual===true);
      case '/auth/maintenance/preview': return this.maintenancePreview();
      case '/auth/recovery/ledger': return this.deletionLedger(b.team,b.cursor);
      case '/auth/recovery/reconcile': return this.reconcileDeletion(b.id,b.team,b.requested);
      case '/auth/recovery/reset-ack': return this.ackRecoveryReset(b.id,b.team);
      case '/auth/deletion/complete': return this.completeDeletion(b.id,b.team);
      case '/auth/admin/owner': return bad('Per-team organizer privileges are retired.', 410);
      case '/auth/admin/developer': return this.setDeveloper(b.team, b.id, b.action);
      case '/auth/developer/activate': return bad('Developer access is assigned privately by the site administrator.', 403);
      case '/auth/invites/teams': return this.inviteTeams(b.token);
      case '/auth/teams': return this.manageTeams(b.token);
      case '/auth/teams/create': return this.changeTeam(b.token, 'create', b);
      case '/auth/teams/update': return this.changeTeam(b.token, 'update', b);
      case '/auth/teams/members': return this.managedMembers(b.token, b.team);
      case '/auth/teams/features': return this.setTeamFeatures(b.token, b);
      case '/auth/teams/competition': return this.setTeamCompetition(b.token, b);
      case '/auth/teams/encounters': return this.setTeamEncounters(b.token,b);
      case '/auth/encounters/view': return this.encounter(b.token);
      case '/auth/encounters/credit': return this.encounter(b.token,b.event);
      case '/auth/invites': return this.listInvites(b.token, b.team);
      case '/auth/invites/create': return this.createInvite(b.token, b);
      case '/auth/invites/revoke': return this.revokeInvite(b.token, String(b.iid || ''), b.team);
      case '/auth/link': return this.createLink(b.token);
      case '/auth/link/claim': return this.claimLink(b);
      case '/auth/passkeys': return this.passkeys(b.token);
      case '/auth/passkey/register/options': return this.passkeyRegisterOptions(b);
      case '/auth/passkey/register': return this.passkeyRegister(b);
      case '/auth/passkey/remove': return this.passkeyRemove(b.token, String(b.cred || ''));
      case '/auth/passkey/login/options': return this.passkeyLoginOptions(b);
      case '/auth/passkey/login': return this.passkeyLogin(b);
      default: return bad('Not found', 404);
    }
  }

  /* ---------- team registry ---------- */

  // Existing secret-backed slugs stay authoritative and are never migrated or
  // re-created by the browser. Managed IDs are opaque, immutable and invite-only.
  async registry(storage = this.storage) {
    const rows = await storage.get(REGISTRY);
    return Array.isArray(rows) ? rows : [];
  }

  async teamState(team, storage = this.storage, configured = readInvites(this.env)) {
    if (typeof team !== 'string' || !TEAM.test(team) || !configured || !Object.keys(configured).length) return null;
    if (MANAGED_TEAM.test(team)) {
      const row = (await this.registry(storage)).find(r => r.id === team);
      // Fail closed on a future secret/registry collision, even for existing sessions.
      if (row) return !Object.hasOwn(configured, team) && row.active === true ? row : null;
    }
    return Object.hasOwn(configured, team) ? { id: team, name: team, active: true, managed: false } : null;
  }

  async teamRows(storage = this.storage) {
    const configured = readInvites(this.env);
    if (!configured || !Object.keys(configured).length) return [];
    const managed = await this.registry(storage);
    return [
      ...Object.keys(configured).filter(id => !managed.some(r => r.id === id)).map(id => ({ id, name: id, active: true, managed: false })),
      ...managed.map(r => ({ id: r.id, name: r.name, active: r.active === true && !Object.hasOwn(configured, r.id), managed: true }))
    ].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }

  async manageTeams(token) {
    const me = await this.session(token);
    if (!me.ok) return bad('Sign in to RootTrainer.', 401);
    if (!me.developer) return bad('Not allowed.', 403);
    const teams = await this.teamRows();
    return { ok: true, catalog: LEARNING_FEATURES, teams: await Promise.all(teams.map(async t => ({ ...t, features: featureFlags(await this.storage.get('features:' + t.id)), encounters: enabledEncounter(await this.storage.get(encounterPolicyKey(t.id))), competitionMode: competitionMode(await this.storage.get('competition:' + t.id)) }))) };
  }

  async changeTeam(token, action, b) {
    const me = await this.session(token);
    if (!me.ok) return bad('Sign in to RootTrainer.', 401);
    if (!me.developer) return bad('Not allowed.', 403);
    const name = b.name === undefined ? undefined : cleanTeamName(b.name);
    if ((action === 'create' || name !== undefined) && !validTeamName(name || '')) return bad('Enter a team name of 1–40 characters.', 400);
    if (action === 'update' && (typeof b.team !== 'string' || !MANAGED_TEAM.test(b.team) || (b.active !== undefined && typeof b.active !== 'boolean') || (name === undefined && b.active === undefined))) return bad('Select a managed team and a valid change.', 400);
    const id = action === 'create' ? 'rt-' + hex(crypto.getRandomValues(new Uint8Array(12))) : b.team;
    const sessionKey = 'session:' + await hash(token);
    return this.txn(async tx => {
      const session = await tx.get(sessionKey);
      const acct = await tx.get('acct:' + me.id);
      if (!session || session.id !== me.id || session.expires <= this.now() || !acct || acct.team !== me.team || !await this.teamState(me.team, tx)) return bad('Sign in to RootTrainer.', 401);
      if (await tx.get('developer:invites') !== me.id) return bad('Not allowed.', 403);
      const configured = readInvites(this.env);
      const rows = await this.registry(tx);
      if (Object.hasOwn(configured, id)) return bad('Team ID is reserved by configuration.', 409);
      const duplicate = name !== undefined && (Object.keys(configured).some(k => k.toLowerCase() === name.toLowerCase()) || rows.some(r => r.id !== id && r.name.toLowerCase() === name.toLowerCase()));
      if (duplicate) return bad('A team with that name already exists.', 409);
      if (action === 'create') {
        if (rows.length >= MANAGED_LIMIT) return bad('Managed team limit reached (50).', 409);
        if (rows.some(r => r.id === id) || await tx.get('team:' + id) || await tx.get('owner:' + id) || await tx.get('invites:' + id)) return bad('Team ID collision. Try again.', 409);
        const row = { id, name, active: true, managed: true };
        await tx.put(REGISTRY, [...rows, row]);
        await tx.put('owner:' + id, 'vacant');
        await tx.put('competition:' + id, 'collaborative');
        return { ok: true, team: { ...row, competitionMode: 'collaborative' } };
      }
      const existing = rows.find(r => r.id === id);
      if (!existing) return bad('Team not found.', 404);
      if (b.active === false && id === me.team) return bad('You cannot disable your own team.', 409);
      const row = { ...existing, ...(name !== undefined ? { name } : {}), ...(b.active !== undefined ? { active: b.active } : {}) };
      await tx.put(REGISTRY, rows.map(r => r.id === id ? row : r));
      return { ok: true, team: row };
    });
  }

  async setTeamFeatures(token, b) {
    const me = await this.session(token);
    if (!me.ok) return bad('Sign in to RootTrainer.', 401);
    if (!me.developer) return bad('Not allowed.', 403);
    if (typeof b.team !== 'string' || !TEAM.test(b.team) || !Array.isArray(b.enabled) ||
        b.enabled.length > featureIds.length || new Set(b.enabled).size !== b.enabled.length ||
        b.enabled.some(id => !featureIds.includes(id))) return bad('Select valid learning features.', 400);
    const sessionKey = 'session:' + await hash(token);
    return this.txn(async tx => {
      const session = await tx.get(sessionKey), acct = await tx.get('acct:' + me.id);
      if (!session || session.id !== me.id || session.expires <= this.now() || !acct || acct.team !== me.team || !await this.teamState(me.team, tx)) return bad('Sign in to RootTrainer.', 401);
      if (await tx.get('developer:invites') !== me.id) return bad('Not allowed.', 403);
      if (!(await this.teamRows(tx)).some(t => t.id === b.team)) return bad('Team not found.', 404);
      const enabled = featureIds.filter(id => b.enabled.includes(id));
      await tx.put('features:' + b.team, enabled);
      return { ok: true, features: featureFlags(enabled) };
    });
  }

  async setTeamCompetition(token, b) {
    const me = await this.session(token);
    if (!me.ok) return bad('Sign in to RootTrainer.', 401);
    if (!me.developer) return bad('Not allowed.', 403);
    if (typeof b.team !== 'string' || !TEAM.test(b.team) || !COMPETITION_MODES.includes(b.mode)) return bad('Select a valid competition mode.', 400);
    const sessionKey = 'session:' + await hash(token);
    return this.txn(async tx => {
      const session = await tx.get(sessionKey), acct = await tx.get('acct:' + me.id);
      if (!session || session.id !== me.id || session.expires <= this.now() || !acct || acct.team !== me.team || !await this.teamState(me.team, tx)) return bad('Sign in to RootTrainer.', 401);
      if (await tx.get('developer:invites') !== me.id) return bad('Not allowed.', 403);
      if (!(await this.teamRows(tx)).some(t => t.id === b.team)) return bad('Team not found.', 404);
      await tx.put('competition:' + b.team, b.mode);
      return { ok: true, competitionMode: b.mode };
    });
  }

  async setTeamEncounters(token,b){
    const me=await this.session(token);
    if(!me.ok)return bad('Sign in to RootTrainer.',401);
    if(!me.developer)return bad('Not allowed.',403);
    if(typeof b.team!=='string'||!TEAM.test(b.team)||typeof b.enabled!=='boolean')return bad('Select a valid encounter setting.',400);
    const sessionKey='session:'+await hash(token);
    return this.txn(async tx=>{
      const s=await tx.get(sessionKey),acct=await tx.get('acct:'+me.id);
      if(!s||s.id!==me.id||s.expires<=this.now()||!acct||acct.team!==me.team||!await this.teamState(me.team,tx))return bad('Sign in to RootTrainer.',401);
      if(await tx.get('developer:invites')!==me.id)return bad('Not allowed.',403);
      if(!(await this.teamRows(tx)).some(t=>t.id===b.team))return bad('Team not found.',404);
      const key=encounterPolicyKey(b.team),prior=await tx.get(key);
      if(enabledEncounter(prior)!==b.enabled)await tx.put(key,{enabled:b.enabled,since:this.now()});
      return {ok:true,encounters:b.enabled};
    });
  }
  async encounter(token,event){
    if(typeof token!=='string'||!TOKEN.test(token))return bad('Sign in to RootTrainer.',401);
    const key='session:'+await hash(token);
    return this.txn(async tx=>{
      const session=await tx.get(key),acct=session&&await tx.get('acct:'+session.id),now=this.now();
      if(!session||session.expires<=now||!acct||acct.team!==session.team||!await this.teamState(acct.team,tx))return bad('Sign in to RootTrainer.',401);
      if(event!==undefined){await recordEncounter(tx,acct,[event],now);return {ok:true};}
      return {ok:true,...await encounterView(tx,acct,now)};
    });
  }

  // Directory membership is independent of quiz participation.
  async duelDirectory(token) {
    const me = await this.session(token);
    if (!me.ok) return bad('Sign in to RootTrainer.', 401);
    if (!me.features?.duels) return bad('Duels are disabled for your team.', 403);
    const result = await this.members(me.team);
    return { ok: true, team: me.team, members: result.members.filter(m => m.id !== me.id).map(m => ({ id: m.id, name: m.name })) };
  }

  async managedMembers(token, team) {
    const me = await this.session(token);
    if (!me.ok) return bad('Sign in to RootTrainer.', 401);
    if (!me.developer) return bad('Not allowed.', 403);
    if (typeof team !== 'string' || !(await this.teamRows()).some(r => r.id === team)) return bad('Team not found.', 404);
    const result = await this.members(team);
    return { ok: true, members: result.members.map(m => ({ id: m.id, name: m.name })) };
  }

  /* ---------- rate limits ---------- */

  /** Adds delta to a windowed counter; false (and no change) when a positive delta would pass the limit. */
  async bump(key, limit, windowMs, delta = 1) {
    const now = this.now();
    const run = async tx => {
      const prev = await tx.get(key);
      const n = prev && prev.until > now ? prev : { count: 0, until: now + windowMs };
      if (delta > 0 && n.count >= limit) return false;
      n.count = Math.max(0, n.count + delta);
      if (n.count === 0) await tx.delete(key); else await tx.put(key, n);
      return true;
    };
    return typeof this.storage.transaction === 'function' ? this.storage.transaction(run) : run(this.storage);
  }
  ipKey(ip) { return hash(String(ip || 'unknown').slice(0, 128)); }

  // Existing security expiries only. A durable per-prefix cursor ensures live
  // records at the beginning of a key range cannot starve expired later rows.
  expiryPrefixes(){return ['fail:','joins:','limit:','session:','link:','chal:','pkopt:','invite:'];}
  expiredRow(prefix,row,now){
    const expiry=prefix==='invite:'?row?.expires:row?.until??row?.expires;
    return Number.isFinite(expiry)&&expiry+(prefix==='invite:'?30*DAY:0)<=now;
  }
  async maintenancePreview(){
    if(typeof this.storage.list!=='function')return bad('Maintenance unavailable.',503);
    const sample={};
    for(const prefix of this.expiryPrefixes()){
      const rows=await this.storage.list({prefix,limit:64});
      sample[prefix]={scanned:rows.size,eligible:[...rows.values()].filter(v=>this.expiredRow(prefix,v,this.now())).length,more:rows.size===64};
    }
    return {ok:true,sample,scope:'First page per category only; no writes.'};
  }
  async sweep(continueCycle=false){
    if(typeof this.storage.list!=='function')return;
    const day=Math.floor(this.now()/DAY),key='maintenance:expiry-v1';
    if(!continueCycle&&this.swept===day)return;
    const saved=await this.storage.get(key);
    // Continue an unfinished pass across date boundaries, then start a new
    // pass on the next invocation. Never restart a long scan at midnight.
    const state=saved&&(!saved.complete||saved.day===day)?saved:{day,cursors:{},complete:false};
    if(state.complete){this.swept=day;return;}
    const now=this.now();
    for(const prefix of this.expiryPrefixes()){
      const cursor=state.cursors[prefix];
      if(cursor===false)continue;
      const rows=await this.storage.list({prefix,limit:64,...(cursor?{startAfter:cursor}:{})});
      let last=cursor;
      for(const [k,v] of rows){
        last=k;
        if(!this.expiredRow(prefix,v,now))continue;
        // Keep secondary account and invitation indexes consistent.
        if(prefix==='session:'||prefix==='link:'){
          const acct=v.id&&await this.storage.get('acct:'+v.id);
          if(acct){
            if(prefix==='session:')acct.sessions=(acct.sessions||[]).filter(h=>h!==k.slice(prefix.length));
            else if(acct.link===k.slice(prefix.length))delete acct.link;
            await this.storage.put('acct:'+v.id,acct);
          }
        }
        if(prefix==='invite:'&&TEAM.test(v.team||'')){
          const index='invites:'+v.team,ids=(await this.storage.get(index))||[];
          if(ids.includes(k.slice(prefix.length)))await this.storage.put(index,ids.filter(h=>h!==k.slice(prefix.length)));
        }
        await this.storage.delete(k);
      }
      state.cursors[prefix]=rows.size<64?false:last;
      await this.storage.put(key,state);
    }
    state.complete=this.expiryPrefixes().every(p=>state.cursors[p]===false);
    await this.storage.put(key,state);
    this.swept=day;
  }

  // Globally persisted throttle; one bounded batch per 15 minutes of use.
  // Manual operator invocations bypass the interval, not the batch limits.
  async maintenanceClaim(manual=false){
    if(typeof this.storage.list!=='function')return {ok:false};
    const now=this.now(),key='maintenance:claim-v1';
    const state=(await this.storage.get(key))||{};
    if(!manual&&Number.isFinite(state.at)&&now-state.at<15*60000)return {ok:true,skipped:true};
    await this.storage.put(key,{...state,at:now});
    await this.sweep(true);
    let rows=await this.storage.list({prefix:'deletion:',limit:1,...(state.cursor?{startAfter:state.cursor}:{})});
    if(!rows.size&&state.cursor)rows=await this.storage.list({prefix:'deletion:',limit:1});
    const next=rows.entries().next().value;
    await this.storage.put(key,{at:now,cursor:next?.[0]||null});
    if(!next)return {ok:true,job:null};
    const job=next[1];
    if(!PLAYER.test(job?.id||'')||!TEAM.test(job?.team||''))return {ok:false};
    return {ok:true,job:await this.resumeDeletion(job.id,job.team)};
  }

  async deletionLedger(team,cursor){
    if(!TEAM.test(team||'')||(cursor!=null&&!PLAYER.test(cursor)))return bad('Invalid ledger request.',400);
    const rows=await this.storage.list({prefix:'deleted:',limit:100,...(cursor?{startAfter:'deleted:'+cursor}:{})});
    const entries=[];
    let last=null;
    for(const [k,v] of rows){
      last=k.slice('deleted:'.length);
      if(v?.team===team&&PLAYER.test(last)&&Number.isFinite(v.requested))entries.push({id:last,team,requested:v.requested});
    }
    return {ok:true,entries,nextCursor:rows.size===100?last:null};
  }

  // Only reachable through the bearer-protected recovery-hold route.
  async reconcileDeletion(id,team,requested){
    if(!PLAYER.test(id||'')||!TEAM.test(team||'')||!Number.isFinite(requested)||requested<0||requested>this.now())return bad('Invalid deletion record.',400);
    const marker=await this.storage.get('deleted:'+id),acct=await this.storage.get('acct:'+id);
    if((marker&&marker.team!==team)||(acct&&acct.team!==team))return bad('That player is not in this team.',404);
    const key='deletion:'+team+':'+id;
    await this.txn(async tx=>{
      await tx.put('deleted:'+id,{team,requested:Math.min(requested,marker?.requested??requested)});
      const old=await tx.get(key);
      await tx.put(key,{...old,id,team,requested,phase:acct?'account':'team',needsReset:true});
    });
    return this.resumeDeletion(id,team);
  }

  async ackRecoveryReset(id,team){
    if(!PLAYER.test(id||'')||!TEAM.test(team||''))return bad('Invalid deletion.',400);
    const key='deletion:'+team+':'+id;
    const job=await this.storage.get(key);
    if(!job||job.phase!=='team')return bad('Deletion not ready.',409);
    await this.storage.put(key,{...job,needsReset:false});
    return {ok:true};
  }

  /* ---------- sign-up, recovery, sessions ---------- */

  async join(b, bootstrapTeam = null) {
    const policy=currentTerms(this.termsRegistry);
    if(bootstrapTeam===null&&policy&&!validAcceptance(policy,b.acceptance))return {ok:false,status:428,error:'Review and agree to the current Terms of Service before joining.',terms:termsStatus(policy,null)};
    const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : '';
    if (!name || name.length > 32 || /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(name)) return bad('Enter a name of 1–32 characters.', 400);
    if (typeof b.invite !== 'string' || !b.invite || b.invite.length > 256) return bad('Invalid invite.');
    await this.sweep();
    const ip = await this.ipKey(b.ip);
    // Reserve a failure first (atomic), and hand it back if the invite turns out to be right.
    if (!await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW)) return bad('Too many attempts. Try again later.', 429);
    const invites = readInvites(this.env);
    if (!invites) return bad('Invitations are not configured.', 503);
    let team = '', consume = null;
    const code = b.invite.trim();
    // Public requests redeem only issued invitation records. The private admin route
    // supplies bootstrapTeam separately; no public JSON field can activate it.
    if (bootstrapTeam === null) {
      const invKey = SHORT.test(code) ? 'invite:' + await hash(code) : null;
      const inv = invKey && await this.storage.get(invKey);
      if (!inv || inv.revoked || inv.expires <= this.now() || inv.used >= inv.max || (inv.by&&(await this.storage.get('deleted:'+inv.by)||(await this.storage.get('acct:'+inv.by))?.suspendedAt!=null)) || !await this.teamState(inv.team)) {
        return bad(invKey ? 'That invite has expired or been used. Ask for a new one.' : 'Invalid invite.');
      }
      team = inv.team; consume = invKey;
    } else {
      if (!Object.hasOwn(invites, bootstrapTeam) || !await sameKey(code, invites[bootstrapTeam]) || !await this.teamState(bootstrapTeam)) return bad('Invalid invite.');
      team = bootstrapTeam;
      if (await this.ownerOf(team)) { await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW, -1); return bad('This team already has an organizer.'); }
    }
    await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW, -1);
    if (!await this.bump('joins:' + ip, JOIN_LIMIT, JOIN_WINDOW)) return bad('Too many new accounts from this network. Try again later.', 429);
    let id;
    do id = '1' + BigInt('0x' + hex(crypto.getRandomValues(new Uint8Array(8)))).toString().padStart(19, '0').slice(-19);
    while (await this.storage.get('acct:' + id) || await this.storage.get('deleted:' + id));
    const recovery = random(), recoveryHash = await hash(recovery), token=random(), h=await hash(token);
    const acct = { id, name, team, recovery: recoveryHash, sessions: [h], created: this.now() };
    if(policy&&bootstrapTeam===null)acct.termsReceipt=acceptanceReceipt(policy,null,this.now());
    // Seat, roster, account and recovery entry are written together, or not at all.
    const refused = await this.txn(async tx => {
      const members = (await tx.get('team:' + team)) || [];
      if (members.length >= TEAM_MAX) return bad('This team is full. Ask the organizer.', 403);
      if (consume) {
        const inv = await tx.get(consume);
        if (!inv || inv.revoked || inv.expires <= this.now() || inv.used >= inv.max || (inv.by&&(await tx.get('deleted:'+inv.by)||(await tx.get('acct:'+inv.by))?.suspendedAt!=null)) || !await this.teamState(inv.team, tx)) return bad('That invite has expired or been used. Ask for a new one.');
        inv.used++; inv.joined = [...(inv.joined || []), { id, name, at: this.now() }];
        await tx.put(consume, inv);
      } else {
        // Legacy bootstrap reserves a recovery account only; it confers no privilege.
        const owner = await tx.get('owner:' + team);
        if (!await this.teamState(team, tx) || (owner && owner !== 'vacant') || (!owner && members.length)) return bad('This team already has an organizer or is unavailable.');
        await tx.put('owner:' + team, id);
      }
      await tx.put('acct:' + id, acct);
      await tx.put('recovery:' + recoveryHash, id);
      await tx.put('session:'+h,{id,name,team,expires:this.now()+TTL});
      await tx.put('team:' + team, [...members, id]);
      return null;
    });
    if (refused) return refused;
    return {ok:true,token,name,team,recovery};
  }

  txn(fn) { return typeof this.storage.transaction === 'function' ? this.storage.transaction(fn) : fn(this.storage); }

  /**
   * The team's owner. Teams made before owners existed: the earliest member becomes the owner (the first person
   * to use the team code). If the owner deletes their account the role is vacant rather
   * than passing to anyone. This record is historical/bootstrap occupancy only; it cannot grant privileges.
   */
  async ownerOf(team) {
    const have = await this.storage.get('owner:' + team);
    if (have === 'vacant') return null;   // vacant; only an administrator can bootstrap a replacement
    if (have) return have;
    const first = ((await this.storage.get('team:' + team)) || [])[0];
    if (!first) return null;
    await this.storage.put('owner:' + team, first);
    return first;
  }

  /** Admin bearer authorization is checked by the Worker, never by a client role flag. */
  async setDeveloper(team, id, action) {
    if (typeof team !== 'string' || !TEAM.test(team) || typeof id !== 'string' || !PLAYER.test(id) || !['grant', 'revoke'].includes(action)) return bad('Team, player id and grant/revoke required.', 400);
    if (action === 'revoke') {
      const removed = await this.txn(async tx => {
        const acct=await tx.get('acct:'+id);
        if(!acct||acct.team!==team||await tx.get('developer:invites')!==id)return false;
        await tx.delete('developer:invites'); return true;
      });
      return removed ? { ok: true } : bad('That account is not the developer.', 404);
    }
    return this.txn(async tx => {
      const acct = await tx.get('acct:' + id);
      if (!await this.teamState(team, tx) || !acct || acct.suspendedAt!=null || acct.team !== team || await tx.get('deleted:'+id) || !((await tx.get('team:'+team))||[]).includes(id)) return bad('That player is not in an active team.', 404);
      await tx.put('developer:invites', id);
      return { ok: true, id, team };
    });
  }

  async inviteTeams(token) {
    const me = await this.session(token);
    if (!me.ok) return bad('Sign in to RootTrainer.', 401);
    if (!me.developer) return bad('Not allowed.', 403);
    const rows = (await this.teamRows()).filter(r => r.active);
    return { ok: true, teams: rows.map(r => r.id).sort(), labels: Object.fromEntries(rows.filter(r => r.managed).map(r => [r.id, r.name])) };
  }

  async inviteScope(token, requestedTeam) {
    const me = await this.session(token);
    if (!me.ok) return { error: bad('Sign in to RootTrainer.', 401) };
    const team = requestedTeam === undefined ? me.team : requestedTeam;
    // Legacy owner records, first membership and client role flags never confer authority.
    if (!me.developer) return { error: bad('Not allowed.', 403) };
    if (!await this.teamState(team)) return { error: bad('Team not available.', 404) };
    return { acct: { id: me.id, team }, developer: !!me.developer };
  }

  /* ---------- invitations (sole authorized Developer) ---------- */

  async createInvite(token, b) {
    const { acct, developer, error } = await this.inviteScope(token, b.team);
    if (error) return error;
    // A developer can invite into an empty team. Do not let its first invitee
    // inherit organizer privileges via the legacy first-member migration.
    if (developer) await this.txn(async tx => {
      const key = 'owner:' + acct.team;
      if (!(await tx.get(key)) && !((await tx.get('team:' + acct.team)) || []).length) await tx.put(key, 'vacant');
    });
    const room = b.kind === 'room', now = this.now();
    const max = room ? Math.max(2, Math.min(ROOM_MAX_USES, Math.floor(Number(b.uses) || 25))) : 1;
    const ttl = room ? Math.max(5, Math.min(ROOM_MAX_MINUTES, Math.floor(Number(b.minutes) || 60))) * 60000 : PERSONAL_TTL;
    const code = shortToken(), h = await hash(code);
    const inv = { iid: h.slice(0, 16), team: acct.team, kind: room ? 'room' : 'personal', by: acct.id, created: now, expires: now + ttl, max, used: 0, joined: [], revoked: false };
    await this.storage.put('invite:' + h, inv);
    const list = [h, ...((await this.storage.get('invites:' + acct.team)) || [])];
    const keep = [];
    for (const x of list) {
      const v = x === h ? inv : await this.storage.get('invite:' + x);
      if (v && keep.length < 100 && v.expires > now - 30 * 86400000) keep.push(x); else await this.storage.delete('invite:' + x);
    }
    await this.storage.put('invites:' + acct.team, keep);
    return { ok: true, code, invite: this.inviteView(inv) };
  }

  inviteView(inv) {
    const now = this.now();
    const status = inv.revoked ? 'cancelled' : inv.used >= inv.max ? 'used' : inv.expires <= now ? 'expired' : 'active';
    return { iid: inv.iid, kind: inv.kind, created: inv.created, expires: inv.expires, max: inv.max, used: inv.used, status, joined: (inv.joined || []).map(j => ({ name: j.name, at: j.at })) };
  }

  async listInvites(token, team) {
    const { acct, error } = await this.inviteScope(token, team);
    if (error) return error;
    const out = [];
    for (const h of (await this.storage.get('invites:' + acct.team)) || []) { const v = await this.storage.get('invite:' + h); if (v) out.push(this.inviteView(v)); }
    return { ok: true, invites: out.slice(0, 30) };
  }

  async revokeInvite(token, iid, team) {
    const { acct, error } = await this.inviteScope(token, team);
    if (error) return error;
    for (const h of (await this.storage.get('invites:' + acct.team)) || []) {
      if (h.slice(0, 16) !== iid) continue;
      const v = await this.storage.get('invite:' + h);
      if (v) { v.revoked = true; await this.storage.put('invite:' + h, v); return { ok: true, invite: this.inviteView(v) }; }
    }
    return bad('No such invite.', 404);
  }

  /* ---------- link another device ---------- */

  async createLink(token) {
    const acct = await this.me(token);
    if (!acct) return bad('Sign in to RootTrainer.', 401);
    if (acct.link) await this.storage.delete('link:' + acct.link);   // one live code per account
    const code = shortToken(), h = await hash(code);
    await this.storage.put('link:' + h, { id: acct.id, expires: this.now() + LINK_TTL });
    acct.link = h;
    await this.storage.put('acct:' + acct.id, acct);
    return { ok: true, code, expires: this.now() + LINK_TTL };
  }

  async claimLink(b) {
    const ip = await this.ipKey(b.ip);
    if (!await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW)) return bad('Too many attempts. Try again later.', 429);
    const code = typeof b.link === 'string' ? b.link.trim() : '';
    if (!SHORT.test(code)) return bad('That sign-in code has expired. Make a new one on your other device.');
    const key = 'link:' + await hash(code);
    const rec = await this.txn(async tx => { const r = await tx.get(key); if (r) await tx.delete(key); return r; });   // single use
    if (!rec || rec.expires <= this.now()) return bad('That sign-in code has expired. Make a new one on your other device.');
    const acct = await this.storage.get('acct:' + rec.id);
    if (!acct || !await this.teamState(acct.team)) return bad('That sign-in code has expired. Make a new one on your other device.');
    await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW, -1);
    return this.issue(acct,{link:key.slice(5)});
  }

  async recover(b) {
    await this.sweep();
    const ip = await this.ipKey(b.ip);
    if (!await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW)) return bad('Too many attempts. Try again later.', 429);
    if (typeof b.recovery !== 'string') return bad('Invalid recovery code.');
    const code = b.recovery.replace(/[\s-]/g, '').toLowerCase();
    if (!TOKEN.test(code)) return bad('Invalid recovery code.');
    const recoveryHash=await hash(code);
    const acct = await this.account(await this.storage.get('recovery:' + recoveryHash));
    if (!acct) return bad('Invalid recovery code.');
    if (!await this.teamState(acct.team)) return bad('Your team is no longer active.');
    await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW, -1);
    return this.issue(acct,{recovery:recoveryHash});
  }

  /** The account a recovery entry points at (upgrading older entries that held the player itself). */
  async account(entry) {
    if (!entry) return null;
    const id = typeof entry === 'string' ? entry : entry.id;
    if (await this.storage.get('deleted:' + id)) return null;
    const have = await this.storage.get('acct:' + id);
    if (have) return have.suspendedAt!=null?null:have;
    // A recovery pointer is not authority to recreate a missing account.
    return null;
  }

  // Always read the authoritative account inside the issuance transaction.
  // Do not write back a stale snapshot of the session or credential indexes.
  async issue(acct, proof={}) {
    const token=random(),h=await hash(token);
    return this.txn(async tx=>{
      const current=await tx.get('acct:'+acct.id);
      if(!current||current.suspendedAt!=null||current.team!==acct.team||await tx.get('deleted:'+acct.id)||!await this.teamState(current.team,tx)||!((await tx.get('team:'+current.team))||[]).includes(current.id))return bad('Account unavailable.',401);
      if(proof.recovery&&current.recovery!==proof.recovery)return bad('Invalid recovery code.');
      if(proof.link&&current.link!==proof.link)return bad('That sign-in code has expired.');
      if(proof.credential&&!(current.passkeys||[]).some(p=>p.cred===proof.credential))return bad('Passkey unavailable.');
      if(proof.link)delete current.link;
      if(proof.credential){
        const p=current.passkeys.find(p=>p.cred===proof.credential);p.used=this.now();
      }
      const sessions=[h,...(current.sessions||[])];
      for(const old of sessions.slice(SESSIONS_MAX))await tx.delete('session:'+old);
      current.sessions=sessions.slice(0,SESSIONS_MAX);
      await tx.put('session:'+h,{id:current.id,name:current.name,team:current.team,expires:this.now()+TTL});
      await tx.put('acct:'+current.id,current);
      return {ok:true,token,name:current.name,team:current.team};
    });
  }

  /** Authorize only a current, indexed session of a current team member. */
  async session(token) {
    if(typeof token!=='string'||!TOKEN.test(token))return {ok:false};
    const h=await hash(token),key='session:'+h;
    return this.txn(async tx=>{
      const s=await tx.get(key);
      if(!s||s.expires<=this.now()){if(s)await tx.delete(key);return {ok:false};}
      const acct=await tx.get('acct:'+s.id);
      if(!acct||acct.suspendedAt!=null||acct.team!==s.team||!(acct.sessions||[]).includes(h)||await tx.get('deleted:'+s.id)||!((await tx.get('team:'+s.team))||[]).includes(s.id))return {ok:false};
      const state=await this.teamState(s.team,tx);
      if(!state)return {ok:false};
      let renewed=false;
      if(s.expires-this.now()<RENEW_AFTER){s.expires=this.now()+TTL;await tx.put(key,s);renewed=true;}
      const developer=(await tx.get('developer:invites'))===s.id;
      const features=featureFlags(await tx.get('features:'+s.team));
      return {ok:true,id:acct.id,name:acct.name,team:acct.team,features,...(currentTerms(this.termsRegistry)?{terms:termsStatus(currentTerms(this.termsRegistry),acct.termsReceipt)}:{}),...(enabledEncounter(await tx.get(encounterPolicyKey(s.team)))?{encounters:true}:{}),competitionMode:competitionMode(await tx.get('competition:'+s.team)),...(state.managed?{teamName:state.name}:{}),...(developer?{owner:true,developer:true}:{}),...(renewed?{renewed:true}:{})};
    });
  }

  // Account-scoped, not team game state. Validate session and team feature
  // in the same transaction as the write so deletion/revocation cannot race it.
  // Bind every download and replay to the exact authenticated session.
  // No grant/token is usable to sign in; no offline state is persisted server-side.
  async offlineLearning(token,kind,payload){
    if(typeof token!=='string'||!TOKEN.test(token))return bad('Sign in to RootTrainer.',401);
    const key='session:'+await hash(token);
    const binding=await hash('rt-offline-session-v1:'+token);
    return this.txn(async tx=>{
      const session=await tx.get(key),acct=session&&await tx.get('acct:'+session.id),now=this.now();
      if(!session||session.expires<=now||!acct||acct.team!==session.team||!await this.teamState(acct.team,tx))return bad('Sign in to RootTrainer.',401);
      const flags=featureFlags(await tx.get('features:'+acct.team));
      const features={reference:flags.reference===true,lessons:flags.lessons===true};
      const identity={id:acct.id,team:acct.team,binding};
      if(kind==='status')return {ok:true,...identity,features};
      const signature=async(issued,expires,lessonAccess)=>hash(JSON.stringify(['rt-offline-grant-v1',acct.id,acct.team,issued,expires,lessonAccess,token]));
      if(kind==='pack'){
        if(!features.reference&&!features.lessons)return bad('Offline learning is disabled for your team.',403);
        const issued=now,expires=Math.min(now+OFFLINE_LEASE,session.expires);
        return {ok:true,schema:1,...identity,features,issued,expires,grant:await signature(issued,expires,features.lessons),content:await offlineCatalog(features)};
      }
      const p=payload;
      if(!p||p.id!==acct.id||p.team!==acct.team||p.binding!==binding)return bad('Offline work belongs to a different session. Download again.',403);
      if(!features.lessons)return bad('Lessons are disabled for your team.',403);
      if(!Number.isSafeInteger(p.issued)||!Number.isSafeInteger(p.expires)||p.issued>now||now-p.issued>=OFFLINE_SYNC_WINDOW||p.expires<=p.issued||p.expires>p.issued+OFFLINE_LEASE||p.lessonAccess!==true||p.grant!==await signature(p.issued,p.expires,true)||!validOfflineChecks(p.checks))return bad('Offline work has expired or is invalid. Download again.',400);
      const progressKey='lesson-progress:'+acct.id;
      const raw=await tx.get(progressKey),result=await applyOfflineChecks(raw,p.checks);
      if(result.changed){await tx.put(progressKey,{lessons:result.progress.lessons});const before=lessonProgress(raw).lessons;await recordEncounter(tx,acct,[...new Set(result.accepted)].filter(id=>!before[id]?.completed&&result.progress.lessons[id]?.completed).map(lesson=>({kind:'lesson',lesson,at:now})),now);}
      return {ok:true,accepted:result.accepted,rejected:result.rejected};
    });
  }

  // Export remains accessible even if a team learning feature is disabled.
  // No client-supplied identity, time or document text. Recheck the current
  // session and membership in the same transaction as the receipt write.
  async acceptTerms(token,acceptance){
    const policy=currentTerms(this.termsRegistry);
    if(!policy)return bad('Terms acceptance is not active.',409);
    if(!validAcceptance(policy,acceptance))return {ok:false,status:428,error:'Review the current Terms before agreeing.',terms:termsStatus(policy,null)};
    if(typeof token!=='string'||!TOKEN.test(token))return bad('Sign in to RootTrainer.',401);
    const h=await hash(token);
    return this.txn(async tx=>{
      const session=await tx.get('session:'+h),acct=session&&await tx.get('acct:'+session.id);
      if(!session||session.expires<=this.now()||!acct||acct.suspendedAt!=null||acct.team!==session.team||!(acct.sessions||[]).includes(h)||await tx.get('deleted:'+acct.id)||!((await tx.get('team:'+acct.team))||[]).includes(acct.id)||!await this.teamState(acct.team,tx))return bad('Sign in to RootTrainer.',401);
      const receipt=acceptanceReceipt(policy,acct.termsReceipt,this.now());
      if(receipt!==acct.termsReceipt){acct.termsReceipt=receipt;await tx.put('acct:'+acct.id,acct);}
      return {ok:true,terms:termsStatus(policy,receipt)};
    });
  }

  async exportPersonal(token) {
    if(typeof token!=='string'||!TOKEN.test(token))return bad('Sign in to RootTrainer.',401);
    const key='session:'+await hash(token);
    return this.txn(async tx=>{
      const session=await tx.get(key),acct=session&&await tx.get('acct:'+session.id);
      if(!session||session.expires<=this.now()||!acct||acct.team!==session.team||!await this.teamState(acct.team,tx))return bad('Sign in to RootTrainer.',401);
      return {ok:true,data:await accountExport(tx,acct)};
    });
  }

  async lessonsProgress(token, action) {
    if (typeof token !== 'string' || !TOKEN.test(token)) return bad('Sign in to RootTrainer.',401);
    const key = 'session:' + await hash(token);
    return this.txn(async tx => {
      const session = await tx.get(key);
      const acct = session && await tx.get('acct:' + session.id);
      if (!session || session.expires <= this.now() || !acct || acct.team !== session.team ||
          !await this.teamState(acct.team,tx)) return bad('Sign in to RootTrainer.',401);
      if (!featureFlags(await tx.get('features:' + acct.team)).lessons) return bad('This learning feature is disabled for your team.',403);
      const progressKey = 'lesson-progress:' + acct.id;
      if (action !== undefined && !validateLessonAction(action)) return bad('Invalid lesson action.',400);
      const raw = await tx.get(progressKey);
      if (action === undefined) return {ok:true,progress:lessonProgress(raw)};
      const result = changeLessonProgress(raw,action);
      if (result.changed) {await tx.put(progressKey,{lessons:result.progress.lessons});if(!lessonProgress(raw).lessons[action.lesson]?.completed&&result.progress.lessons[action.lesson]?.completed){const now=this.now();await recordEncounter(tx,acct,[{kind:'lesson',lesson:action.lesson,at:now}],now);}}
      return {ok:true,progress:result.progress,...(result.conflict?{conflict:true}:{})};
    });
  }

  // Desired-state mutations are idempotent; last committed update wins for a
  // single ID. Independent additions/removals merge in the account transaction.
  async referenceFavorites(token,action) {
    if(typeof token!=='string'||!TOKEN.test(token))return bad('Sign in to RootTrainer.',401);
    const key='session:'+await hash(token);
    return this.txn(async tx=>{
      const session=await tx.get(key),acct=session&&await tx.get('acct:'+session.id);
      if(!session||session.expires<=this.now()||!acct||acct.team!==session.team||!await this.teamState(acct.team,tx))return bad('Sign in to RootTrainer.',401);
      if(!featureFlags(await tx.get('features:'+acct.team)).reference)return bad('This learning feature is disabled for your team.',403);
      if(action!==undefined&&(!action||typeof action!=='object'||Array.isArray(action)||!referenceIds.has(action.id)||typeof action.favorite!=='boolean'))return bad('Invalid reference favorite.',400);
      const favoriteKey='reference-favorites:'+acct.id,raw=await tx.get(favoriteKey);
      const favorites=new Set(Array.isArray(raw)?raw.filter(id=>referenceIds.has(id)):[]);
      if(action!==undefined){
        const old=favorites.has(action.id);
        if(action.favorite)favorites.add(action.id);else favorites.delete(action.id);
        if(old!==action.favorite)await tx.put(favoriteKey,[...favorites].sort());
      }
      return {ok:true,favorites:[...favorites].sort()};
    });
  }

  async playbooks(token,action) {
    if(typeof token!=='string'||!TOKEN.test(token))return bad('Sign in to RootTrainer.',401);
    const key='session:'+await hash(token);
    return this.txn(async tx=>{
      const session=await tx.get(key),acct=session&&await tx.get('acct:'+session.id);
      if(!session||session.expires<=this.now()||!acct||acct.team!==session.team||!await this.teamState(acct.team,tx))return bad('Sign in to RootTrainer.',401);
      if(!featureFlags(await tx.get('features:'+acct.team)).reference)return bad('This learning feature is disabled for your team.',403);
      return playbookAction(tx,acct,action,this.now());
    });
  }

  async logout(token) {
    if (typeof token === 'string' && TOKEN.test(token)) {
      const h = await hash(token), s = await this.storage.get('session:' + h);
      await this.storage.delete('session:' + h);
      const acct = s && await this.storage.get('acct:' + s.id);
      if (acct) { acct.sessions = (acct.sessions || []).filter(x => x !== h); await this.storage.put('acct:' + acct.id, acct); }
    }
    return { ok: true };
  }

  /** Revokes every session of an account. */
  async revokeAll(acct) {
    for (const h of acct.sessions || []) await this.storage.delete('session:' + h);
    acct.sessions = [];
    await this.dropLink(acct);
    delete acct.pkChallenge;
  }

  /** Cancels the account's pending device sign-in code (the caller saves the account). */
  async dropLink(acct) {
    if (acct.link) await this.storage.delete('link:' + acct.link);
    delete acct.link;
  }

  async me(token) {
    const s = await this.session(token);
    if (!s.ok) return null;
    return (await this.storage.get('acct:' + s.id)) || null;
  }

  /** A new recovery code (the old one stops working) and every other device signed out. */
  async rotate(token) {
    const acct = await this.me(token);
    if (!acct) return bad('Sign in to RootTrainer.', 401);
    if (acct.recovery) await this.storage.delete('recovery:' + acct.recovery);
    const recovery = random();
    acct.recovery = await hash(recovery);
    await this.storage.put('recovery:' + acct.recovery, acct.id);
    const keep = await hash(token);
    for (const h of acct.sessions || []) if (h !== keep) await this.storage.delete('session:' + h);
    acct.sessions = [keep];
    await this.dropLink(acct);
    delete acct.pkChallenge;
    await this.storage.put('acct:' + acct.id, acct);
    return { ok: true, recovery };
  }

  async logoutAll(token) {
    const acct = await this.me(token);
    if (!acct) return bad('Sign in to RootTrainer.', 401);
    await this.revokeAll(acct);
    await this.storage.put('acct:' + acct.id, acct);
    return { ok: true };
  }

  // Persist the request and identity tombstone before deleting any credential.
  // The worker may crash after either object commits; the operator can retry
  // using the original team and player id without authenticating the player.
  async forget(acct) {
    const id=acct.id,team=acct.team,key='deletion:'+team+':'+id;
    await this.txn(async tx=>{
      if(!await tx.get('deleted:'+id)){
        await tx.put('deleted:'+id,{team,requested:this.now()});
        await tx.put(key,{id,team,phase:'account',requested:this.now()});
      }
    });
    return this.resumeDeletion(id,team);
  }

  async resumeDeletion(id,team) {
    const key='deletion:'+team+':'+id;
    const marker=await this.storage.get('deleted:'+id);
    if(!marker||marker.team!==team)return bad('That player is not in this team.',404);
    const job=await this.storage.get(key);
    if(!job)return {ok:true,id,team,complete:true};
    if(job.phase==='team')return {ok:true,id,team,accountReady:true,needsReset:job.needsReset===true};
    try{
      await this.txn(async tx=>{
        const current=await tx.get(key);
        if(!current||current.phase!=='account')return;
        const acct=await tx.get('acct:'+id);
        if(!acct||acct.team!==team)throw Error('Account deletion requires reconciliation.');
        for(const h of acct.sessions||[])await tx.delete('session:'+h);
        if(acct.link)await tx.delete('link:'+acct.link);
        if(acct.recovery)await tx.delete('recovery:'+acct.recovery);
        for(const p of acct.passkeys||[])await tx.delete('pk:'+p.cred);
        const members=(await tx.get('team:'+team))||[];
        await tx.put('team:'+team,members.filter(x=>x!==id));
        if(await tx.get('owner:'+team)===id)await tx.put('owner:'+team,'vacant');
        // A developer may have issued invitations to multiple teams.
        const developer=await tx.get('developer:invites')===id;
        const teams=developer?[...new Set([team,...(await this.teamRows(tx)).map(t=>t.id)])]:[team];
        for(const t of teams)for(const h of (await tx.get('invites:'+t))||[]){
          const inv=await tx.get('invite:'+h);
          if(!inv)continue;
          const joined=(inv.joined||[]).some(j=>j.id===id);
          if(!joined&&inv.by!==id)continue;
          if(joined)inv.joined=inv.joined.map(j=>j.id===id?{id:'gone',name:'Former player',at:j.at}:j);
          if(inv.by===id){inv.by='gone';inv.revoked=true;}
          await tx.put('invite:'+h,inv);
        }
        if(developer)await tx.delete('developer:invites');
        await tx.delete('lesson-progress:'+id);
        await tx.delete('reference-favorites:'+id);
        await tx.delete(memberKey(id));
        await deleteOwnedPlaybooks(tx,acct);
        await tx.delete('acct:'+id);
        await tx.put(key,{...current,phase:'team'});
      });
    }catch{
      // Marker and job remain durable. Never report completion on failure.
      return {ok:true,id,team,accountReady:false};
    }
    return {ok:true,id,team,accountReady:true,needsReset:job.needsReset===true};
  }

  async pendingDeletions(team) {
    if(!TEAM.test(team||''))return bad('Team required.',400);
    const rows=await this.storage.list({prefix:'deletion:'+team+':',limit:100});
    return {ok:true,pending:[...rows.values()].map(j=>({id:j.id,phase:j.phase,requested:j.requested})),more:rows.size===100};
  }

  async completeDeletion(id,team) {
    if(!PLAYER.test(id||'')||!TEAM.test(team||''))return bad('Invalid deletion.',400);
    const marker=await this.storage.get('deleted:'+id);
    if(marker?.team!==team)return bad('Deletion not found.',404);
    const key='deletion:'+team+':'+id,job=await this.storage.get(key);
    if(job&&(job.phase!=='team'||job.needsReset))return bad('Account cleanup pending.',409);
    await this.storage.delete(key);
    return {ok:true};
  }

  async deleteSelf(token) {
    const acct=await this.me(token);
    if(!acct)return bad('Sign in to RootTrainer.',401);
    return this.forget(acct);
  }

  /* ---------- passkeys ---------- */

  passkeyView(acct) { return (acct.passkeys || []).map(p => ({ cred: p.cred, label: p.label, created: p.created, used: p.used || null })); }

  async passkeys(token) {
    const acct = await this.me(token);
    if (!acct) return bad('Sign in to RootTrainer.', 401);
    return { ok: true, passkeys: this.passkeyView(acct) };
  }

  async passkeyRegisterOptions(b) {
    const acct = await this.me(b.token);
    if (!acct) return bad('Sign in to RootTrainer.', 401);
    if ((acct.passkeys || []).length >= PASSKEYS_MAX) return bad('You have the most passkeys allowed. Remove one first.', 400);
    const challenge = b64u.enc(crypto.getRandomValues(new Uint8Array(32)));
    acct.pkChallenge = { challenge, expires: this.now() + CHALLENGE_TTL, session:await hash(b.token) };
    await this.storage.put('acct:' + acct.id, acct);
    return { ok: true, publicKey: {
      challenge, rp: { id: b.rpId, name: 'RootTrainer' },
      user: { id: b64u.enc(new TextEncoder().encode(acct.id)), name: acct.name + ' (' + acct.team + ')', displayName: acct.name },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
      excludeCredentials: (acct.passkeys || []).map(p => ({ type: 'public-key', id: p.cred })),
      attestation: 'none', timeout: CHALLENGE_TTL } };
  }

  async passkeyRegister(b) {
    const acct = await this.me(b.token);
    if (!acct) return bad('Sign in to RootTrainer.', 401);
    const ch = acct.pkChallenge;
    delete acct.pkChallenge;
    await this.storage.put('acct:' + acct.id, acct);
    if (!ch || ch.expires <= this.now() || ch.session!==await hash(b.token)) return bad('That took too long. Try again.', 400);
    let key;
    try { key = await verifyRegistration(b.credential || {}, { challenge: ch.challenge, origin: b.origin, rpId: b.rpId }); }
    catch (e) { return bad(e.webauthn ? 'That passkey couldn’t be saved (' + e.message.toLowerCase() + ').' : 'That passkey couldn’t be saved.', 400); }
    if (await this.storage.get('pk:' + key.credId)) return bad('That passkey is already saved.', 409);
    const label = String(b.label || 'Passkey').replace(/[\u0000-\u001f]/g, '').slice(0, 40) || 'Passkey';
    await this.storage.put('pk:' + key.credId, { id: acct.id, alg: key.alg, jwk: key.jwk, signCount: key.signCount, created: this.now(), label });
    acct.passkeys = [...(acct.passkeys || []), { cred: key.credId, created: this.now(), label }].slice(-PASSKEYS_MAX);
    await this.storage.put('acct:' + acct.id, acct);
    return { ok: true, passkeys: this.passkeyView(acct) };
  }

  async passkeyRemove(token, cred) {
    const acct = await this.me(token);
    if (!acct) return bad('Sign in to RootTrainer.', 401);
    if (!(acct.passkeys || []).some(p => p.cred === cred)) return bad('No such passkey.', 404);
    await this.storage.delete('pk:' + cred);
    acct.passkeys = acct.passkeys.filter(p => p.cred !== cred);
    await this.storage.put('acct:' + acct.id, acct);
    return { ok: true, passkeys: this.passkeyView(acct) };
  }

  /** A sign-in challenge for anyone (passkeys are discoverable: the device picks the account). */
  async passkeyLoginOptions(b) {
    await this.sweep();
    if (!await this.bump('pkopt:' + await this.ipKey(b.ip), 60, FAIL_WINDOW)) return bad('Too many attempts. Try again later.', 429);
    const challenge = b64u.enc(crypto.getRandomValues(new Uint8Array(32)));
    await this.storage.put('chal:' + await hash(challenge), { expires: this.now() + CHALLENGE_TTL });
    return { ok: true, publicKey: { challenge, rpId: b.rpId, userVerification: 'preferred', timeout: CHALLENGE_TTL, allowCredentials: [] } };
  }

  async passkeyLogin(b) {
    const ip = await this.ipKey(b.ip);
    if (!await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW)) return bad('Too many attempts. Try again later.', 429);
    const nope = bad('That passkey isn’t recognized here. It may have been removed, or belong to another site.');
    const cr = b.credential || {};
    if (typeof cr.id !== 'string' || !/^[A-Za-z0-9_-]{16,1400}$/.test(cr.id)) return nope;
    const pk = await this.storage.get('pk:' + cr.id);
    if (!pk) return nope;
    let result;
    try { result = await verifyAssertion(cr, { origin: b.origin, rpId: b.rpId, alg: pk.alg, jwk: pk.jwk }); }
    catch { return nope; }
    // The challenge must be one we issued, unexpired, and it can be used once.
    const ckey = 'chal:' + await hash(String(result.challenge));
    const ch = await this.txn(async tx => { const v = await tx.get(ckey); if (v) await tx.delete(ckey); return v; });
    if (!ch || ch.expires <= this.now()) return bad('That took too long. Try again.', 400);
    if (cr.userHandle && cr.userHandle !== b64u.enc(new TextEncoder().encode(pk.id))) return nope;
    // A counter that goes backwards means a cloned authenticator (synced passkeys report 0 and are exempt).
    if (pk.signCount > 0 && result.signCount <= pk.signCount) return bad('This passkey looks copied. Remove it in Account and add it again.', 403);
    const acct = await this.storage.get('acct:' + pk.id);
    if (!acct || acct.suspendedAt!=null || !await this.teamState(acct.team)) return nope;
    const kept = (acct.passkeys || []).some(x => x.cred === cr.id) && await this.txn(async tx => {
      if (!await tx.get('pk:' + cr.id)) return false;
      await tx.put('pk:' + cr.id, { ...pk, signCount: result.signCount }); return true;
    });
    if (!kept) return nope;
    await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW, -1);
    return this.issue(acct,{credential:cr.id});
  }

  /* ---------- admin (the Worker checks TRIVIA_ADMIN_KEY first) ---------- */

  // Private operator containment: no deletion, no credential values returned.
  // Release is deliberately separate from grant restoration and requires an
  // owner to verify a still-trusted recovery factor outside this endpoint.
  async incidentAccount(team,id,action){
    if(!TEAM.test(team||'')||!PLAYER.test(id||'')||!['status','suspend','release'].includes(action))return bad('Invalid incident action.',400);
    return this.txn(async tx=>{
      const acct=await tx.get('acct:'+id);
      if(!acct||acct.team!==team||await tx.get('deleted:'+id)||!((await tx.get('team:'+team))||[]).includes(id))return bad('That player is not in this team.',404);
      if(action==='status')return {ok:true,suspended:acct.suspendedAt!=null};
      if(action==='release'){
        if(acct.suspendedAt==null)return {ok:true,suspended:false};
        delete acct.suspendedAt;
        await tx.put('acct:'+id,acct);
        return {ok:true,suspended:false};
      }
      for(const h of acct.sessions||[])await tx.delete('session:'+h);
      if(acct.link)await tx.delete('link:'+acct.link);
      acct.sessions=[];
      delete acct.link;
      delete acct.pkChallenge;
      acct.suspendedAt=acct.suspendedAt??this.now();
      // Never automatically reinstate a privileged grant after containment.
      if(await tx.get('developer:invites')===id)await tx.delete('developer:invites');
      await tx.put('acct:'+id,acct);
      return {ok:true,suspended:true};
    });
  }

  async members(team) {
    if (!TEAM.test(team)) return bad('Team required.', 400);
    const out = [];
    for (const id of (await this.storage.get('team:' + team)) || []) {
      const a = await this.storage.get('acct:' + id);
      if (a) out.push({ id, name: a.name, created: a.created, devices: (a.sessions || []).length, ...(a.suspendedAt!=null?{suspended:true}:{}) });
    }
    return { ok: true, team, members: out };
  }

  async remove(id,team) {
    if(!PLAYER.test(id)||!TEAM.test(team||''))return bad('Player and team required.',400);
    const marker=await this.storage.get('deleted:'+id);
    if(marker)return this.resumeDeletion(id,team);
    const acct=await this.storage.get('acct:'+id);
    if(!acct||acct.team!==team)return bad('That player is not in this team.',404);
    return this.forget(acct);
  }
}
