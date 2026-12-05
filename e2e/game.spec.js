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
  // Check the entire screen, not just dimensions within individual rows.
  const originalViewport = page.viewportSize();
  async function assertTopicLayout(label) {
    for (const width of [320, 360, 390, 412, 768]) {
      await page.setViewportSize({width,height:844});
      const layout = await page.locator('.topics').evaluateAll(groups => {
        const rect = el => el.getBoundingClientRect();
        const offset = (el, parent) => { const r=rect(el); return {x:r.x-parent.x,y:r.y-parent.y,h:r.height}; };
        return {
          groups: groups.map(g => [...g.querySelectorAll('li > .topic')].map(b => {
            const r=rect(b);
            return {x:r.x,y:r.y,h:r.height,w:r.width,
              icon:offset(b.querySelector('.topic-icon'),r),
              title:offset(b.querySelector('.topic-title'),r),
              status:offset(b.querySelector('.topic-status'),r),
              seen:offset(b.querySelector('.seen'),r),
              overflow:b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1};
          })),
          documentOverflow:document.documentElement.scrollWidth>window.innerWidth+1,
          nav:[...document.querySelectorAll('.bottomnav a')].map(a=>({left:rect(a).left,right:rect(a).right,w:rect(a).width}))
        };
      });
      expect(layout.groups.map(g=>g.length)).toEqual([6,4,2]);
      const tiles=layout.groups.flat();
      const near = (values) => expect(Math.max(...values)-Math.min(...values)).toBeLessThanOrEqual(1);
      near(tiles.map(t=>t.w));
      near(tiles.map(t=>t.h));
      for (const slot of ['icon','title','status','seen']) near(tiles.map(t=>t[slot].y));
      for (const group of layout.groups) for (let i=0;i<group.length;i+=2) {
        expect(Math.abs(group[i].y-group[i+1].y)).toBeLessThanOrEqual(1);
        expect(group[i+1].x).toBeGreaterThan(group[i].x);
      }
      expect(tiles.some(t=>t.overflow)).toBe(false);
      expect(layout.documentOverflow).toBe(false);
      expect(layout.nav.every(a=>a.left>=0&&a.right<=width+1&&a.w>=44)).toBe(true);
      if (width===390) await info.attach('topic-grid-'+label+'-390', {body:await page.screenshot({fullPage:true}),contentType:'image/png'});
    }
  }
  await assertTopicLayout('fresh');
  await expect(page.locator('[data-topic=boot-recovery] .face svg')).toBeVisible();
  await expect(page.locator('[data-topic=ssh-troubleshooting] .seen')).toContainText(/^0\/\d+ seen$/);
  // Exercise a long prestige label and a crest next to ordinary/unplayed tiles.
  // The response override is test-only; no player progression is written.
  const mockMe = async route => {
    const response=await route.fetch();
    const me=await response.json();
    const cycle=me.prestige.categories['linux-cli'];
    Object.assign(cycle,{rank:11,seen:cycle.of,right:cycle.of,ready:true});
    me.prestige.total=11;
    me.best['linux-cli']={score:1500,right:10};
    await route.fulfill({response,json:me});
  };
  await page.route('**/api/me',mockMe);
  await page.reload();
  await expect(page.locator('[data-topic=linux-cli] .prestige-medal')).toBeVisible();
  await expect(page.locator('[data-topic=linux-cli] .seen')).toContainText('P11');
  await assertTopicLayout('prestige');
  await page.unroute('**/api/me',mockMe);
  if (originalViewport) await page.setViewportSize(originalViewport);
  await page.reload();
  await expect(page.locator('[data-topic=linux-cli] .ring')).toBeVisible();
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
  await expect(page.locator('.lesson-entry')).toContainText('4 short lessons');
  await page.getByRole('link',{name:/Lessons.*Learn the skill/}).click();
  await expect(page.getByRole('heading',{name:'Linux Command Line',exact:true})).toBeVisible();
  await expect(page.locator('.lesson-list li')).toHaveCount(4);
  await expect(page.locator('.lesson-count')).toContainText('0 of 4');
  await page.getByRole('link',{name:/Understand the terminal and shell/}).click();
  await expect(page.getByRole('heading',{name:'Understand the terminal and shell'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Practice Foundations',exact:true})).toBeVisible();
  await page.locator('[data-lesson-option="0"]').click();
  await expect(page.locator('#lesson-feedback')).toContainText('Try again');
  await page.locator('[data-lesson-option="1"]').click();
  await expect(page.locator('#lesson-feedback')).toContainText('Correct.');
  await page.getByRole('link',{name:'Next lesson',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Paths and directory navigation'})).toBeVisible();
  await page.getByRole('link',{name:'‹ Linux Command Line'}).click();
  await expect(page.locator('.lesson-count')).toContainText('1 of 4');
  await expect(page.locator('.lesson-done')).toHaveCount(1);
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
  // An explicit lesson practice action uses the existing practice round flow.
  await page.goto('/#/lesson/cli-streams');
  await expect(page.getByRole('heading',{name:'Pipes, streams and redirection'})).toBeVisible();
  const lessonViewport = page.viewportSize();
  for (const width of [320,390]) {
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  }
  if (lessonViewport) await page.setViewportSize(lessonViewport);
  const lessonStart = page.waitForResponse(r => r.url().endsWith('/api/rounds') && r.request().method() === 'POST');
  await page.getByRole('button',{name:'Practice Foundations',exact:true}).click();
  const lessonResponse = await lessonStart;
  expect(lessonResponse.request().postDataJSON()).toMatchObject({category:'practice',from:'linux-cli',tier:'foundation'});
  if (lessonResponse.status() === 409) await page.getByRole('button',{name:'Start new',exact:true}).click();
  await expect(page.locator('.qmeta')).toContainText('Foundations');
  await expect(page.locator('.qmeta')).toContainText('Linux Command Line');
  await expect(page.locator('.timer.off')).toBeVisible();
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

// Separate from the home-grid assertions so curriculum behavior is checked even
// if an unrelated layout assertion fails. Uses its own disposable local team.
test('Foundations lesson catalogs, checkpoints and category practice', async ({page},info)=>{
  await organizer(page,'e',info);
  let starts=0;
  page.on('request',r=>{if(r.url().endsWith('/api/rounds')&&r.method()==='POST')starts++;});
  for(const [category,heading,first,next,wrong,correct] of [
    ['linux-cli','Linux Command Line','Understand the terminal and shell','Paths and directory navigation',0,1],
    ['linux-admin','Linux Administration','Users, groups and permissions','Processes and service states',0,1],
    ['ansible-core','Ansible Fundamentals','Controller, managed hosts and inventory','Host selection and connection identity',1,0]
  ]){
    await page.locator('[data-topic='+category+']').click();
    await expect(page.locator('.lesson-entry')).toContainText('4 short lessons');
    await page.getByRole('link',{name:/Lessons.*Learn the skill/}).click();
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
    await expect(page.locator('.lesson-list li')).toHaveCount(4);
    await expect(page.locator('.lesson-count')).toContainText('0 of 4');
    await page.getByRole('link',{name:new RegExp(first)}).click();
    await expect(page.getByRole('heading',{name:first,exact:true})).toBeVisible();
    await page.locator('[data-lesson-option="'+wrong+'"]').click();
    await expect(page.locator('#lesson-feedback')).toContainText('Try again');
    await page.locator('[data-lesson-option="'+correct+'"]').click();
    await expect(page.locator('#lesson-feedback')).toContainText('Correct.');
    await page.getByRole('link',{name:'Next lesson',exact:true}).click();
    await expect(page.getByRole('heading',{name:next,exact:true})).toBeVisible();
    await page.getByRole('link',{name:'‹ '+heading,exact:true}).click();
    await expect(page.locator('.lesson-count')).toContainText('1 of 4');
    await page.getByRole('link',{name:'‹ All topics'}).click();
  }
  await page.goto('/#/lesson/admin-storage');
  await expect(page.getByRole('heading',{name:'Filesystems, mounts and storage'})).toBeVisible();
  const viewport=page.viewportSize();
  for(const width of [320,360,390,412,768]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
    await expect(page.getByRole('button',{name:'Practice Foundations',exact:true})).toBeVisible();
  }
  if(viewport) await page.setViewportSize(viewport);
  expect(starts).toBe(0);
  const started=page.waitForResponse(r=>r.url().endsWith('/api/rounds')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Practice Foundations',exact:true}).click();
  const response=await started;
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON()).toMatchObject({category:'practice',from:'linux-admin',tier:'foundation'});
  await expect(page.locator('.qmeta')).toContainText('Foundations');
  await expect(page.locator('.qmeta')).toContainText('Linux Administration');
  await expect(page.locator('.timer.off')).toBeVisible();
  expect(starts).toBe(1);
  await page.goto('/#/lesson/ansible-safe-run');
  await expect(page.getByRole('heading',{name:'Preview, scope and verify automation',exact:true})).toBeVisible();
  for(const width of [320,360,390,412,768]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
  }
  if(viewport) await page.setViewportSize(viewport);
  const nextPractice=page.waitForResponse(r=>r.url().endsWith('/api/rounds')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Practice Foundations',exact:true}).click();
  const nextResponse=await nextPractice;
  expect(nextResponse.request().postDataJSON()).toMatchObject({category:'practice',from:'ansible-core',tier:'foundation'});
  if(nextResponse.status()===409){
    await page.getByRole('button',{name:'Start new',exact:true}).click();
  }else{
    expect(nextResponse.ok()).toBe(true);
  }
  await expect(page.locator('.qmeta')).toContainText('Foundations');
  await expect(page.locator('.qmeta')).toContainText('Ansible Fundamentals');
  await expect(page.locator('.timer.off')).toBeVisible();
});
