import { test, expect } from '@playwright/test';
import { installTeamFixture } from './fixtures/team-modes.js';

test.use({ serviceWorkers: 'block' });
const awards = points => ({ points, earned: 0, of: 0, list: [], waiting: {} });
const duels = { hours: 24, record: { w: 0, l: 0, t: 0 }, duels: [], friends: [] };
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

async function setup(page) {
  // Observe actual JSON consumption, then a subsequent browser task. The application's
  // promise continuations have run before we assert; no arbitrary sleep.
  await page.addInitScript(() => {
    window.__rtuxRaceSettled = [];
    const original = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await original(...args);
      const marker = response.headers.get('x-rtux-race');
      if (marker) {
        const json = response.json.bind(response);
        response.json = async (...params) => {
          try { return await json(...params); }
          finally { setTimeout(() => window.__rtuxRaceSettled.push(marker), 0); }
        };
      }
      return response;
    };
  });
  const unexpected = await installTeamFixture(page, 'collaborative');
  await page.route('**/api/auth/passkeys', route => route.fulfill({ json: { passkeys: [] } }));
  return unexpected;
}
async function delayFirst(page, endpoint, marker, first, later) {
  const entered = deferred(), release = deferred();
  let calls = 0;
  await page.route('**/api/' + endpoint, async route => {
    if (++calls === 1) {
      entered.resolve();
      await release.promise;
      return route.fulfill({ ...first, headers: { 'x-rtux-race': marker } });
    }
    if (!later) throw Error('Unexpected repeat: ' + endpoint);
    return route.fulfill(later);
  });
  return { entered: entered.promise, release: release.resolve, settled: () => page.waitForFunction(m => window.__rtuxRaceSettled.includes(m), marker) };
}
const navigate = (page, hash) => page.evaluate(h => { location.hash = h; }, hash);
const account = async page => {
  await navigate(page, '#/account');
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
};
const stillAccount = async page => {
  await expect(page).toHaveURL(/#\/account$/);
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
  await expect(page.locator('main [role=alert]')).toHaveCount(0);
};

test('late Home failure cannot replace Account', async ({ page }) => {
  const unexpected = await setup(page);
  const gate = await delayFirst(page, 'categories', 'home-error', { status: 503, json: { error: 'Delayed Home error' } });
  try {
    await page.goto('/');
    await gate.entered;
    await account(page);
  } finally { gate.release(); }
  await gate.settled();
  await stillAccount(page);
  expect(unexpected).toEqual([]);
});

for (const [label, endpoint, hash, first] of [
  ['achievement success', 'achievements', '#/achievements', { json: awards(20) }],
  ['achievement error', 'achievements', '#/achievements', { status: 503, json: { error: 'Delayed awards error' } }],
  ['duel list success', 'duels', '#/duels', { json: duels }],
  ['duel detail error', 'duels/d0123456789abcdef0123', '#/duel/d0123456789abcdef0123', { status: 503, json: { error: 'Delayed duel error' } }],
  ['review without last round', 'rounds/last', '#/review', { json: {} }],
  ['round without open session', 'rounds/open', '#/play', { json: { none: true } }]
]) {
  test('late ' + label + ' cannot replace Account or navigate away', async ({ page }) => {
    const unexpected = await setup(page);
    const gate = await delayFirst(page, endpoint, label, first);
    try {
      await page.goto('/' + hash);
      await gate.entered;
      await account(page);
    } finally { gate.release(); }
    await gate.settled();
    await stillAccount(page);
    expect(unexpected).toEqual([]);
  });
}

test('A → B → A ignores the first response even on the same hash and account', async ({ page }) => {
  const unexpected = await setup(page);
  const gate = await delayFirst(page, 'achievements', 'old-awards', { json: awards(20) }, { json: awards(75) });
  try {
    await page.goto('/#/achievements');
    await gate.entered;
    await account(page);
    await navigate(page, '#/achievements');
    await expect(page.locator('.ach-sum')).toContainText('75');
  } finally { gate.release(); }
  await gate.settled();
  await expect(page.locator('.ach-sum')).toContainText('75');
  await expect(page.locator('.ach-sum')).not.toContainText('20');
  expect(unexpected).toEqual([]);
});

test('a superseded second-stage round load cannot publish partial round state', async ({ page }) => {
  const unexpected = await setup(page);
  await page.route('**/api/rounds/open', route => route.fulfill({ json: { round: 'fixture-round', category: 'practice', practice: true, total: 10, score: 0 } }));
  const gate = await delayFirst(page, 'rounds/fixture-round/next', 'old-round-next', { status: 503, json: { error: 'Delayed round error' } });
  try {
    await page.goto('/#/play');
    await gate.entered;
    await account(page);
  } finally { gate.release(); }
  await gate.settled();
  await stillAccount(page);
  // Leaving the interrupted request must not poison the next route.
  await page.unroute('**/api/rounds/open');
  await page.route('**/api/rounds/open', route => route.fulfill({ json: { none: true } }));
  await navigate(page, '#/play');
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('confirmed expiration of the current session still returns to sign-in', async ({ page }) => {
  const unexpected = await setup(page);
  const gate = await delayFirst(page, 'achievements', 'expired-session', { status: 401, json: { signIn: true, error: 'Sign in again' } });
  try {
    await page.goto('/#/achievements');
    await gate.entered;
    await account(page);
  } finally { gate.release(); }
  await gate.settled();
  await expect(page.getByText(/invite-only/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
