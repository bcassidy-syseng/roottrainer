/*
 * Passkeys (WebAuthn Level 2), verified with WebCrypto only: no outside service, no dependencies.
 * Registration accepts any attestation format but ignores the statement (attestation: 'none'): RootTrainer
 * trusts the account that is signed in, not a device vendor. Keys: ES256 (COSE -7, P-256) and RS256 (-257).
 */
export const b64u = {
  enc: bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: str => { const s = String(str).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0)); }
};
const sha256 = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const fail = msg => { throw Object.assign(new Error(msg), { webauthn: true }); };

/** A small CBOR decoder: enough for attestation objects and COSE keys. Returns [value, nextOffset]. */
export function cbor(buf, at = 0, depth = 0) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const need = k => { if (k > b.length - at) fail('Truncated CBOR'); };
  if (depth > 8) fail('CBOR too deep');
  need(1);
  const head = b[at++], major = head >> 5, info = head & 31;
  let n;
  if (info >= 24 && info <= 27) need(1 << (info - 24));
  if (info < 24) n = info;
  else if (info === 24) n = b[at++];
  else if (info === 25) { n = (b[at] << 8) | b[at + 1]; at += 2; }
  else if (info === 26) { n = ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3]; at += 4; }
  else if (info === 27) { n = 0; for (let i = 0; i < 8; i++) n = n * 256 + b[at + i]; at += 8; }
  else fail('Unsupported CBOR');
  // Every declared byte or item needs at least one byte of input (two per map entry).
  if (major >= 2 && major <= 5) need(major === 5 ? n * 2 : n);
  switch (major) {
    case 0: return [n, at];
    case 1: return [-1 - n, at];
    case 2: return [b.slice(at, at + n), at + n];
    case 3: return [new TextDecoder().decode(b.slice(at, at + n)), at + n];
    case 4: { const out = []; for (let i = 0; i < n; i++) { let v; [v, at] = cbor(b, at, depth + 1); out.push(v); } return [out, at]; }
    case 5: { const out = new Map(); for (let i = 0; i < n; i++) { let k, v; [k, at] = cbor(b, at, depth + 1); [v, at] = cbor(b, at, depth + 1); out.set(k, v); } return [out, at]; }
    case 7: return [info === 20 ? false : info === 21 ? true : null, at];
    default: return fail('Unsupported CBOR');
  }
}

/** Authenticator data: rpIdHash, flags, signCount, and (when AT is set) the credential and its COSE key. */
export function parseAuthData(ad, attested = false) {
  if (ad.length < 37) fail('Bad authenticator data');
  const flags = ad[32], out = { rpIdHash: ad.slice(0, 32), up: !!(flags & 1), uv: !!(flags & 4), signCount: new DataView(ad.buffer, ad.byteOffset + 33, 4).getUint32(0) };
  // Only registration reads the credential: sign-in never decodes caller-supplied CBOR.
  if (attested && flags & 0x40) {
    const len = (ad[53] << 8) | ad[54];
    if (!len || len > 1023 || 55 + len >= ad.length) fail('Bad credential');
    out.credId = ad.slice(55, 55 + len);
    out.cose = cbor(ad, 55 + len)[0];
  }
  return out;
}

/** A COSE public key as a JWK WebCrypto can import, with its algorithm. */
export function coseToJwk(cose) {
  const alg = cose.get(3), kty = cose.get(1);
  if (alg === -7 && kty === 2 && cose.get(-1) === 1) return { alg: -7, jwk: { kty: 'EC', crv: 'P-256', x: b64u.enc(cose.get(-2)), y: b64u.enc(cose.get(-3)), ext: true } };
  if (alg === -257 && kty === 3) return { alg: -257, jwk: { kty: 'RSA', n: b64u.enc(cose.get(-1)), e: b64u.enc(cose.get(-2)), alg: 'RS256', ext: true } };
  return fail('Unsupported passkey type');
}

/** ECDSA signatures in WebAuthn are DER; WebCrypto wants r || s, 32 bytes each. */
export function derToRaw(der) {
  if (der.length < 8 || der.length > 80 || der[0] !== 0x30) fail('Bad signature');
  let at = 2;
  if (der[1] & 0x80) at = 2 + (der[1] & 0x7f);
  const part = () => {
    if (der[at] !== 0x02) fail('Bad signature');
    const len = der[at + 1];
    if (!len || at + 2 + len > der.length) fail('Bad signature');
    let v = der.slice(at + 2, at + 2 + len); at += 2 + len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    if (v.length > 32) fail('Bad signature');
    const out = new Uint8Array(32); out.set(v, 32 - v.length); return out;
  };
  const r = part(), s = part(), raw = new Uint8Array(64); raw.set(r); raw.set(s, 32); return raw;
}

function checkClient(clientDataJSON, type, origin) {
  let c; try { c = JSON.parse(new TextDecoder().decode(clientDataJSON)); } catch { fail('Bad client data'); }
  if (c.type !== type) fail('Wrong ceremony');
  if (c.origin !== origin) fail('Wrong origin');
  if (c.crossOrigin === true) fail('Cross-origin passkey use');
  return c;
}

/** Registration: returns { credId, alg, jwk, signCount } once the client data, rpId and user presence check out. */
export async function verifyRegistration({ clientDataJSON, attestationObject }, { challenge, origin, rpId }) {
  const cd = b64u.dec(clientDataJSON), c = checkClient(cd, 'webauthn.create', origin);
  if (c.challenge !== challenge) fail('Wrong challenge');
  const att = cbor(b64u.dec(attestationObject))[0];
  if (!(att instanceof Map) || !(att.get('authData') instanceof Uint8Array)) fail('Bad attestation');
  const ad = parseAuthData(att.get('authData'), true);
  if (!equal(ad.rpIdHash, await sha256(new TextEncoder().encode(rpId)))) fail('Wrong site');
  if (!ad.up) fail('No user presence');
  if (!ad.credId || !ad.cose) fail('No credential');
  const { alg, jwk } = coseToJwk(ad.cose);
  await importKey(alg, jwk);   // refuses keys WebCrypto can't use
  return { credId: b64u.enc(ad.credId), alg, jwk, signCount: ad.signCount, uv: ad.uv };
}

/** Sign-in: verifies the assertion against a stored key. Returns { signCount, challenge }. */
export async function verifyAssertion({ clientDataJSON, authenticatorData, signature }, { origin, rpId, alg, jwk }) {
  const cd = b64u.dec(clientDataJSON), c = checkClient(cd, 'webauthn.get', origin);
  const adBytes = b64u.dec(authenticatorData), ad = parseAuthData(adBytes);
  if (!equal(ad.rpIdHash, await sha256(new TextEncoder().encode(rpId)))) fail('Wrong site');
  if (!ad.up) fail('No user presence');
  const signed = new Uint8Array(adBytes.length + 32);
  signed.set(adBytes); signed.set(await sha256(cd), adBytes.length);
  const key = await importKey(alg, jwk), sig = b64u.dec(signature);
  const ok = alg === -7
    ? await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(sig), signed)
    : await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, sig, signed);
  if (!ok) fail('Bad signature');
  return { signCount: ad.signCount, challenge: c.challenge, uv: ad.uv };
}

function importKey(alg, jwk) {
  return alg === -7
    ? crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    : crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
}
const equal = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
