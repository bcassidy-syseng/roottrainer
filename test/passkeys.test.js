// RT-02c: passkeys. A software authenticator makes real ES256/RS256 credentials and WebAuthn responses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, ADMIN } from './helpers/worker-env.js';
import { b64u, cbor, derToRaw } from '../src/webauthn.js';

const enc = new TextEncoder();
const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

/** Minimal CBOR encoder for the test authenticator. */
function cborEnc(v) {
  const head = (major, n) => n < 24 ? [major << 5 | n] : n < 256 ? [major << 5 | 24, n] : n < 65536 ? [major << 5 | 25, n >> 8, n & 255] : [major << 5 | 26, n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (typeof v === 'number') return Uint8Array.from(v >= 0 ? head(0, v) : head(1, -1 - v));
  if (typeof v === 'string') { const b = enc.encode(v); return cat(Uint8Array.from(head(3, b.length)), b); }
  if (v instanceof Uint8Array) return cat(Uint8Array.from(head(2, v.length)), v);
  if (v instanceof Map) return cat(Uint8Array.from(head(5, v.size)), ...[...v].flatMap(([k, x]) => [cborEnc(k), cborEnc(x)]));
  throw new Error('unsupported');
}
const rawToDer = raw => {
  const int = b => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; b = b.slice(i); if (b[0] & 0x80) b = cat(Uint8Array.of(0), b); return cat(Uint8Array.of(2, b.length), b); };
  const body = cat(int(raw.slice(0, 32)), int(raw.slice(32)));
  return cat(Uint8Array.of(0x30, body.length), body);
};

async function authenticator(kind = 'es256', { rpId = 'roottrainer.app', origin = 'https://roottrainer.app' } = {}) {
  const credId = crypto.getRandomValues(new Uint8Array(16));
  let keys, cose;
  if (kind === 'es256') {
    keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const j = await crypto.subtle.exportKey('jwk', keys.publicKey);
    cose = new Map([[1, 2], [3, -7], [-1, 1], [-2, b64u.dec(j.x)], [-3, b64u.dec(j.y)]]);
  } else {
    keys = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const j = await crypto.subtle.exportKey('jwk', keys.publicKey);
    cose = new Map([[1, 3], [3, -257], [-1, b64u.dec(j.n)], [-2, b64u.dec(j.e)]]);
  }
  let count = 0, userHandle = null;
  const a = {
    id: b64u.enc(credId), counter: on => { count = on; },
    async create(publicKey, o = {}) {
      userHandle = publicKey.user.id;
      const rpHash = await sha(enc.encode(o.rpId || rpId));
      const ad = cat(rpHash, Uint8Array.of(0x45), new Uint8Array(4), new Uint8Array(16), Uint8Array.of(0, 16), credId, cborEnc(cose));
      const cd = enc.encode(JSON.stringify({ type: o.type || 'webauthn.create', challenge: o.challenge || publicKey.challenge, origin: o.origin || origin, crossOrigin: false }));
      return { id: b64u.enc(credId), clientDataJSON: b64u.enc(cd), attestationObject: b64u.enc(cborEnc(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', ad]]))) };
    },
    async get(publicKey, o = {}) {
      if (count) count++;
      const ad = cat(await sha(enc.encode(o.rpId || rpId)), Uint8Array.of(o.noUp ? 0x04 : 0x05), Uint8Array.of(count >>> 24, (count >> 16) & 255, (count >> 8) & 255, count & 255));
      const cd = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge: o.challenge || publicKey.challenge, origin: o.origin || origin }));
      const signed = cat(ad, await sha(cd));
      let sig = new Uint8Array(kind === 'es256' ? await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, signed) : await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, keys.privateKey, signed));
      if (kind === 'es256') sig = rawToDer(sig);
      if (o.tamper) sig[sig.length - 1] ^= 1;
      return { id: o.id || b64u.enc(credId), clientDataJSON: b64u.enc(cd), authenticatorData: b64u.enc(ad), signature: b64u.enc(sig), userHandle: o.userHandle || userHandle };
    }
  };
  return a;
}

async function world() {
  const w = setup();
  const register = async (cookie, auth, label = 'Laptop') => {
    const opts = await (await w.call('/api/auth/passkey/register/options', { body: {}, cookie })).json();
    return w.call('/api/auth/passkey/register', { body: { credential: await auth.create(opts.publicKey), label }, cookie });
  };
  const options = async () => (await (await w.call('/api/auth/passkey/login/options', { body: {} })).json()).publicKey;
  const login = async (auth, o) => w.call('/api/auth/passkey/login', { body: { credential: await auth.get(await options(), o) } });
  return { ...w, register, login, options };
}

test('CBOR and DER helpers', () => {
  assert.deepEqual([...cbor(cborEnc(new Map([[1, 'a'], [-2, Uint8Array.of(9)]])))[0]], [[1, 'a'], [-2, Uint8Array.of(9)]]);
  const raw = Uint8Array.from({ length: 64 }, (_, i) => i ? i : 0x90);
  assert.deepEqual(derToRaw(rawToDer(raw)), raw);
});

for (const kind of ['es256', 'rs256']) test(`${kind}: save a passkey while signed in, then sign in with it on a new device`, async () => {
  const { join, register, login, call, cookieOf } = await world();
  const o = await join('Bryan');
  const auth = await authenticator(kind);
  const r = await register(o.cookie, auth);
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).passkeys.map(p => p.label), ['Laptop']);
  const res = await login(auth);
  assert.equal(res.status, 200);
  const me = await (await call('/api/auth/me', { cookie: cookieOf(res) })).json();
  assert.equal(me.name, 'Bryan'); assert.equal(me.owner, undefined); assert.equal(me.developer, undefined);
});

