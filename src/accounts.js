/*
 * RootTrainer accounts (RT-02, hardened in RT-11): invite-based sign-up, opaque sessions and recovery codes.
 * Runs in one Durable Object ("accounts:v1"), separate from every team's game state.
 *
 * Nothing secret is stored in the clear: sessions, recovery codes and client IPs are kept only as
 * SHA-256 hashes. Tokens and recovery codes are 256-bit random values.
 *
 * Storage keys
 *   acct:<id>          { id, name, team, recovery: <hash>, sessions: [<hash>], created }
 *   recovery:<hash>    the player id (older records hold { id, name, team })
 *   session:<hash>     { id, name, team, expires }
 *   team:<team>        [player ids] (for the admin's member list and the team size cap)
 *   fail:<ip hash>     failed invite/recovery attempts in the current window
 *   joins:<ip hash>    accounts created from that address in the current window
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
const DAY = 86400000;

const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const hash = async s => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
const TOKEN = /^[a-f0-9]{64}$/;
const TEAM = /^[a-z0-9-]{1,40}$/;
const PLAYER = /^\d{20}$/;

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

export class Accounts {
  constructor(storage, env, { now = () => Date.now() } = {}) { this.storage = storage; this.env = env; this.now = now; }

  async handle(path, b = {}) {
    switch (path) {
      case '/auth/session': return this.session(b.token);
      case '/auth/logout': return this.logout(b.token);
      case '/auth/join': return this.join(b);
      case '/auth/recover': return this.recover(b);
      case '/auth/rotate': return this.rotate(b.token);
      case '/auth/logout-all': return this.logoutAll(b.token);
      case '/auth/delete': return this.deleteSelf(b.token);
      case '/auth/admin/members': return this.members(String(b.team || ''));
      case '/auth/admin/remove': return this.remove(String(b.id || ''));
      default: return bad('Not found', 404);
    }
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

  /** Once a day (per instance), drop expired rate-limit windows and sessions so storage doesn't grow forever. */
  async sweep() {
    const day = Math.floor(this.now() / DAY);
    if (this.swept === day || typeof this.storage.list !== 'function') return;
    this.swept = day;
    const now = this.now();
    for (const prefix of ['fail:', 'joins:', 'limit:', 'session:']) {
      const stale = [];
      for (const [k, v] of await this.storage.list({ prefix, limit: 5000 })) if (!v || (v.until ?? v.expires ?? 0) <= now) stale.push(k);
      for (let i = 0; i < stale.length; i += 128) await this.storage.delete(stale.slice(i, i + 128));
    }
  }

  /* ---------- sign-up, recovery, sessions ---------- */

  async join(b) {
    const name = typeof b.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : '';
    if (!name || name.length > 32 || /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/.test(name)) return bad('Enter a name of 1–32 characters.', 400);
    if (typeof b.invite !== 'string' || !b.invite || b.invite.length > 256) return bad('Invalid invite.');
    await this.sweep();
    const ip = await this.ipKey(b.ip);
    // Reserve a failure first (atomic), and hand it back if the invite turns out to be right.
    if (!await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW)) return bad('Too many attempts. Try again later.', 429);
    const invites = readInvites(this.env);
    if (!invites) return bad('Invitations are not configured.', 503);
    let team = '';
    for (const [k, v] of Object.entries(invites)) if (await sameKey(b.invite, v)) team = k;
    if (!team) return bad('Invalid invite.');
    await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW, -1);
    if (!await this.bump('joins:' + ip, JOIN_LIMIT, JOIN_WINDOW)) return bad('Too many new accounts from this network. Try again later.', 429);
    const members = (await this.storage.get('team:' + team)) || [];
    if (members.length >= TEAM_MAX) return bad('This team is full. Ask the organizer.', 403);
    let id;
    do id = '1' + BigInt('0x' + hex(crypto.getRandomValues(new Uint8Array(8)))).toString().padStart(19, '0').slice(-19);
    while (await this.storage.get('acct:' + id));
    const recovery = random(), recoveryHash = await hash(recovery);
    const acct = { id, name, team, recovery: recoveryHash, sessions: [], created: this.now() };
    await this.storage.put('recovery:' + recoveryHash, id);
    await this.storage.put('team:' + team, [...members, id]);
    const out = await this.issue(acct);
    return { ...out, recovery };
  }

  async recover(b) {
    await this.sweep();
    const ip = await this.ipKey(b.ip);
    if (!await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW)) return bad('Too many attempts. Try again later.', 429);
    if (typeof b.recovery !== 'string') return bad('Invalid recovery code.');
    const code = b.recovery.replace(/[\s-]/g, '').toLowerCase();
    if (!TOKEN.test(code)) return bad('Invalid recovery code.');
    const acct = await this.account(await this.storage.get('recovery:' + await hash(code)));
    if (!acct) return bad('Invalid recovery code.');
    const invites = readInvites(this.env);
    if (!invites || !invites[acct.team]) return bad('Your team is no longer active.');
    await this.bump('fail:' + ip, FAIL_LIMIT, FAIL_WINDOW, -1);
    return this.issue(acct);
  }

  /** The account a recovery entry points at (upgrading older entries that held the player itself). */
  async account(entry) {
    if (!entry) return null;
    const id = typeof entry === 'string' ? entry : entry.id;
    const have = await this.storage.get('acct:' + id);
    if (have) return have;
    if (typeof entry !== 'object') return null;
    return { id: entry.id, name: entry.name, team: entry.team, recovery: null, sessions: [], created: null };
  }

  /** A new session for the account; the oldest are revoked past SESSIONS_MAX devices. */
  async issue(acct) {
    const token = random(), h = await hash(token);
    await this.storage.put('session:' + h, { id: acct.id, name: acct.name, team: acct.team, expires: this.now() + TTL });
    const sessions = [h, ...(acct.sessions || [])];
    for (const old of sessions.slice(SESSIONS_MAX)) await this.storage.delete('session:' + old);
    acct.sessions = sessions.slice(0, SESSIONS_MAX);
    await this.storage.put('acct:' + acct.id, acct);
    return { ok: true, token, name: acct.name, team: acct.team };
  }

  /** Who a session token belongs to. Slides the expiry forward when it's past half-life (renewed: true). */
  async session(token) {
    if (typeof token !== 'string' || !TOKEN.test(token)) return { ok: false };
    const key = 'session:' + await hash(token), s = await this.storage.get(key);
    if (!s || s.expires <= this.now()) { if (s) await this.storage.delete(key); return { ok: false }; }
    const invites = readInvites(this.env);
    if (!invites || !invites[s.team]) return { ok: false };
    let renewed = false;
    if (s.expires - this.now() < RENEW_AFTER) { s.expires = this.now() + TTL; await this.storage.put(key, s); renewed = true; }
    return { ok: true, id: s.id, name: s.name, team: s.team, ...(renewed ? { renewed: true } : {}) };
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
  }

  async me(token) {
    const s = await this.session(token);
    if (!s.ok) return null;
    return (await this.storage.get('acct:' + s.id)) || { id: s.id, name: s.name, team: s.team, recovery: null, sessions: [], created: null };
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

  /** Deletes the account itself (the caller then deletes the team's game data). */
  async forget(acct) {
    await this.revokeAll(acct);
    if (acct.recovery) await this.storage.delete('recovery:' + acct.recovery);
    const members = (await this.storage.get('team:' + acct.team)) || [];
    await this.storage.put('team:' + acct.team, members.filter(x => x !== acct.id));
    await this.storage.delete('acct:' + acct.id);
    return { ok: true, id: acct.id, team: acct.team };
  }

  async deleteSelf(token) {
    const acct = await this.me(token);
    if (!acct) return bad('Sign in to RootTrainer.', 401);
    return this.forget(acct);
  }

  /* ---------- admin (the Worker checks TRIVIA_ADMIN_KEY first) ---------- */

  async members(team) {
    if (!TEAM.test(team)) return bad('Team required.', 400);
    const out = [];
    for (const id of (await this.storage.get('team:' + team)) || []) {
      const a = await this.storage.get('acct:' + id);
      if (a) out.push({ id, name: a.name, created: a.created, devices: (a.sessions || []).length });
    }
    return { ok: true, team, members: out };
  }

  async remove(id) {
    if (!PLAYER.test(id)) return bad('Player id required.', 400);
    const acct = await this.storage.get('acct:' + id);
    if (!acct) return bad('No such player.', 404);
    return this.forget(acct);
  }
}
