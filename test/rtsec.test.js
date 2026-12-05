import test from 'node:test';
import assert from 'node:assert/strict';
import { Accounts } from '../src/accounts.js';
import { cbor, parseAuthData, derToRaw } from '../src/webauthn.js';

test('malformed WebAuthn data is rejected without large work', () => {
  for (const bytes of [[0x9a, 0xff, 0xff, 0xff, 0xff], [0xba, 0, 0x40, 0, 0], [0x58, 9, 1], [0x19, 1], [], Array(20).fill(0x81)])
    assert.throws(() => cbor(new Uint8Array(bytes)), { webauthn: true });
  assert.throws(() => derToRaw(new Uint8Array([0x30, 6, 2, 40, 1, 2, 1, 1])), { webauthn: true });
});

test('sign-in does not decode attached credential data', () => {
  const ad = new Uint8Array(60); ad[32] = 0x41; ad.set([0x9a, 0xff, 0xff, 0xff, 0xff], 55);
  assert.equal(parseAuthData(ad).cose, undefined);
});

test('rotation and global sign-out cancel device codes; deletion scrubs invite history', async () => {
  const m = new Map(), copy = structuredClone;
  const storage = { get: async k => copy(m.get(k)), put: async (k, v) => m.set(k, copy(v)), delete: async k => m.delete(k), transaction: async fn => fn(storage) };
  const a = new Accounts(storage, { ROOTTRAINER_INVITES: JSON.stringify({ alpha: 'alpha-secret-123456' }) });
  const dev = await a.handle('/auth/admin/bootstrap', { team: 'alpha', name: 'Dev', invite: 'alpha-secret-123456' });
  const { id } = await a.session(dev.token);
  await a.setDeveloper('alpha', id, 'grant');
  for (const end of ['/auth/rotate', '/auth/logout-all']) {
    const { code } = await a.handle('/auth/link', { token: dev.token });
    await a.handle(end, { token: dev.token });
    assert.equal((await a.handle('/auth/link/claim', { link: code })).ok, false);
  }
  const again = await a.handle('/auth/admin/bootstrap', { team: 'alpha', name: 'X', invite: 'alpha-secret-123456' });
  assert.equal(again.ok, false);
  const fresh = await a.issue(await storage.get('acct:' + id));
  const { code } = await a.handle('/auth/invites/create', { token: fresh.token, kind: 'room' });
  const p = await a.handle('/auth/join', { name: 'Pat', invite: code });
  await a.handle('/auth/delete', { token: p.token });
  const [inv] = (await a.handle('/auth/invites', { token: fresh.token })).invites;
  assert.deepEqual(inv.joined.map(j => j.name), ['Former player']);
  assert.equal(inv.used, 1);
});
