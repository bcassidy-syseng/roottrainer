import { test, expect } from '@playwright/test';

// Privileged fixture bootstrap uses only the local CI key, never a production secret.
const TEST_ADMIN = 'roottrainer-e2e-local-only-key-1234567890';
const code = (slot, info) => 'test-invite-' + slot + '-' + info.project.name.split('-')[0];
const team = (slot, info) => 'e2e-' + slot + '-' + info.project.name.split('-')[0];
async function organizer(page, slot, info, name = 'Organizer ' + slot) {
  const response = await page.request.post('/api/admin/bootstrap?team=' + team(slot, info), {
    headers: { Authorization: 'Bearer ' + TEST_ADMIN },
    data: { name, invite: code(slot, info) }
  });
  expect(response.status()).toBe(201);
  const data = await response.json();
  const recovery = data.recovery.match(/.{1,8}/g).join('-');
  await page.goto('/');
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  return recovery;
}

test('join, quiz, resume and rankings', async ({ page }, info) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await organizer(page, 'a', info);
  const accountShortcut = page.getByRole('banner').getByRole('link', { name: 'Account', exact: true });
  await expect(accountShortcut).toBeVisible();
  await expect(accountShortcut).toHaveAttribute('href', '#/account');
  const target = await accountShortcut.boundingBox();
  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await accountShortcut.click();
  await expect(page).toHaveURL(/#\/account$/);
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
  await expect(accountShortcut).toHaveAttribute('aria-current', 'page');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole('link', { name: 'RootTrainer home' }).click();
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  await accountShortcut.focus();
  await accountShortcut.press('Enter');
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'RootTrainer home' }).click();
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  // Check the entire screen, not just dimensions within individual rows.
  const originalViewport = page.viewportSize();
  async function assertTopicLayout(label) {
    await page.getByRole('button',{name:'Grid',exact:true}).click();
    await expect(page.locator('.topic-browser')).toHaveAttribute('data-topic-view','grid');
    for (const width of [320, 360, 390, 412, 768]) {
      await page.setViewportSize({width,height:844});
      const layout = await page.locator('.topics').evaluateAll(groups => {
        const rect = el => el.getBoundingClientRect();
        const offset = (el, parent) => { const r=rect(el); return {x:r.x-parent.x,y:r.y-parent.y,h:r.height}; };
        return {
          groups: groups.map(g => [...g.querySelectorAll('li > .topic')].map(b => {
            const r=rect(b);
            return {id:b.dataset.topic,x:r.x,y:r.y,h:r.height,w:r.width,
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
      expect(layout.groups.map(g=>g.length)).toEqual([4,2,1,4,2]);
      const tiles=layout.groups.flat();
      const near = (values) => expect(Math.max(...values)-Math.min(...values)).toBeLessThanOrEqual(1);
      near(tiles.map(t=>t.w));
      near(tiles.map(t=>t.h));
      for (const slot of ['icon','title','status','seen']) near(tiles.map(t=>t[slot].y));
      for (const group of layout.groups) for (let i=0;i+1<group.length;i+=2) {
        expect(Math.abs(group[i].y-group[i+1].y)).toBeLessThanOrEqual(1);
        expect(group[i+1].x).toBeGreaterThan(group[i].x);
      }
      expect(tiles.filter(t=>t.overflow).map(t=>t.id), 'Topics with overflowing content at '+width+'px').toEqual([]);
      expect(layout.documentOverflow).toBe(false);
      expect(layout.nav.every(a=>a.left>=0&&a.right<=width+1&&a.w>=44)).toBe(true);
      if (width===390) await info.attach('topic-grid-'+label+'-390', {body:await page.screenshot({fullPage:true}),contentType:'image/png'});
    }
  }
  await assertTopicLayout('fresh');
  const topicOrder = await page.locator('.topics').first().locator('[data-topic]').evaluateAll(els=>els.map(el=>el.dataset.topic));
  expect(topicOrder).toEqual(['mixed','linux-cli','linux-admin','networking-dns']);
  const mixedTile = await page.locator('[data-topic=mixed]').boundingBox();
  const itilTile = await page.locator('[data-topic=linux-admin]').boundingBox();
  expect(Math.abs(mixedTile.x-itilTile.x)).toBeLessThanOrEqual(1);
  expect(itilTile.y).toBeGreaterThan(mixedTile.y);
  await expect(page.locator('[data-topic=itil]')).toBeEnabled();
  await expect(page.locator('[data-topic=itil]')).not.toContainText('Coming soon');
  await expect(page.locator('[data-topic=itil] .seen')).toContainText('0/50 seen');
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
  // Duels is still accessible from the bottom navigation, but the Home card follows the topics and shortcuts.
  await expect(page.locator('.duelcard')).toBeVisible();
  expect(await page.locator('.duelcard').evaluate(el=>Boolean(Array.from(document.querySelectorAll('.topics')).at(-1)?.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await expect(page.locator('.bottomnav a[href="#/duels"]')).toBeVisible();
  // The reference is usable without starting rounds and has copyable commands.
  let referenceStarts = 0;
  page.on('request', r => { if (r.url().endsWith('/api/rounds') && r.method() === 'POST') referenceStarts++; });
  await page.getByRole('link',{name:/Quick Reference/}).click();
  await expect(page.getByRole('heading',{name:'Quick Reference'})).toBeVisible();
  await expect(page.locator('#ref-count')).toHaveText('51 of 51 commands');
  await expect(page.locator('.ref-list > .ref-row')).toHaveCount(51);
  await expect(page.locator('.ref-group')).toHaveCount(10);
  await expect(page.locator('.ref-detail:visible')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy command', exact: true })).toHaveCount(0);
  const findRow = page.locator('[data-ref-id=find-files]');
  await expect(findRow.getByRole('heading')).toHaveText('Find files by name');
  await expect(findRow.locator('code')).toHaveText("find /var/log -type f -name '*.log'");
  const changeRow = page.locator('[data-ref-id=service-restart]');
  await expect(changeRow.locator('.ref-caution')).toContainText('Changes state');
  const originalReferenceViewport = page.viewportSize();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.locator('#ref-results').evaluate(el=>el.scrollWidth-el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  if (originalReferenceViewport) await page.setViewportSize(originalReferenceViewport);
  await page.getByLabel('Category',{exact:true}).selectOption('logs');
  await page.getByRole('searchbox').fill('journalctl');
  await expect(page.locator('[data-ref-id=unit-journal]')).toBeVisible();
  await expect(page.locator('[data-ref-id=syntax-check]')).toHaveCount(0);
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__referenceCopied=value;}}});});
  const refRow = page.locator('[data-ref-id=unit-journal]');
  const inspectRef = refRow.getByRole('button', { name: 'Inspect Collect current-boot service logs' });
  await expect(inspectRef).toHaveAttribute('aria-expanded','false');
  await inspectRef.click();
  await expect(inspectRef).toHaveAttribute('aria-expanded','true');
  await expect(refRow.locator('.ref-detail')).toBeVisible();
  await expect(refRow.locator('.ref-note')).toContainText('Privileges and retention');
  await expect(refRow.getByRole('link',{name:/Documentation/})).toHaveAttribute('href',/journalctl\.1\.html$/);
  await inspectRef.click();
  await expect(refRow.locator('.ref-detail')).toBeHidden();
  const copyRef = refRow.getByRole('button',{name:'Copy Collect current-boot service logs command'});
  await copyRef.locator('code').click();
  await expect.poll(()=>page.evaluate(()=>window.__referenceCopied)).toBe('journalctl -b -u demo.service -n 100 --no-pager');
  await expect(page.locator('#ref-copy-status')).toContainText('Copied');
  await page.evaluate(()=>{window.__referenceCopied='';});
  await copyRef.focus();
  await copyRef.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.__referenceCopied)).toBe('journalctl -b -u demo.service -n 100 --no-pager');
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Denied');}}});});
  await copyRef.click();
  await expect(page.locator('#ref-copy-status')).toContainText('Automatic copy unavailable');
  await expect.poll(()=>page.evaluate(()=>window.getSelection().toString())).toBe('journalctl -b -u demo.service -n 100 --no-pager');
  await page.getByRole('searchbox').fill('nothing-matches-this');
  await expect(page.locator('#ref-count')).toHaveText('0 of 51 commands');
  // Two successful copies, one failed: only successes count. Reload promotes the command without duplication.
  const account = await (await page.request.get('/api/auth/me')).json();
  const saved = await page.evaluate(id=>JSON.parse(localStorage.getItem('roottrainer:reference-copies:v1:'+id)),account.id);
  expect(saved['unit-journal']).toBe(2);
  await page.reload();
  await expect(page.locator('#ref-most-used')).toHaveText('Most used');
  await expect(page.locator('#ref-results .ref-row').first()).toHaveAttribute('data-ref-id','unit-journal');
  await expect(page.locator('#ref-results .ref-row')).toHaveCount(51);
  await expect(page.locator('[data-ref-id=unit-journal]')).toHaveCount(1);
  await page.getByLabel('Category',{exact:true}).selectOption('ansible');
  await expect(page.locator('[data-ref-id=unit-journal]')).toHaveCount(0);
  await expect(page.locator('#ref-count')).toHaveText('7 of 51 commands');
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
  await page.getByRole('link',{name:'‹ Topic hub'}).click();
  await expect(page.locator('.topic-hub')).toBeVisible();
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
  const weeklyTab = page.getByRole('tab', { name: 'Week', exact: true });
  await expect(weeklyTab.locator('.board-tab-icon')).toHaveText('📅');
  await expect(weeklyTab.locator('.board-tab-label')).toHaveText('Week');
  const leaderboardViewport = page.viewportSize();
  for (const width of [320, 360, 390, 412, 768]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.locator('.board-tabs').evaluate(el => {
      const rect = node => node.getBoundingClientRect();
      return {
        overflow: el.scrollWidth > el.clientWidth + 1,
        documentOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        tabs: [...el.querySelectorAll('[role=tab]')].map(tab => ({
          w: rect(tab).width, h: rect(tab).height,
          iconY: rect(tab.querySelector('.board-tab-icon')).y,
          labelY: rect(tab.querySelector('.board-tab-label')).y,
          clipped: tab.scrollWidth > tab.clientWidth + 1
        }))
      };
    });
    expect(layout.tabs).toHaveLength(5);
    expect(layout.overflow || layout.documentOverflow).toBe(false);
    expect(layout.tabs.every(t => t.w >= 44 && t.h >= 44 && !t.clipped)).toBe(true);
    for (const key of ['iconY','labelY','h']) {
      const values = layout.tabs.map(t => t[key]);
      expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
    }
  }
  if (leaderboardViewport) await page.setViewportSize(leaderboardViewport);
  await weeklyTab.click();
  await expect(weeklyTab).toHaveAttribute('aria-selected','true');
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
  await expect(page.locator('.question-context')).toContainText('Difficulty: Advanced');
  await expect(page.locator('.qmeta')).not.toContainText('Advanced');
  expect(await page.locator('.question-context').evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.checkbar').getBoundingClientRect().bottom)).toBe(true);
  await expect(page.locator('.timer.off')).toBeVisible();
  const focused = await page.locator('#qtext').textContent();
  await page.reload();
  await expect(page.locator('#qtext')).toHaveText(focused);
  await expect(page.locator('.question-context')).toContainText('Difficulty: Advanced');
  await expect(page.locator('.qmeta')).not.toContainText('Advanced');
  expect(await page.locator('.question-context').evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.checkbar').getBoundingClientRect().bottom)).toBe(true);
  expect(errors).toEqual([]);
});

test('wrong team code, dead invite link and unauthenticated requests grant nothing', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByText(/invite-only/)).toBeVisible();
  await expect(page.getByText('Setting up a new team?')).toHaveCount(0);
  await expect(page.locator('#join, [name=invite]')).toHaveCount(0);
  const invalid = await request.post('/api/auth/join', { headers: { Origin: 'http://localhost:8787' }, data: { name: 'Unknown', invite: 'invalid' } });
  expect(invalid.status()).toBe(403);
  await page.goto('/#join=' + 'A'.repeat(22));
  await page.locator('[name=name]').fill('Nobody');
  await page.getByRole('button', { name: 'Join & play' }).click();
  await expect(page.locator('#login-error')).toContainText('expired or been used');
  expect((await request.get('/api/me')).status()).toBe(401);
});

test('organizer invite: QR link joins with only a nickname, once; the team code then closes', async ({ page, browser }, info) => {
  await organizer(page, 'b', info);
  const grantMe = await (await page.request.get('/api/auth/me')).json();
  expect((await page.request.post('/api/admin/developer?team=' + grantMe.team, {
    headers: { Authorization: 'Bearer ' + TEST_ADMIN },
    data: { id: grantMe.id, action: 'grant' }
  })).status()).toBe(200);
  await page.goto('/#/account');
  await page.reload();
  await expect(page.locator('#invite-team,#team-create')).toHaveCount(0);
  await page.getByRole('link',{name:/Team administration/}).click();
  await expect(page.getByLabel('Destination team')).toHaveValue(grantMe.team);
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
  await expect(late.getByText('Setting up a new team?')).toHaveCount(0);
  const denied = await late.request.post('/api/auth/join', { headers: { Origin: 'http://localhost:8787' }, data: { name: 'Code reuse', invite: code('b', info) } });
  expect(denied.status()).toBe(403);
  await expect(guest.locator('#invite-team')).toHaveCount(0);
  await page.locator('#qr-done').click();
  await expect(page.locator('#invite-team')).toBeVisible();
  await expect(guest.locator('#developer-form, #developer-activation')).toHaveCount(0);

  // Exercise the developer UI using intercepted API responses. Worker integration
  // tests separately grant the real role and redeem actual cross-team invitations.
  const self = await (await page.request.get('/api/auth/me')).json();
  const ownTeam = self.team;
  const target = 'friends-test';
  const requests = [];
  await page.getByRole('link',{name:'‹ Account',exact:true}).click();
  await expect(page.getByText('Current team:', { exact: false })).toContainText(ownTeam);
  await page.getByText('Account details', { exact: true }).click();
  await expect(page.getByLabel('Player ID')).toHaveValue(self.id);
  await expect(page.locator('#developer-form, #developer-activation,#team-create')).toHaveCount(0);
  await page.getByRole('link',{name:/Team administration/}).click();
  await expect(page.getByRole('heading',{name:'Team administration'})).toBeVisible();
  await page.route('**/api/invites/teams', route => route.fulfill({ json: { ok: true, teams: [ownTeam, target] } }));
  await page.route(/\/api\/invites(?:\?.*)?$/, async route => {
    const req = route.request();
    requests.push({ method: req.method(), team: req.method() === 'POST' ? req.postDataJSON().team : new URL(req.url()).searchParams.get('team') });
    if (req.method() === 'POST') return route.fulfill({ json: { ok: true, code: 'A'.repeat(22), invite: { max: 1, expires: Date.now() + 86400000 } } });
    return route.fulfill({ json: { ok: true, invites: [] } });
  });
  await page.reload();
  const select = page.getByLabel('Destination team');
  await expect(select).toHaveValue(ownTeam);
  await select.selectOption(target);
  await expect.poll(() => requests.some(r => r.method === 'GET' && r.team === target)).toBe(true);
  await page.getByRole('button', { name: 'Invite one person' }).click();
  await expect(page.locator('.sheet svg.qr')).toBeVisible();
  await expect(page.locator('.sheet h3')).toHaveText('Invite one person · ' + target);
  await expect(page.locator('.sheet')).toContainText('Joins ' + target + ' only.');
  expect(requests.filter(r => r.method === 'POST')).toEqual([{ method: 'POST', team: target }]);
  await page.locator('#qr-done').click();
  const managedId = 'rt-' + '1'.repeat(24);
  let created = false;
  const catalog = [{ id: 'quiz', label: 'Scored quizzes' }, { id: 'practice', label: 'Practice and missed questions' }, { id: 'lessons', label: 'Lessons' }, { id: 'reference', label: 'Quick Reference' }, { id: 'daily', label: 'Daily challenge' }, { id: 'duels', label: 'Duels' }];
  const allFeatures = Object.fromEntries(catalog.map(f => [f.id, true]));
  let friendFeatures = { ...allFeatures };
  let friendMode='collaborative';
  const teamRows = () => [{ id: ownTeam, name: ownTeam, managed: false, active: true, features: allFeatures }, ...(created ? [{ id: managedId, name: 'Friends', managed: true, active: true, features: friendFeatures, competitionMode:friendMode }] : [])];
  await page.unroute('**/api/invites/teams');
  await page.route('**/api/invites/teams', route => route.fulfill({ json: { ok: true, teams: [ownTeam, target, ...(created ? [managedId] : [])], labels: created ? { [managedId]: 'Friends' } : {} } }));
  await page.route('**/api/teams', route => route.fulfill({ json: { ok: true, catalog, teams: teamRows() } }));
  await page.route('**/api/teams/competition', route => { const body=route.request().postDataJSON(); expect(body).toEqual({team:managedId,mode:'friendly'}); friendMode=body.mode; return route.fulfill({json:{ok:true,competitionMode:friendMode}}); });
  await page.route('**/api/teams/features', route => {
    const body = route.request().postDataJSON();
    expect(body).toEqual({ team: managedId, enabled: ['practice','lessons'] });
    friendFeatures = Object.fromEntries(catalog.map(f => [f.id, body.enabled.includes(f.id)]));
    return route.fulfill({ json: { ok: true, features: friendFeatures } });
  });
  await page.route('**/api/teams/create', route => {
    expect(route.request().postDataJSON()).toEqual({ name: 'Friends' });
    created = true;
    return route.fulfill({ json: { ok: true, team: teamRows()[1] } });
  });
  await expect(page.getByRole('heading', { name: 'Create a team' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create team', exact: true })).toBeVisible();
  await expect(page.locator('#manage-teams')).not.toHaveAttribute('open', '');
  await page.getByLabel('New team name').fill('Friends');
  await page.getByRole('button', { name: 'Create team', exact: true }).click();
  await expect(select).toHaveValue(managedId);
  await expect(page.locator('#team-status')).toHaveText('Team created. Choose an invitation below.');
  await page.getByText('Manage existing teams', { exact: true }).click();
  await expect(page.getByText('Configured team — managed through the deployment secret.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save name' })).toBeVisible();
  await page.getByRole('button', { name: 'Invite one person' }).click();
  await expect(page.locator('.sheet h3')).toHaveText('Invite one person · Friends');
  expect(requests.filter(r => r.method === 'POST').at(-1)).toEqual({ method: 'POST', team: managedId });
  await expect(guest.locator('#manage-teams')).toHaveCount(0);
  await expect(guest.locator('#team-create')).toHaveCount(0);
  await page.locator('#qr-done').click();
  const row = page.locator('.team-row').filter({ has: page.locator('[data-save-features="' + managedId + '"]') });
  await row.getByLabel('Competition mode').selectOption('friendly');
  await row.getByRole('button',{name:'Save competition mode'}).click();
  await expect(page.locator('#team-status')).toHaveText('Competition mode saved.');
  await expect(row.getByLabel('Competition mode')).toHaveValue('friendly');
  await row.getByText('Learning access', { exact: true }).click();
  for (const label of ['Scored quizzes', 'Quick Reference', 'Daily challenge', 'Duels']) await row.getByRole('checkbox', { name: label }).uncheck();
  await row.getByRole('button', { name: 'Save learning access' }).click();
  await expect(page.locator('#team-status')).toHaveText('Learning access saved.');
  await row.getByText('Learning access', { exact: true }).click();
  await expect(row.getByRole('checkbox', { name: 'Scored quizzes' })).not.toBeChecked();
  await expect(row.getByRole('checkbox', { name: 'Lessons' })).toBeChecked();

  // Guest policy responses simulate the team restriction; API authorization is independently exercised by unit integration tests.
  for (const endpoint of ['auth/me', 'categories']) {
    await guest.route('**/api/' + endpoint, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), features: friendFeatures } });
    });
  }
  await guest.goto('/#/');
  await expect(guest.locator('[data-topic="linux-cli"]')).toBeVisible();
  // Quick Reference and Knowledge review share presentation, not authorization.
  await expect(guest.locator('a[href="#/reference"]')).toHaveCount(0);
  await expect(guest.locator('a[href="#/retention"]')).toBeVisible();
  await expect(guest.locator('[data-cat="daily"]')).toHaveCount(0);
  await guest.locator('[data-topic="linux-cli"]').click();
  await expect(guest.locator('[data-m="play"]')).toHaveCount(0);
  await expect(guest.locator('[data-m="practice"]')).toBeVisible();
  await guest.goto('/#/reference');
  await expect(guest.getByRole('heading', { name: 'Not available' })).toBeVisible();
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

  // Both browsers use genuine sessions with the same account. Open a later
  // lesson first: there is no gate, and a wrong answer survives a device switch.
  await page.goto('/#/lessons/ssh-troubleshooting');
  await page.locator('a[href="#/lesson/ssh-keys"]').click();
  await expect(page.getByRole('heading',{name:'Diagnose rejected keys'})).toBeVisible();
  await page.locator('[data-lesson-option="1"]').click();
  await expect(page.locator('#lesson-save-status')).toContainText('Progress saved');
  await page.reload();
  await expect(page.locator('[data-lesson-option="1"]')).toHaveAttribute('aria-pressed','true');
  await tablet.goto('/#/lessons/ssh-troubleshooting');
  await expect(tablet.locator('.lesson-resume')).toContainText('Diagnose rejected keys');
  await tablet.locator('.lesson-resume').click();
  await expect(tablet.locator('[data-lesson-option="1"]')).toHaveAttribute('aria-pressed','true');
  await expect(tablet.locator('#lesson-feedback')).toContainText('Try again');
  await tablet.locator('[data-lesson-option="0"]').click();
  await expect(tablet.locator('#lesson-save-status')).toContainText('Check completed');
  await page.goto('/#/lessons/ssh-troubleshooting');
  await expect(page.locator('.lesson-count')).toContainText('1 of 6');
  await expect(page.locator('.lesson-resume')).toHaveCount(0);
  await expect(page.locator('a[href="#/lesson/ssh-keys"]')).toContainText('Check completed');
  await page.locator('a[href="#/lesson/ssh-stages"]').click();
  await expect(page.getByRole('heading',{name:'Locate the SSH failure'})).toBeVisible();
  await page.context().route('**/api/lessons/progress',async route=> {
    if(route.request().method()==='POST' && route.request().postDataJSON().action==='answer') return route.abort();
    return route.continue();
  },{times:1});
  await page.locator('[data-lesson-option="1"]').click();
  await expect(page.locator('#lesson-save-status')).toContainText('Progress not confirmed');
  await expect(page.getByRole('button',{name:'Retry save'})).toBeVisible();
  await page.getByRole('button',{name:'Retry save'}).click();
  await expect(page.locator('#lesson-save-status')).toContainText('Check completed');
  await page.goto('/#/lessons/ssh-troubleshooting');
  await expect(page.locator('.lesson-count')).toContainText('2 of 6');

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
  await organizer(page, 'd', info);
  const fixtureOwner = await (await page.request.get('/api/auth/me')).json();
  expect((await page.request.post('/api/admin/developer?team=' + fixtureOwner.team, {
    headers: { Authorization: 'Bearer ' + TEST_ADMIN }, data: { id: fixtureOwner.id, action: 'grant' }
  })).status()).toBe(200);
  const invitation = await page.request.post('/api/invites', { headers: { Origin: 'http://localhost:8787' }, data: { kind: 'personal' } });
  expect(invitation.ok()).toBe(true);
  const { code: inviteCode } = await invitation.json();
  await page.goto('/#/account');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByText(/invite-only/)).toBeVisible();
  await page.goto('about:blank');
  await page.goto('/#join=' + inviteCode);
  await page.locator('#join [name=name]').fill('Passkey ' + info.project.name.split('-')[0]);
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
  await expect(page.getByRole('button', { name: 'Invite one person' })).toHaveCount(0);
  await page.locator('#passkeys [data-rm]').click();
  await expect(page.locator('#passkeys')).toContainText('No passkeys yet');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expect(page.locator('#login-error')).toContainText('isn’t recognized');
});
