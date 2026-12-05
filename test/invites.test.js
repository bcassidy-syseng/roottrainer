// RT-02b: organizer-only invites (personal and room, shown as QR codes) and linking another device.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Accounts, PERSONAL_TTL, LINK_TTL } from '../src/accounts.js';
import { setup, memoryStorage, INVITES, ADMIN } from './helpers/worker-env.js';
import '../public/qr.js';

const make = () => {
  let now = 5_000_000;
  const a = new Accounts(memoryStorage(), { ROOTTRAINER_INVITES: JSON.stringify(INVITES) }, { now: () => now });
  return { a, advance: ms => { now += ms; } };
};

test('the team code makes the organizer once, then only invites let people join', async () => {
  const { a } = make();
  const owner = await a.handle('/auth/join', { name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  assert.equal(owner.owner, true);
  assert.equal((await a.session(owner.token)).owner, true);
  const again = await a.handle('/auth/join', { name: 'Eve', invite: INVITES.alpha, ip: 'e' });
  assert.equal(again.ok, false);
  assert.match(again.error, /joins by invitation/);
  assert.equal((await a.handle('/auth/join', { name: 'Ann', invite: INVITES.beta, ip: 'b' })).owner, true, 'each team has its own organizer');
});

test('only the organizer can invite; personal invites work once and expire after 7 days', async () => {
  const { a, advance } = make();
  const owner = await a.handle('/auth/join', { name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const inv = await a.handle('/auth/invites/create', { token: owner.token });
  assert.match(inv.code, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(inv.invite.kind, 'personal'); assert.equal(inv.invite.max, 1);
  const p = await a.handle('/auth/join', { name: 'Pat', invite: inv.code, ip: 'p' });
  assert.equal(p.ok, true); assert.equal(p.team, 'alpha'); assert.equal(p.owner, undefined);
  assert.equal((await a.handle('/auth/invites/create', { token: p.token })).status, 403, 'players cannot invite');
  assert.equal((await a.handle('/auth/invites', { token: p.token })).status, 403);
  assert.equal((await a.handle('/auth/join', { name: 'Again', invite: inv.code, ip: 'q' })).ok, false, 'used once');
  const late = await a.handle('/auth/invites/create', { token: owner.token });
  advance(PERSONAL_TTL + 1);
  assert.equal((await a.handle('/auth/join', { name: 'Late', invite: late.code, ip: 'r' })).ok, false, 'expired');
});

test('room invites: organizer picks seats and minutes, capped; cancel stops them; list shows who joined', async () => {
  const { a, advance } = make();
  const owner = await a.handle('/auth/join', { name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const room = await a.handle('/auth/invites/create', { token: owner.token, kind: 'room', uses: 3, minutes: 30 });
  assert.equal(room.invite.max, 3);
  for (const n of ['A', 'B', 'C']) assert.equal((await a.handle('/auth/join', { name: n, invite: room.code, ip: 'room' })).ok, true, n);
  assert.equal((await a.handle('/auth/join', { name: 'D', invite: room.code, ip: 'room' })).ok, false, 'room full');
  const huge = await a.handle('/auth/invites/create', { token: owner.token, kind: 'room', uses: 9999, minutes: 99999 });
  assert.equal(huge.invite.max, 100);
  assert.equal(huge.invite.expires - huge.invite.created, 240 * 60000);
  const list = await a.handle('/auth/invites', { token: owner.token });
  const first = list.invites.find(i => i.iid === room.invite.iid);
  assert.deepEqual(first.joined.map(j => j.name), ['A', 'B', 'C']);
  assert.equal(first.status, 'used');
  assert.equal((await a.handle('/auth/invites/revoke', { token: owner.token, iid: huge.invite.iid })).invite.status, 'cancelled');
  assert.equal((await a.handle('/auth/join', { name: 'E', invite: huge.code, ip: 'x' })).ok, false, 'cancelled');
  const short = await a.handle('/auth/invites/create', { token: owner.token, kind: 'room', uses: 10, minutes: 15 });
  advance(15 * 60000 + 1);
  assert.equal((await a.handle('/auth/join', { name: 'F', invite: short.code, ip: 'y' })).ok, false, 'room window closed');
  assert.ok(!JSON.stringify(list).includes(room.code), 'the list never shows codes');
});

test('invite codes are stored only as hashes, and guessing them counts toward the lockout', async () => {
  const { a } = make();
  const owner = await a.handle('/auth/join', { name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const inv = await a.handle('/auth/invites/create', { token: owner.token });
  assert.ok(![...a.storage.m.keys(), ...[...a.storage.m.values()].map(v => JSON.stringify(v))].some(x => x.includes(inv.code)));
  for (let i = 0; i < 10; i++) await a.handle('/auth/join', { name: 'G', invite: 'A'.repeat(21) + i, ip: 'guess' });
  assert.equal((await a.handle('/auth/join', { name: 'G', invite: inv.code, ip: 'guess' })).status, 429);
});

test('link a device: one-time, 5 minutes, newest code only, same account', async () => {
  const { a, advance } = make();
  const owner = await a.handle('/auth/join', { name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const old = await a.handle('/auth/link', { token: owner.token });
  const l = await a.handle('/auth/link', { token: owner.token });
  assert.equal((await a.handle('/auth/link/claim', { link: old.code, ip: 'p' })).ok, false, 'older code replaced');
  const phone = await a.handle('/auth/link/claim', { link: l.code, ip: 'p' });
  assert.equal(phone.ok, true); assert.equal(phone.name, 'Bryan');
  assert.equal((await a.session(phone.token)).owner, true, 'same account, same role');
  assert.equal((await a.handle('/auth/link/claim', { link: l.code, ip: 'p' })).ok, false, 'single use');
  const slow = await a.handle('/auth/link', { token: owner.token });
  advance(LINK_TTL + 1);
  assert.equal((await a.handle('/auth/link/claim', { link: slow.code, ip: 'p' })).ok, false, 'expired');
  assert.equal((await a.handle('/auth/link', { token: 'f'.repeat(64) })).status, 401);
});

test('organizer deleting their account leaves the role vacant (never silently handed on); admin can assign it', async () => {
  const { a } = make();
  const owner = await a.handle('/auth/join', { name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const inv = await a.handle('/auth/invites/create', { token: owner.token });
  const p = await a.handle('/auth/join', { name: 'Pat', invite: inv.code, ip: 'p' });
  await a.handle('/auth/delete', { token: owner.token });
  assert.equal((await a.session(p.token)).owner, undefined, 'Pat did not become organizer');
  const pat = (await a.handle('/auth/admin/members', { team: 'alpha' })).members[0];
  assert.equal((await a.handle('/auth/admin/owner', { team: 'alpha', id: pat.id })).ok, true);
  assert.equal((await a.session(p.token)).owner, true);
});

test('Worker: invite and link routes need a session, link claim sets the cookie, admin can assign the organizer', async () => {
  const { call, join, cookieOf } = setup();
  for (const [path, body] of [['/api/invites', undefined], ['/api/invites', {}], ['/api/invites/revoke', {}], ['/api/auth/link', {}]]) assert.equal((await call(path, { body })).status, 401, path);
  const o = await join('Bryan');
  assert.equal((await (await call('/api/auth/me', { cookie: o.cookie })).json()).owner, true);
  const p = await join('Pat');
  assert.equal((await call('/api/invites', { body: {}, cookie: p.cookie })).status, 403);
  const link = await (await call('/api/auth/link', { body: {}, cookie: p.cookie })).json();
  const claim = await call('/api/auth/link/claim', { body: { link: link.code } });
  assert.equal(claim.status, 200);
  assert.equal((await (await call('/api/auth/me', { cookie: cookieOf(claim) })).json()).name, 'Pat');
  const members = await (await call('/api/admin/members?team=alpha', { headers: { Authorization: 'Bearer ' + ADMIN } })).json();
  const patId = members.members.find(m => m.name === 'Pat').id;
  assert.equal((await call('/api/admin/owner?team=alpha', { body: { id: patId }, headers: { Authorization: 'Bearer ' + ADMIN } })).status, 200);
  assert.equal((await (await call('/api/auth/me', { cookie: p.cookie })).json()).owner, true);
});

test('the bundled QR encoder fits invite and device links', () => {
  for (const url of ['https://roottrainer.app/#join=' + 'A'.repeat(22), 'https://roottrainer.app/#link=' + 'b'.repeat(22)]) {
    const m = globalThis.RTQR.matrix(url);
    assert.ok(m.length >= 21 && m.length <= 57);
    assert.match(globalThis.RTQR.svg(url, 'Invite'), /^<svg class="qr"[^>]*aria-label="Invite"/);
  }
});
