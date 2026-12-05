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

test('only the private admin bootstrap can use a team code; public joins require an invite', async () => {
  const { a } = make();
  assert.equal((await a.handle('/auth/join', { name: 'Before bootstrap', invite: INVITES.alpha, ip: 'pre' })).ok, false);
  const owner = await a.handle('/auth/admin/bootstrap', { team: 'alpha', name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const ownerId = (await a.session(owner.token)).id;
  assert.equal((await a.setDeveloper('alpha', ownerId, 'grant')).ok, true);
  assert.equal(owner.owner, undefined, 'bootstrap alone never grants privileges');
  assert.equal((await a.session(owner.token)).owner, true);
  const again = await a.handle('/auth/join', { name: 'Eve', invite: INVITES.alpha, ip: 'e' });
  assert.equal(again.ok, false);
  assert.match(again.error, /Invalid invite|expired or been used/);
  const other = await a.handle('/auth/admin/bootstrap', { team: 'beta', name: 'Ann', invite: INVITES.beta, ip: 'b' });
  assert.equal(other.ok, true);
  assert.equal((await a.session(other.token)).owner, undefined);
  assert.equal((await a.handle('/auth/invites/create', { token: other.token })).status, 403);
});

test('only the organizer can invite; personal invites work once and expire after 7 days', async () => {
  const { a, advance } = make();
  const owner = await a.handle('/auth/admin/bootstrap', { team: 'alpha', name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const ownerId = (await a.session(owner.token)).id;
  assert.equal((await a.setDeveloper('alpha', ownerId, 'grant')).ok, true);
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
  const owner = await a.handle('/auth/admin/bootstrap', { team: 'alpha', name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const ownerId = (await a.session(owner.token)).id;
  assert.equal((await a.setDeveloper('alpha', ownerId, 'grant')).ok, true);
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
  const owner = await a.handle('/auth/admin/bootstrap', { team: 'alpha', name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const ownerId = (await a.session(owner.token)).id;
  assert.equal((await a.setDeveloper('alpha', ownerId, 'grant')).ok, true);
  const inv = await a.handle('/auth/invites/create', { token: owner.token });
  assert.ok(![...a.storage.m.keys(), ...[...a.storage.m.values()].map(v => JSON.stringify(v))].some(x => x.includes(inv.code)));
  for (let i = 0; i < 10; i++) await a.handle('/auth/join', { name: 'G', invite: 'A'.repeat(21) + i, ip: 'guess' });
  assert.equal((await a.handle('/auth/join', { name: 'G', invite: inv.code, ip: 'guess' })).status, 429);
});

test('link a device: one-time, 5 minutes, newest code only, same account', async () => {
  const { a, advance } = make();
  const owner = await a.handle('/auth/admin/bootstrap', { team: 'alpha', name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const ownerId = (await a.session(owner.token)).id;
  assert.equal((await a.setDeveloper('alpha', ownerId, 'grant')).ok, true);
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
  const owner = await a.handle('/auth/admin/bootstrap', { team: 'alpha', name: 'Bryan', invite: INVITES.alpha, ip: 'o' });
  const ownerId = (await a.session(owner.token)).id;
  assert.equal((await a.setDeveloper('alpha', ownerId, 'grant')).ok, true);
  const inv = await a.handle('/auth/invites/create', { token: owner.token });
  const p = await a.handle('/auth/join', { name: 'Pat', invite: inv.code, ip: 'p' });
  await a.handle('/auth/delete', { token: owner.token });
  assert.equal((await a.session(p.token)).owner, undefined, 'Pat did not become organizer');
  const pat = (await a.handle('/auth/admin/members', { team: 'alpha' })).members[0];
  assert.equal((await a.handle('/auth/admin/owner', { team: 'alpha', id: pat.id })).status, 410);
  assert.equal((await a.session(p.token)).owner, undefined);
  assert.equal((await a.setDeveloper('alpha', pat.id, 'grant')).ok, true);
  assert.equal((await a.session(p.token)).owner, true);
});

test('Worker: invite and link routes need a session, link claim sets the cookie, admin can assign the organizer', async () => {
  const { call, join, cookieOf } = setup();
  for (const [path, body] of [['/api/invites', undefined], ['/api/invites', {}], ['/api/invites/revoke', {}], ['/api/auth/link', {}]]) assert.equal((await call(path, { body })).status, 401, path);
  const o = await join('Bryan');
  const oId = (await (await call('/api/auth/me', { cookie: o.cookie })).json()).id;
  assert.equal((await call('/api/admin/developer?team=alpha', { body: { id: oId, action: 'grant' }, headers: { Authorization: 'Bearer ' + ADMIN } })).status, 200);
  assert.equal((await (await call('/api/auth/me', { cookie: o.cookie })).json()).owner, true);
  const p = await join('Pat');
  assert.equal((await call('/api/invites', { body: {}, cookie: p.cookie })).status, 403);
  const link = await (await call('/api/auth/link', { body: {}, cookie: p.cookie })).json();
  const claim = await call('/api/auth/link/claim', { body: { link: link.code } });
  assert.equal(claim.status, 200);
  assert.equal((await (await call('/api/auth/me', { cookie: cookieOf(claim) })).json()).name, 'Pat');
  const members = await (await call('/api/admin/members?team=alpha', { headers: { Authorization: 'Bearer ' + ADMIN } })).json();
  const patId = members.members.find(m => m.name === 'Pat').id;
  assert.equal((await call('/api/admin/owner?team=alpha', { body: { id: patId }, headers: { Authorization: 'Bearer ' + ADMIN } })).status, 410);
  assert.equal((await (await call('/api/auth/me', { cookie: p.cookie })).json()).owner, undefined);
});

test('the bundled QR encoder fits invite and device links', () => {
  for (const url of ['https://roottrainer.app/#join=' + 'A'.repeat(22), 'https://roottrainer.app/#link=' + 'b'.repeat(22)]) {
    const m = globalThis.RTQR.matrix(url);
    assert.ok(m.length >= 21 && m.length <= 57);
    assert.match(globalThis.RTQR.svg(url, 'Invite'), /^<svg class="qr"[^>]*aria-label="Invite"/);
  }
});


test('Developer invitations: explicit bearer grant, private destination, scoped list and cancellation', async () => {
  const { call, join, cookieOf, env, playRound } = setup();
  env.ROOTTRAINER_INVITES = JSON.stringify({ ...INVITES, friends: 'friends-secret-123456789' });
  const owner = await join('Developer', 'alpha');
  const coworker = await join('Coworker', 'alpha');
  const other = await join('Other organizer', 'beta');
  const headers = { Authorization: 'Bearer ' + ADMIN };
  const members = await (await call('/api/admin/members?team=alpha', { headers })).json();
  const id = members.members.find(m => m.name === 'Developer').id;
  const grant = { id, action: 'grant' };
  const admin = '/api/admin/developer?team=alpha';
  assert.equal((await call(admin, { body: grant, cookie: owner.cookie })).status, 403);
  assert.equal((await call(admin, { body: grant, headers: { Authorization: 'Bearer ' + 'x'.repeat(40) } })).status, 403);
  assert.equal((await call('/api/admin/developer?team=beta', { body: grant, headers })).status, 404);
  for (const actor of [owner, coworker, other]) {
    assert.equal((await call('/api/invites/teams', { cookie: actor.cookie })).status, 403);
    assert.equal((await call('/api/invites?team=friends', { cookie: actor.cookie })).status, 403);
    assert.equal((await call('/api/invites', { cookie: actor.cookie, body: { kind: 'personal', team: 'friends', developer: true } })).status, 403);
    assert.equal((await call('/api/invites/revoke', { cookie: actor.cookie, body: { team: 'friends', iid: 'fake' } })).status, 403);
  }
  assert.equal((await call('/api/invites/teams')).status, 401);
  assert.equal((await call(admin, { body: grant, headers })).status, 200);
  const me = await (await call('/api/auth/me', { cookie: owner.cookie })).json();
  assert.equal(me.developer, true);
  assert.equal(me.team, 'alpha');
  assert.equal((await (await call('/api/auth/me', { cookie: other.cookie })).json()).developer, undefined);
  const available = await (await call('/api/invites/teams', { cookie: owner.cookie })).json();
  assert.deepEqual(available.teams, ['alpha', 'beta', 'friends']);
  assert.ok(!JSON.stringify(available).includes(INVITES.alpha));
  for (const team of ['unknown', 'constructor', '', null, []]) {
    assert.equal((await call('/api/invites', { cookie: owner.cookie, body: { team } })).status, 404);
  }
  assert.equal((await call('/api/invites', { cookie: owner.cookie, body: { team: 'friends' }, origin: 'https://evil.example' })).status, 403);
  const created = await call('/api/invites', { cookie: owner.cookie, body: { team: 'friends', kind: 'personal' } });
  assert.equal(created.status, 200);
  const inv = await created.json();
  const joined = await call('/api/auth/join', { body: { name: 'Friend', invite: inv.code } });
  assert.equal(joined.status, 201);
  const friend = await joined.json(), friendCookie = cookieOf(joined);
  assert.equal(friend.team, 'friends');
  assert.equal(friend.owner, undefined);
  const friendMe = await (await call('/api/auth/me', { cookie: friendCookie })).json();
  assert.equal(friendMe.owner, undefined, 'first invitee does not inherit organizer rights');
  assert.equal(friendMe.developer, undefined);
  assert.equal((await call('/api/invites', { cookie: friendCookie, body: {} })).status, 403);
  assert.equal((await call('/api/auth/join', { body: { name: 'Replay', invite: inv.code } })).status, 403);
  await playRound(owner.cookie); await playRound(friendCookie);
  const friendBoards = JSON.stringify(await (await call('/api/boards', { cookie: friendCookie })).json());
  assert.ok(friendBoards.includes('Friend') && !friendBoards.includes('Developer'));
  const devBoards = JSON.stringify(await (await call('/api/boards?team=friends', { cookie: owner.cookie })).json());
  assert.ok(devBoards.includes('Developer') && !devBoards.includes('Friend'), 'developer invitation role does not change gameplay scope');
  const room = await (await call('/api/invites', { cookie: owner.cookie, body: { team: 'friends', kind: 'room', uses: 3, minutes: 15 } })).json();
  assert.equal(room.invite.max, 3);
  const list = async team => (await (await call('/api/invites?team=' + team, { cookie: owner.cookie })).json()).invites;
  assert.ok((await list('friends')).some(i => i.iid === room.invite.iid));
  assert.ok(!(await list('alpha')).some(i => i.iid === room.invite.iid));
  assert.equal((await call('/api/invites/revoke', { cookie: owner.cookie, body: { team: 'alpha', iid: room.invite.iid } })).status, 404);
  assert.equal((await call('/api/invites/revoke', { cookie: owner.cookie, body: { team: 'friends', iid: room.invite.iid } })).status, 200);
  assert.equal((await call('/api/auth/join', { body: { name: 'Cancelled', invite: room.code } })).status, 403);
  assert.equal((await call(admin, { body: { id, action: 'revoke' }, headers })).status, 200);
  assert.equal((await call('/api/invites/teams', { cookie: owner.cookie })).status, 403);
  assert.equal((await call('/api/invites', { cookie: owner.cookie, body: { team: 'friends' } })).status, 403);
  assert.equal((await call('/api/invites', { cookie: owner.cookie, body: {} })).status, 403, 'no organizer fallback after revocation');
});

test('Developer grant is account-specific, survives device linking and is removed on deletion', async () => {
  const { call, join, cookieOf, hubs } = setup();
  const organizer = await join('Organizer');
  const player = await join('Same name');
  const headers = { Authorization: 'Bearer ' + ADMIN };
  const list = await (await call('/api/admin/members?team=alpha', { headers })).json();
  const id = list.members.find(m => m.name === 'Same name').id;
  const admin = '/api/admin/developer?team=alpha';
  assert.equal((await call(admin, { body: { id, action: 'grant' }, headers })).status, 200);
  const role = async cookie => (await (await call('/api/auth/me', { cookie })).json()).developer;
  assert.equal(await role(player.cookie), true);
  assert.equal(await role(organizer.cookie), undefined);
  const link = await (await call('/api/auth/link', { cookie: player.cookie, body: {} })).json();
  const second = await call('/api/auth/link/claim', { body: { link: link.code } });
  assert.equal(await role(cookieOf(second)), true);
  assert.equal((await call('/api/auth/delete', { cookie: player.cookie, body: { confirm: 'Same name' } })).status, 200);
  assert.equal((await call('/api/invites/teams', { cookie: cookieOf(second) })).status, 401);
  assert.equal(await hubs.get('accounts:v1').accounts.storage.get('developer:invites'), undefined);
  const replacement = await join('Same name');
  assert.equal(await role(replacement.cookie), undefined);
});


test('single existing developer grant exclusively controls all administration; legacy owner records and browser activation cannot elevate', async () => {
  const { call, join, hubs, cookieOf } = setup();
  const dev = await join('BCassidy', 'alpha'), old = await join('BCassidy', 'beta'), ordinary = await join('Player', 'alpha');
  const who = async cookie => (await (await call('/api/auth/me', { cookie })).json());
  const developer = await who(dev.cookie), legacy = await who(old.cookie);
  const store = hubs.get('accounts:v1').accounts.storage;
  await store.put('owner:beta', legacy.id);
  const stale = await store.get('acct:' + legacy.id);
  await store.put('acct:' + legacy.id, { ...stale, owner: true, developer: true });
  // Simulate the deployed grant without changing its persisted key or user ID.
  await store.put('developer:invites', developer.id);
  const headers = { Authorization: 'Bearer ' + ADMIN };
  for (const player of [old, ordinary]) {
    const me = await who(player.cookie);
    assert.equal(me.owner, undefined);
    assert.equal(me.developer, undefined);
    for (const [path, body] of [
      ['/api/invites', undefined], ['/api/invites', { team: me.team, developer: true, owner: true }],
      ['/api/invites/revoke', { iid: 'fake' }], ['/api/invites/teams', undefined],
      ['/api/teams', undefined], ['/api/teams/members?team=beta', undefined],
      ['/api/teams/create', { name: 'Fake' }], ['/api/teams/update', { team: 'beta', name: 'Fake' }],
      ['/api/teams/features', { team: 'beta', enabled: [] }],
      ['/api/auth/developer/activate', { key: ADMIN }],
      ['/api/admin/developer?team=beta', { id: legacy.id, action: 'grant' }]
    ]) assert.equal((await call(path, { cookie: player.cookie, body })).status, 403, path);
  }
  assert.equal((await who(dev.cookie)).owner, true);
  assert.equal((await who(dev.cookie)).developer, true);
  assert.equal((await call('/api/admin/owner?team=beta', { body: { id: legacy.id }, headers })).status, 410);
  const inv = await (await call('/api/invites', { cookie: dev.cookie, body: { team: 'beta' } })).json();
  const joined = await call('/api/auth/join', { body: { name: 'Guest', invite: inv.code, owner: true, developer: true } });
  assert.equal(joined.status, 201);
  assert.equal((await who(cookieOf(joined))).owner, undefined);
  assert.equal((await call('/api/admin/developer?team=beta', { headers, body: { id: legacy.id, action: 'grant' } })).status, 200);
  assert.equal((await who(dev.cookie)).developer, undefined, 'explicit private transfer removes previous grant');
  assert.equal((await who(old.cookie)).developer, true);
  assert.equal((await call('/api/invites', { cookie: dev.cookie, body: {} })).status, 403);
  assert.equal((await call('/api/admin/developer?team=beta', { headers, body: { id: legacy.id, action: 'revoke' } })).status, 200);
  for (const player of [dev, old, ordinary]) {
    assert.equal((await who(player.cookie)).owner, undefined);
    assert.equal((await call('/api/auth/developer/activate', { cookie: player.cookie, body: { key: ADMIN } })).status, 403);
  }
});


test('Managed teams: developer creates, invites, renames and disables without touching existing teams', async () => {
  const { call, join, cookieOf, env, playRound } = setup();
  const developer = await join('Developer', 'alpha'), other = await join('Coworker', 'beta');
  const req = async (path, cookie, body) => call(path, { cookie, body });
  const data = async (path, cookie, body) => (await req(path, cookie, body)).json();
  const me = cookie => data('/api/auth/me', cookie);
  assert.equal((await req('/api/teams', developer.cookie)).status, 403);
  assert.equal((await call('/api/admin/developer?team=alpha', { headers: { Authorization: 'Bearer ' + ADMIN }, body: { id: (await me(developer.cookie)).id, action: 'grant' } })).status, 200);
  for (const path of ['/api/teams', '/api/teams/members?team=alpha']) {
    assert.equal((await req(path, '')).status, 401);
    assert.equal((await req(path, other.cookie)).status, 403);
  }
  for (const path of ['/api/teams/create', '/api/teams/update']) {
    assert.equal((await req(path, other.cookie, { name: 'Fake', developer: true })).status, 403);
    assert.equal((await call(path, { cookie: developer.cookie, body: { name: 'Fake' }, origin: 'https://evil.example' })).status, 403);
  }
  for (const name of ['', 'x'.repeat(41), null, 'a\u202eb']) {
    assert.equal((await req('/api/teams/create', developer.cookie, { name })).status, 400);
  }
  assert.equal((await req('/api/teams/create', developer.cookie, { name: 'Alpha' })).status, 409);
  const created = await data('/api/teams/create', developer.cookie, { name: 'Friends', id: 'beta', active: false });
  const team = created.team.id;
  assert.match(team, /^rt-[a-f0-9]{24}$/);
  assert.equal(created.team.active, true);
  assert.equal((await req('/api/teams/create', developer.cookie, { name: 'friends' })).status, 409);
  const destinations = await data('/api/invites/teams', developer.cookie);
  assert.deepEqual(destinations.teams, ['alpha', 'beta', team].sort());
  assert.equal(destinations.labels[team], 'Friends');
  assert.equal((await req('/api/invites', other.cookie, { team })).status, 403);
  assert.equal((await call('/api/auth/join', { body: { name: 'Guess', invite: team } })).status, 403);
  const invitation = await data('/api/invites', developer.cookie, { team });
  const joined = await call('/api/auth/join', { body: { name: 'Friend', invite: invitation.code } });
  assert.equal(joined.status, 201);
  const friendCookie = cookieOf(joined), recovery = (await joined.json()).recovery;
  const friend = await me(friendCookie);
  assert.equal(friend.team, team);
  assert.equal(friend.teamName, 'Friends');
  assert.equal(friend.owner, undefined);
  assert.equal(friend.developer, undefined);
  assert.equal((await req('/api/teams', friendCookie)).status, 403);
  assert.equal((await req('/api/invites/teams', friendCookie)).status, 403);
  const members = await data('/api/teams/members?team=' + team, developer.cookie);
  assert.deepEqual(members.members, [{ id: friend.id, name: 'Friend' }]);
  await playRound(developer.cookie); await playRound(friendCookie);
  assert.equal(friend.competitionMode,'collaborative');
  assert.equal((await req('/api/teams/competition',developer.cookie,{team,mode:'competitive'})).status,200);
  const boards = JSON.stringify(await data('/api/boards', friendCookie));
  assert.ok(boards.includes('Friend') && !boards.includes('Developer'));
  const changed = await data('/api/teams/update', developer.cookie, { team, name: 'Weekend friends' });
  assert.equal(changed.team.id, team);
  assert.equal((await me(friendCookie)).teamName, 'Weekend friends');
  assert.equal(JSON.stringify(await data('/api/boards', friendCookie)), boards, 'rename retains gameplay');
  const pending = await data('/api/invites', developer.cookie, { team });
  const link = await data('/api/auth/link', friendCookie, {});
  assert.equal((await req('/api/teams/update', developer.cookie, { team, active: false })).status, 200);
  assert.equal((await req('/api/auth/me', friendCookie)).status, 401);
  assert.equal((await req('/api/boards', friendCookie)).status, 401);
  assert.equal((await req('/api/invites', developer.cookie, { team })).status, 404);
  assert.equal((await call('/api/auth/join', { body: { name: 'Late', invite: pending.code } })).status, 403);
  assert.equal((await call('/api/auth/recover', { body: { recovery } })).status, 403);
  assert.equal((await call('/api/auth/link/claim', { body: { link: link.code } })).status, 403);
  assert.ok(!(await data('/api/invites/teams', developer.cookie)).teams.includes(team));
  assert.equal((await me(other.cookie)).team, 'beta');
  assert.equal((await req('/api/teams/update', developer.cookie, { team, active: true })).status, 200);
  assert.equal((await me(friendCookie)).team, team);
  assert.equal(JSON.stringify(await data('/api/boards', friendCookie)), boards, 'reactivation retains gameplay');
  assert.equal((await req('/api/teams/update', developer.cookie, { team: 'alpha', active: false })).status, 400);
  const saved = env.ROOTTRAINER_INVITES;
  env.ROOTTRAINER_INVITES = '{}';
  assert.equal((await req('/api/auth/me', friendCookie)).status, 401);
  env.ROOTTRAINER_INVITES = saved;
  assert.equal((await me(friendCookie)).team, team);
  env.ROOTTRAINER_INVITES = JSON.stringify({ ...INVITES, [team]: 'collision-secret-12345678' });
  assert.equal((await req('/api/auth/me', friendCookie)).status, 401);
  assert.equal((await call('/api/auth/join', { body: { name: 'Collision', invite: 'collision-secret-12345678' } })).status, 403);
  env.ROOTTRAINER_INVITES = saved;
  assert.equal((await me(friendCookie)).team, team);
  const headers = { Authorization: 'Bearer ' + ADMIN };
  const dev = await me(developer.cookie);
  assert.equal((await call('/api/admin/developer?team=alpha', { headers, body: { id: dev.id, action: 'revoke' } })).status, 200);
  assert.equal((await req('/api/teams/create', developer.cookie, { name: 'No' })).status, 403);
});


test('Learning access is team-scoped, developer-only, validated and applied to new activity', async () => {
  const { call, join, cookieOf, env } = setup();
  env.ASSETS = { fetch: async () => new Response('public teaching fixture', { headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'public, max-age=1000' } }) };
  const dev = await join('Developer', 'alpha'), coworker = await join('Coworker', 'beta');
  const req = (path, cookie, body) => call(path, { cookie, body });
  const data = async (path, cookie, body) => (await req(path, cookie, body)).json();
  const endpoint = '/api/teams/features';
  const access = cookie => data('/api/auth/me', cookie);
  assert.equal((await access(dev.cookie)).features.lessons, true);
  assert.equal((await req(endpoint, '', { team: 'beta', enabled: [] })).status, 401);
  assert.equal((await req(endpoint, coworker.cookie, { team: 'beta', enabled: [], developer: true })).status, 403);
  assert.equal((await call('/api/admin/developer?team=alpha', { headers: { Authorization: 'Bearer ' + ADMIN }, body: { id: (await access(dev.cookie)).id, action: 'grant' } })).status, 200);
  for (const enabled of [null, {}, ['unknown'], ['quiz','quiz'], [true]]) {
    assert.equal((await req(endpoint, dev.cookie, { team: 'beta', enabled })).status, 400);
  }
  assert.equal((await req(endpoint, dev.cookie, { team: 'unknown', enabled: [] })).status, 404);
  assert.equal((await call(endpoint, { cookie: dev.cookie, body: { team: 'beta', enabled: [] }, origin: 'https://evil.example' })).status, 403);
  const start = await data('/api/rounds', coworker.cookie, { category: 'linux-cli' });
  assert.ok(start.round);
  assert.equal((await req(endpoint, dev.cookie, { team: 'beta', enabled: ['practice'] })).status, 200);
  const coworkerFeatures = (await access(coworker.cookie)).features;
  assert.deepEqual(coworkerFeatures, { quiz: false, practice: true, lessons: false, reference: false, daily: false, duels: false });
  assert.ok(Object.values((await access(dev.cookie)).features).every(Boolean));
  assert.equal((await req('/api/teams', coworker.cookie)).status, 403);
  assert.equal((await data('/api/categories', coworker.cookie)).features.quiz, false);
  for (const category of ['linux-cli', 'mixed', 'daily', 'duel']) {
    assert.equal((await req('/api/rounds', coworker.cookie, { category })).status, 403);
  }
  assert.equal((await req('/api/duels', coworker.cookie, { to: 'fake', category: 'mixed' })).status, 403);
  assert.equal((await req('/api/rounds/' + start.round + '/answer', coworker.cookie, { n: 0, choice: 0 })).status, 200, 'existing round can finish');
  for (const path of ['/lessons.mjs', '/reference.mjs']) {
    assert.equal((await req(path, '')).status, 401);
    assert.equal((await req(path, coworker.cookie)).status, 403);
    const allowed = await req(path, dev.cookie);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('Cache-Control'), 'private, no-store');
  }
  const managed = (await data('/api/teams/create', dev.cookie, { name: 'Practice group' })).team.id;
  assert.equal((await req(endpoint, dev.cookie, { team: managed, enabled: ['practice','lessons'] })).status, 200);
  const invitation = await data('/api/invites', dev.cookie, { team: managed });
  const joined = await call('/api/auth/join', { body: { name: 'Friend', invite: invitation.code } });
  assert.equal(joined.status, 201);
  const friend = cookieOf(joined);
  assert.equal((await req('/api/rounds', friend, { category: 'practice', from: 'linux-cli' })).status, 201);
  assert.equal((await req('/api/rounds', friend, { category: 'linux-cli' })).status, 403);
  assert.equal((await req('/api/rounds', dev.cookie, { category: ['practice'], from: 'linux-cli' })).status, 400, 'reject mode coercion');
  assert.equal((await req('/lessons.mjs', friend)).status, 200);
  assert.equal((await req('/reference.mjs', friend)).status, 403);
  await req('/api/teams/update', dev.cookie, { team: managed, name: 'Study group' });
  assert.equal((await access(friend)).features.practice, true);
  assert.equal((await access(friend)).features.quiz, false);
  assert.equal((await req(endpoint, dev.cookie, { team: 'beta', enabled: [] })).status, 200);
  assert.ok(Object.values((await access(coworker.cookie)).features).every(v => !v));
  assert.equal((await req(endpoint, dev.cookie, { team: 'beta', enabled: ['quiz','practice','lessons','reference','daily','duels'] })).status, 200);
  assert.equal((await req('/lessons.mjs', coworker.cookie)).status, 200);
  assert.ok(Object.values((await access(coworker.cookie)).features).every(Boolean));
});


test('public setup stays closed even with a valid legacy code; private bootstrap requires admin bearer and matching team code', async () => {
  const { call, cookieOf } = setup();
  const path = '/api/admin/bootstrap?team=alpha';
  const body = { name: 'Owner', invite: INVITES.alpha };
  const headers = { Authorization: 'Bearer ' + ADMIN };
  for (const attempt of [
    { body }, { body: { ...body, team: 'alpha', bootstrap: true, bootstrapTeam: 'alpha' } }, { body, headers }
  ]) {
    const rejected = await call('/api/auth/join', attempt);
    assert.equal(rejected.status, 403);
    assert.equal(cookieOf(rejected), '');
  }
  assert.equal((await call(path, { body })).status, 403);
  assert.equal((await call(path, { body, headers: { Authorization: 'Bearer ' + 'x'.repeat(40) } })).status, 403);
  assert.equal((await call('/api/admin/bootstrap?team=beta', { body, headers })).status, 403);
  const owner = await call(path, { body, headers });
  assert.equal(owner.status, 201);
  const ownerData = await owner.json();
  assert.equal(ownerData.owner, undefined);
  assert.ok(!('token' in ownerData));
  const ownerCookie = cookieOf(owner);
  const me = (await (await call('/api/auth/me', { cookie: ownerCookie })).json());
  assert.equal(me.owner, undefined);
  assert.equal((await call('/api/invites', { body: {}, cookie: ownerCookie })).status, 403);
  assert.equal((await call('/api/admin/developer?team=alpha', { body: { id: me.id, action: 'grant' }, headers })).status, 200);
  assert.equal((await call(path, { body, headers })).status, 403);
  const invitation = await (await call('/api/invites', { body: { kind: 'personal' }, cookie: ownerCookie })).json();
  const guest = await call('/api/auth/join', { body: { name: 'Guest', invite: invitation.code, bootstrapTeam: 'alpha' } });
  assert.equal(guest.status, 201);
  assert.equal((await guest.json()).owner, undefined);
  assert.equal((await call('/api/auth/join', { body })).status, 403);
});
