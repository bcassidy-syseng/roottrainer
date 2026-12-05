import { test, expect } from '@playwright/test';

// Each test gets its own team (a team code makes one organizer, then only invites work). See .dev.vars in CI.
const code = (slot, info) => 'test-invite-' + slot + '-' + info.project.name.split('-')[0];
async function organizer(page, slot, info, name = 'Organizer ' + slot) {
  await page.goto('/');
  await page.getByText('Setting up a new team?').click();
  await page.locator('#join [name=name]').fill(name);
  await page.locator('#join [name=invite]').fill(code(slot, info));
  await page.locator('#join').getByRole('button', { name: 'Join & play' }).click();
  await page.getByRole('button', { name: 'Use a recovery code instead' }).click();
  await expect(page.getByRole('heading', { name: 'Save your recovery code' })).toBeVisible();
  const recovery = (await page.locator('#recovery-code').textContent()).trim();
  await page.locator('#continue').click();
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  return recovery;
}

test('join, quiz, resume and rankings', async ({ page }, info) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await organizer(page, 'a', info);
  // Check real authenticated topic grids without creating another team fixture.
  const originalViewport = page.viewportSize();
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({width,height:844});
    const grids = await page.locator('.topics').evaluateAll(groups => groups.map(g => [...g.querySelectorAll('li:not(.wide) > .topic')].map(b => ({h:b.getBoundingClientRect().height,w:b.getBoundingClientRect().width, overflow:b.scrollWidth>b.clientWidth+1}))));
    for (const group of grids) {
      if (!group.length) continue;
      expect(Math.max(...group.map(x=>x.h))-Math.min(...group.map(x=>x.h))).toBeLessThanOrEqual(1);
      expect(Math.max(...group.map(x=>x.w))-Math.min(...group.map(x=>x.w))).toBeLessThanOrEqual(1);
      expect(group.some(x=>x.overflow)).toBe(false);
    }
    await expect(page.locator('[data-topic=boot-recovery] .face svg')).toBeVisible();
    await expect(page.locator('[data-topic=ssh-troubleshooting] .seen')).toContainText(/^0\/\d+ seen$/);
  }
  if (originalViewport) await page.setViewportSize(originalViewport);
  // The reference is usable without starting rounds and has copyable commands.
  let referenceStarts = 0;
  page.on('request', r => { if (r.url().endsWith('/api/rounds') && r.method() === 'POST') referenceStarts++; });
  await page.getByRole('link',{name:/Quick Reference/}).click();
  await expect(page.getByRole('heading',{name:'Quick Reference'})).toBeVisible();
  await expect(page.locator('#ref-count')).toHaveText('51 of 51 commands');
  await page.getByLabel('Category',{exact:true}).selectOption('logs');
  await page.getByRole('searchbox').fill('journalctl');
  await expect(page.locator('[data-ref-id=unit-journal]')).toBeVisible();
  await expect(page.locator('[data-ref-id=syntax-check]')).toHaveCount(0);
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__referenceCopied=value;}}});});
  await page.locator('[data-ref-id=unit-journal] .ref-copy').click();
  await expect.poll(()=>page.evaluate(()=>window.__referenceCopied)).toBe('journalctl -b -u demo.service -n 100 --no-pager');
  await page.getByRole('searchbox').fill('nothing-matches-this');
  await expect(page.locator('#ref-count')).toHaveText('0 of 51 commands');
  expect(referenceStarts).toBe(0);
  await page.getByRole('link',{name:'‹ All topics'}).click();
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  // Lessons are optional and never start a scored or practice round by themselves.
  let starts = 0;
  page.on('request', r => { if (r.url().endsWith('/api/rounds') && r.method() === 'POST') starts++; });
  await page.locator('[data-topic=ssh-troubleshooting]').click();
  await page.getByRole('link', { name: /Lessons.*Learn the skill/ }).click();
  await expect(page.getByRole('heading', {name:'SSH Troubleshooting',exact:true})).toBeVisible();
  await page.getByRole('link', {name:/Locate the SSH failure/}).click();
  await expect(page.getByRole('heading',{name:'Locate the SSH failure'})).toBeVisible();
  await expect(page.locator('.lesson-check')).toBeVisible();
  await page.locator('[data-lesson-option="0"]').click();
  await expect(page.locator('#lesson-feedback')).toContainText('Try again');
  await page.locator('[data-lesson-option="1"]').click();
  await expect(page.locator('#lesson-feedback')).toContainText('Correct.');
  await page.getByRole('link',{name:'‹ SSH Troubleshooting'}).click();
  await expect(page.locator('.lesson-count')).toContainText('1 of 6');
  expect(starts).toBe(0);
  await page.getByRole('link',{name:'‹ All topics'}).click();
  await page.locator('[data-topic=linux-cli]').click();
  await page.locator('[data-m=play]').click();
  await expect(page.locator('#qtext')).toBeVisible();
  const q = await page.locator('#qtext').textContent();
  await page.reload();
  await expect(page.locator('#qtext')).toHaveText(q);
  await page.locator('.ans').first().click();
  await page.locator('#check').click();
  await expect(page.locator('#next')).toBeVisible();
  await page.goto('/#/leaderboard');
  await page.locator('[data-tab=week]').click();
  await expect(page.getByText(/Only completed daily challenges count/)).toBeVisible();
  // The same authenticated player can change practice difficulty without changing ranked Play.
  await page.goto('/#/');
  await page.locator('[data-topic=networking-dns]').click();
  await page.getByLabel('Practice difficulty').selectOption('advanced');
  await expect(page.locator('#practice-tier-hint')).toContainText('No clock or ranking');
  const started = page.waitForResponse(r => r.url().endsWith('/api/rounds') && r.request().method() === 'POST');
  await page.locator('[data-m=practice]').click();
  const first = await started;
  if (first.status() === 409) {
    await page.getByRole('button', {name:'Start new',exact:true}).click();
  }
  await expect(page.locator('.qmeta')).toContainText('Advanced');
  await expect(page.locator('.timer.off')).toBeVisible();
  const focused = await page.locator('#qtext').textContent();
  await page.reload();
  await expect(page.locator('#qtext')).toHaveText(focused);
  await expect(page.locator('.qmeta')).toContainText('Advanced');
  expect(errors).toEqual([]);
});