test('registration needs a session, a fresh one-time challenge, this origin and this site', async () => {
  const { join, call, register } = await world();
  assert.equal((await call('/api/auth/passkey/register/options', { body: {} })).status, 401);
  const o = await join('Bryan');
  const auth = await authenticator();
  const opts = (await (await call('/api/auth/passkey/register/options', { body: {}, cookie: o.cookie })).json()).publicKey;
  assert.equal(opts.rp.id, 'roottrainer.app'); assert.equal(opts.authenticatorSelection.residentKey, 'required');
  for (const bad of [{ origin: 'https://evil.example' }, { rpId: 'evil.example' }, { challenge: 'x'.repeat(43) }, { type: 'webauthn.get' }]) {
    const fresh = (await (await call('/api/auth/passkey/register/options', { body: {}, cookie: o.cookie })).json()).publicKey;
    assert.equal((await call('/api/auth/passkey/register', { body: { credential: await auth.create(fresh, bad) }, cookie: o.cookie })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await call('/api/auth/passkey/register', { body: { credential: await auth.create(opts) }, cookie: o.cookie })).status, 400, 'challenge used up');
  assert.equal((await register(o.cookie, auth)).status, 200);
  assert.equal((await register(o.cookie, auth)).status, 409, 'same passkey twice');
});

test('sign-in rejects other sites, forged signatures, unissued or reused challenges, and missing presence', async () => {
  const { join, register, login, options, call } = await world();
  const o = await join('Bryan');
  const auth = await authenticator();
  await register(o.cookie, auth);
  for (const bad of [{ origin: 'https://evil.example' }, { rpId: 'evil.example' }, { tamper: true }, { challenge: b64u.enc(new Uint8Array(32)) }, { noUp: true }])
    assert.notEqual((await login(auth, bad)).status, 200, JSON.stringify(bad));
  const opts = await options();
  const cred = await auth.get(opts);
  assert.equal((await call('/api/auth/passkey/login', { body: { credential: cred } })).status, 200);
  assert.notEqual((await call('/api/auth/passkey/login', { body: { credential: cred } })).status, 200, 'replay');
  const stranger = await authenticator();
  await stranger.create({ challenge: 'x', user: { id: 'eA' } });
  assert.equal((await login(stranger)).status, 403, 'unknown passkey');
});

test('a passkey only signs in as its own account, and a cloned counter is refused', async () => {
  const { join, register, login } = await world();
  const a = await join('Bryan'), p = await join('Pat');
  const auth = await authenticator();
  await register(a.cookie, auth);
  assert.equal((await login(auth, { userHandle: b64u.enc(new TextEncoder().encode('1'.repeat(20))) })).status, 403);
  const hw = await authenticator(); hw.counter(5);
  await register(p.cookie, hw);
  assert.equal((await login(hw)).status, 200);
  hw.counter(3);   // a copy with an older counter
  assert.equal((await login(hw)).status, 403);
});

test('removing a passkey, deleting the account, or retiring the team stops it working', async () => {
  const { join, register, login, call, env } = await world();
  const o = await join('Bryan'), p = await join('Pat');
  const one = await authenticator(), two = await authenticator(), three = await authenticator();
  await register(o.cookie, one); await register(o.cookie, two, 'Phone'); await register(p.cookie, three);
  const list = await (await call('/api/auth/passkeys', { cookie: o.cookie })).json();
  assert.deepEqual(list.passkeys.map(k => k.label), ['Laptop', 'Phone']);
  assert.equal((await call('/api/auth/passkey/remove', { body: { cred: three.id }, cookie: o.cookie })).status, 404, 'not yours');
  await call('/api/auth/passkey/remove', { body: { cred: one.id }, cookie: o.cookie });
  assert.equal((await login(one)).status, 403);
  assert.equal((await login(two)).status, 200);
  await call('/api/auth/delete', { body: { confirm: 'Pat' }, cookie: p.cookie });
  assert.equal((await login(three)).status, 403);
  env.ROOTTRAINER_INVITES = JSON.stringify({ beta: 'beta-secret-1234567890' });
  assert.equal((await login(two)).status, 403, 'retired team');
  assert.ok(ADMIN);
});

test('the passkey site comes from config, not the request host', async () => {
  const { env, join, call } = await world();
  env.PASSKEY_RP_ID = 'example.test'; env.PASSKEY_ORIGIN = 'https://example.test';
  const o = await join('Bryan');
  const opts = await (await call('/api/auth/passkey/register/options', { body: {}, cookie: o.cookie })).json();
  assert.equal(opts.publicKey.rp.id, 'example.test');
  const auth = await authenticator('es256', { rpId: 'example.test', origin: 'https://example.test' });
  assert.equal((await call('/api/auth/passkey/register', { body: { credential: await auth.create(opts.publicKey) }, cookie: o.cookie })).status, 200);
  const lo = (await (await call('/api/auth/passkey/login/options', { body: {} })).json()).publicKey;
  assert.equal(lo.rpId, 'example.test');
  assert.equal((await call('/api/auth/passkey/login', { body: { credential: await auth.get(lo) } })).status, 200);
});
