import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { installTeamFixture, otherPlayer } from './fixtures/team-modes.js';

test.use({ locale: 'en-US', timezoneId: 'America/New_York', reducedMotion: 'reduce', serviceWorkers: 'block' });

const widthsFor = info => info.project.name === 'mobile-chromium' ? [320, 360, 390, 412] : [768, 1024, 1280];
const captureWidths = new Set([320, 390, 768, 1280]);

async function layout(page, width) {
  await page.setViewportSize({ width, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  const nav = await page.locator('.bottomnav a').evaluateAll(links => links.map(a => {
    const r = a.getBoundingClientRect();
    return { left: r.left, right: r.right, width: r.width, height: r.height };
  }));
  // Text accidentally appended outside <style> is rendered directly in body,
  // even when every app selector and document-width assertion passes.
  const strayText = await page.locator('body').evaluate(body => [...body.childNodes]
    .filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent.trim()).filter(Boolean));
  expect(strayText, 'No visible text outside the application root').toEqual([]);
  expect(nav.length).toBeGreaterThan(0);
  expect(nav.every(r => r.left >= -1 && r.right <= width + 1 && r.width >= 44 && r.height >= 44)).toBe(true);
  // A wrapped Rankings label enlarged the entire 320px bottom bar. Check
  // actual rendered text fragments in addition to the unchanged snapshots.
  if(width===320){
    const labels=await page.locator('.bottomnav a').evaluateAll(links=>links.map(a=>{
      const node=[...a.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim());
      if(!node)return {label:a.textContent.trim(),lines:0};
      const range=document.createRange();range.selectNodeContents(node);
      const tops=new Set([...range.getClientRects()].filter(r=>r.width>0).map(r=>Math.round(r.top)));
      return {label:node.textContent.trim(),lines:tops.size};
    }));
    expect(labels.every(x=>x.lines===1),JSON.stringify(labels)).toBe(true);
  }
}

async function visual(page, info, name) {
  await page.evaluate(() => document.fonts.ready);
  const file = 'visual-' + name + '.png';
  const baseline = info.snapshotPath(file);
  const path = info.outputPath(file);
  const png = await page.screenshot({ path, fullPage: true, animations: 'disabled', caret: 'hide', scale: 'css' });
  // First run collects review candidates, never silently approves them.
  // Once committed, every run compares against the repository baseline.
  if (process.env.RT_REQUIRE_VISUAL_BASELINES === '1') {
    expect(existsSync(baseline), 'Approved visual baseline required: ' + baseline).toBe(true);
  }
  if (existsSync(baseline)) {
    expect(png).toMatchSnapshot(file, { maxDiffPixelRatio: 0.005 });
  } else {
    console.log('Visual baseline pending review: ' + baseline);
  }
  await info.attach(file, { path, contentType: 'image/png' });
}

for (const mode of ['collaborative', 'friendly', 'competitive']) {
  test(mode + ': player Home and team view at supported widths', async ({ page }, info) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const unexpected = await installTeamFixture(page, mode);
    await page.goto('/');
    await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
    await expect(page.locator('.topic-browser')).toHaveAttribute('data-topic-view','compact');
    await expect(page.locator('#topic-count')).toHaveText('13 available topics');
    await expect(page.locator('.strip')).toContainText('3,450');
    await expect(page.locator('.home-stat-emoji')).toHaveText([mode==='collaborative'?'📚':'🔥','⚡','🎯']);
    await expect(page.locator('.home-reference .home-emoji')).toHaveText('🖥️');
    await expect(page.locator('#misses .home-emoji')).toHaveText('🎯');
    await expect(page.locator('.home-daily .badge')).toHaveText('☀️');
    await expect(page.locator('[data-next-step]')).toHaveCount(1);
    await expect(page.locator('[data-next-step=missed]')).toContainText('Practice your misses');
    await expect(page.locator('.home-reference')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Daily challenge' })).toBeVisible();
    const collaborative = mode === 'collaborative';
    await expect(page.locator('.home-leaderboard a')).toContainText(collaborative ? 'Team Progress' : 'Leaderboards');
    await expect(page.locator('.bottomnav a[href="#/leaderboard"]')).toHaveText(collaborative ? 'Team' : 'Rankings');
    await expect(page.locator('.bottomnav a[href="#/playbooks"]')).toHaveText('Playbooks');
    await expect(page.locator('.bottomnav a[href="#/reference"]')).toHaveText('Reference');
    await expect(page.locator('.bottomnav a[href="#/achievements"]')).toHaveCount(0);
    await expect(page.locator('.home-achievements a[href="#/achievements"]')).toBeVisible();
    await expect(page.locator('.bottomnav a[href="#/account"]')).toHaveCount(0);
    await expect(page.locator('.appbar a[href="#/account"]')).toBeVisible();
    await expect(page.locator('.daily .done')).toContainText('1,200');
    await expect(page.locator('.daily .done')).toContainText('8/10');
    if (mode !== 'competitive') await expect(page.locator('.daily .done')).not.toContainText('#2');
    else await expect(page.locator('.daily .done')).toContainText('#2');

    for (const width of widthsFor(info)) {
      await layout(page, width);
      const positions = await page.locator('main').evaluate(el => {
        const rect = selector => { const node=el.querySelector(selector);if(!node)return null;const r=node.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height}; };
        return { reference:rect('.home-reference'), daily:rect('.daily'), board:rect('.home-leaderboard a'), personal:rect('.home-summary'), awards:rect('.home-achievements'), topics:rect('.topic-browser'), review:rect('.home-review-tools'), misses:rect('#misses'), retention:rect('.home-retention'), duels:rect('.duelcard'), nav:document.querySelector('.bottomnav').getBoundingClientRect().top };
      });
      expect(positions.reference.bottom).toBeLessThanOrEqual(positions.daily.top);
      expect(positions.daily.bottom).toBeLessThanOrEqual(positions.board.top);
      expect(positions.board.bottom).toBeLessThanOrEqual(positions.nav);
      expect(positions.personal.bottom).toBeLessThanOrEqual(positions.reference.top);
      expect(positions.board.bottom).toBeLessThanOrEqual(positions.awards.top);
      expect(positions.awards.bottom).toBeLessThanOrEqual(positions.topics.top);
      expect(positions.topics.bottom).toBeLessThanOrEqual(positions.review.top);
      expect(positions.misses.height).toBeGreaterThanOrEqual(44);
      if(positions.retention){expect(positions.misses.bottom).toBeLessThanOrEqual(positions.retention.top);expect(positions.retention.height).toBeGreaterThanOrEqual(44);}
      if(positions.duels)expect(positions.review.bottom).toBeLessThanOrEqual(positions.duels.top);
      expect([positions.reference.height,positions.board.height,positions.awards.height].every(h=>h>=44)).toBe(true);
      if (captureWidths.has(width)) await visual(page, info, mode + '-home-' + width);
    }

    await page.locator('.home-leaderboard a').click();
    await expect(page.getByRole('heading', { name: collaborative ? 'Team Progress' : 'Leaderboards', exact: true })).toBeVisible();
    if (collaborative) {
      await expect(page.getByText('Questions answered', { exact: true })).toBeVisible();
      await expect(page.getByText('Participation is voluntary', { exact: false })).toBeVisible();
      await expect(page.locator('.tiles')).toContainText('30');
      await expect(page.getByText('Your progress', {exact:true})).toBeVisible();
      await expect(page.getByText('Shared activity counts are not published', {exact:false})).toBeVisible();
      await expect(page.getByRole('tab')).toHaveCount(0);
      await expect(page.locator('.lb')).toHaveCount(0);
    } else {
      await expect(page.getByRole('tab')).toHaveCount(mode === 'friendly' ? 2 : 5);
      await expect(page.locator('.lb .nm').first()).toContainText(mode === 'friendly' ? 'Anonymous' : otherPlayer);
      await expect(page.locator('.lb .nm').nth(1)).toContainText(mode === 'friendly' ? 'You' : 'Sample Engineer');
      await page.getByRole('tab', { name: 'Week', exact: true }).click();
      await expect(page.getByRole('tab', { name: 'Week', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('.lb .nm').first()).toContainText(mode === 'friendly' ? 'Anonymous' : otherPlayer);
      await page.getByRole('tab', { name: 'Today', exact: true }).click();
      await expect(page.getByRole('tab', { name: 'Today', exact: true })).toHaveAttribute('aria-selected', 'true');
    }
    if (mode !== 'competitive') await expect(page.locator('main')).not.toContainText(otherPlayer);
    for (const width of widthsFor(info)) {
      await layout(page, width);
      if (collaborative) {
        const labels = await page.locator('.team-progress-tiles .tile .h').evaluateAll(els => els.map(el => ({
          label: el.textContent,
          clipped: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
          height: el.getBoundingClientRect().height
        })));
        expect(labels.map(l => l.label)).toEqual(['Questions answered', 'Rounds completed', 'Topics explored']);
        expect(labels.every(l => !l.clipped)).toBe(true);
        expect(Math.max(...labels.map(l => l.height)) - Math.min(...labels.map(l => l.height))).toBeLessThanOrEqual(1);
      } else {
        const tabs = await page.locator('.board-tabs').evaluate(el => {
          const cs = getComputedStyle(el);
          const buttons = [...el.querySelectorAll('[role=tab]')].map(b => b.getBoundingClientRect());
          const box = el.getBoundingClientRect();
          return { columns: cs.gridTemplateColumns.split(' ').length,
            unusedRight: box.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight) - buttons.at(-1).right,
            widths: buttons.map(b => b.width) };
        });
        expect(tabs.columns).toBe(mode === 'friendly' ? 2 : 5);
        expect(Math.abs(tabs.unusedRight)).toBeLessThanOrEqual(2);
        expect(Math.max(...tabs.widths) - Math.min(...tabs.widths)).toBeLessThanOrEqual(1);
      }
      if (captureWidths.has(width)) await visual(page, info, mode + '-team-' + width);
    }
    expect(unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('Collaborative direct link: shared totals remain unavailable regardless of cohort', async ({ page }) => {
  const unexpected = await installTeamFixture(page, 'collaborative', { available: false });
  await page.goto('/#/leaderboard');
  await expect(page.getByRole('heading', { name: 'Team Progress', exact: true })).toBeVisible();
  await expect(page.getByText('Shared activity counts are not published', { exact: false })).toBeVisible();
  await expect(page.locator('.tiles')).toContainText('30');
  await expect(page.locator('.lb, .board-tabs')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Your achievements' })).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('Friendly small group has no ranks, names, counts or partial rows', async ({page}) => {
  const unexpected = await installTeamFixture(page,'friendly',{available:false});
  await page.goto('/#/leaderboard');
  await expect(page.getByText('No rankings published for this period.')).toBeVisible();
  await expect(page.locator('.lb')).toHaveCount(0);
  await page.getByRole('tab',{name:'Week',exact:true}).click();
  await expect(page.getByText('No rankings published for this period.')).toBeVisible();
  await expect(page.locator('.lb')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('changing Competitive policy while on the board removes comparisons on next tab selection',async ({page}) => {
  await installTeamFixture(page,'competitive');
  await page.goto('/#/leaderboard');
  await expect(page.locator('.lb')).toContainText(otherPlayer);
  await installTeamFixture(page,'collaborative');
  await page.getByRole('tab',{name:'Week',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Team Progress',exact:true})).toBeVisible();
  await expect(page.locator('.lb, .board-tabs')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(otherPlayer);
});