test('wrong team code, dead invite link and unauthenticated requests grant nothing', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByText(/invite-only/)).toBeVisible();
  await page.getByText('Setting up a new team?').click();
  await page.locator('#join [name=name]').fill('Unknown');
  await page.locator('#join [name=invite]').fill('invalid');
  await page.locator('#join').getByRole('button', { name: 'Join & play' }).click();
  await expect(page.locator('#login-error')).toHaveText('Invalid invite.');
  await page.goto('/#join=' + 'A'.repeat(22));
  await page.locator('[name=name]').fill('Nobody');
  await page.getByRole('button', { name: 'Join & play' }).click();
  await expect(page.locator('#login-error')).toContainText('expired or been used');
  expect((await request.get('/api/me')).status()).toBe(401);
});

test('organizer invite: QR link joins with only a nickname, once; the team code then closes', async ({ page, browser }, info) => {
  await organizer(page, 'b', info);
  await page.goto('/#/account');
  const made = page.waitForResponse(r => r.url().endsWith('/api/invites') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Invite one person' }).click();
  const { code: inviteCode } = await (await made).json();
  await expect(page.locator('.sheet svg.qr')).toBeVisible();
  const link = new URL('/#join=' + inviteCode, page.url()).toString();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(link);
  await expect(guest.getByRole('heading', { name: 'You’re invited' })).toBeVisible();
  await expect(guest).toHaveURL(/#\/$/);   // the code left the address bar
  await guest.locator('[name=name]').fill('Guest ' + info.project.name);
  await guest.getByRole('button', { name: 'Join & play' }).click();
  await guest.getByRole('button', { name: 'Use a recovery code instead' }).click();
  await guest.locator('#continue').click();
  await expect(guest.locator('[data-topic=linux-cli]')).toBeVisible();
  await guest.goto('/#/account');
  await expect(guest.getByRole('button', { name: 'Invite one person' })).toHaveCount(0);   // players can't invite

  const late = await (await browser.newContext()).newPage();
  await late.goto(link);
  await late.locator('[name=name]').fill('Too late');
  await late.getByRole('button', { name: 'Join & play' }).click();
  await expect(late.locator('#login-error')).toContainText('expired or been used');
  await late.goto('/');
  await late.getByText('Setting up a new team?').click();
  await late.locator('#join [name=name]').fill('Code reuse');
  await late.locator('#join [name=invite]').fill(code('b', info));
  await late.locator('#join').getByRole('button', { name: 'Join & play' }).click();
  await expect(late.locator('#login-error')).toContainText('joins by invitation');
});

test('link a device, recovery code, rotation and account deletion', async ({ page, browser }, info) => {
  page.on('dialog', d => d.accept());
  const name = 'Organizer c';
  const recovery = await organizer(page, 'c', info, name);
  expect(recovery).toMatch(/^[a-f0-9]{8}(-[a-f0-9]{8}){7}$/);

  await page.goto('/#/account');
  const made = page.waitForResponse(r => r.url().endsWith('/api/auth/link'));
  await page.getByRole('button', { name: 'Show sign-in code' }).click();
  const { code: linkCode } = await (await made).json();
  await page.locator('#qr-done').click();
  const tablet = await (await browser.newContext()).newPage();
  await tablet.goto('/#link=' + linkCode);
  await tablet.getByRole('button', { name: 'Sign in here' }).click();
  await expect(tablet.locator('[data-topic=linux-cli]')).toBeVisible();

  const other = await browser.newContext();
  const phone = await other.newPage();
  await phone.goto('/');
  await phone.getByText('Other ways to sign in').click();
  await phone.locator('[name=recovery]').fill(recovery);
  await phone.getByRole('button', { name: 'Recover account' }).click();
  await expect(phone.locator('[data-topic=linux-cli]')).toBeVisible();

  await page.goto('/#/account');
  await page.getByRole('button', { name: 'New recovery code' }).click();
  await expect(page.getByRole('heading', { name: 'Your new recovery code' })).toBeVisible();
  await page.locator('#continue').click();
  await phone.reload();
  await expect(phone.getByText(/invite-only/)).toBeVisible();   // signed out
  await other.close();

  await page.locator('#confirm-name').fill(name);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByText(/invite-only/)).toBeVisible();
  expect((await page.request.get('/api/me')).status()).toBe(401);
});

test('passkey: saved right after joining, then signs back in; Account lists and removes it', async ({ page }, info) => {
  page.on('dialog', d => d.accept());
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto('/');
  await page.getByText('Setting up a new team?').click();
  await page.locator('#join [name=name]').fill('Passkey ' + info.project.name.split('-')[0]);
  await page.locator('#join [name=invite]').fill(code('d', info));
  await page.locator('#join').getByRole('button', { name: 'Join & play' }).click();
  await page.getByRole('button', { name: 'Save a passkey' }).click();
  await expect(page.locator('[data-topic=linux-cli], #login-error:not([hidden])').first()).toBeVisible();
  expect(await page.locator('#login-error:not([hidden])').count() ? await page.locator('#login-error').textContent() : 'saved').toBe('saved');
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  await page.goto('/#/account');
  await expect(page.locator('#passkeys li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  await page.goto('/#/account');
  await expect(page.getByText('Organizer')).toBeVisible();
  await page.locator('#passkeys [data-rm]').click();
  await expect(page.locator('#passkeys')).toContainText('No passkeys yet');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expect(page.locator('#login-error')).toContainText('isn’t recognized');
});
