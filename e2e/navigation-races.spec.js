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
  // RTUX-13 moves points into the secondary Catalog. Distinguish the
  // responses by the actual earned record rendered in the default Overview.
  const earnedAward = (id, name, points) => ({
    ...awards(points), earned: 1, of: 1, milestones: [],
    list: [{ id, name, group: 'journey', description: 'Synthetic earned award',
      rarity: 'bronze', points, earned: Date.UTC(2026, 11, 4), progress: 1, need: 1, available: true }]
  });
  const gate = await delayFirst(page, 'achievements', 'old-awards',
    { json: earnedAward('old-award', 'Old response award', 20) },
    { json: earnedAward('new-award', 'New response award', 75) });
  const recent = page.locator('#award-recent + .achs');
  const current = recent.locator('[data-achievement-id="new-award"]');
  const stale = recent.locator('[data-achievement-id="old-award"]');
  try {
    await page.goto('/#/achievements');
    await gate.entered;
    await account(page);
    await navigate(page, '#/achievements');
    await expect(current).toBeVisible();
    await expect(current).toContainText('New response award');
  } finally { gate.release(); }
  await gate.settled();
  await expect(current).toBeVisible();
  await expect(current).toContainText('New response award');
  await expect(stale).toHaveCount(0);
  await expect(page).toHaveURL(/#\/achievements$/);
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
  // Leaving the interrupted request must not poison the next route. The opaque
  // remembered round ID makes play() check the server's latest finished receipt.
  await page.unroute('**/api/rounds/open');
  await page.route('**/api/rounds/open', route => route.fulfill({ json: { none: true } }));
  let receiptChecks = 0;
  await page.route('**/api/rounds/last', route => {
    receiptChecks++;
    return route.fulfill({ json: { none: true } });
  });
  await navigate(page, '#/play');
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
  expect(receiptChecks).toBe(1);
  expect(await page.evaluate(() => sessionStorage.getItem('rt-round:fixture-player'))).toBeNull();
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

const q = n => ({ n, of: 10, q: 'Fixture question ' + n, answers: ['First', 'Second', 'Third', 'Fourth'], category: 'linux-cli', categoryName: 'Linux Command Line', practice: true, combo: 0 });
const feedback = { correct: true, right: 0, points: 0, score: 0, combo: 1, more: true, explain: 'Fixture feedback' };
const openRound = { round: 'fixture-round', category: 'practice', practice: true, total: 10, score: 0 };
async function openQuestion(page) {
  await page.route('**/api/rounds/open', route => route.fulfill({ json: openRound }));
  await page.route('**/api/rounds/fixture-round/next', route => route.fulfill({ json: { question: q(0) } }));
  await page.goto('/#/play');
  await expect(page.locator('#qtext')).toHaveText(q(0).q);
}
async function submitAnswer(page) {
  await page.locator('.ans').first().click();
  await page.locator('#check').click();
}
test('late answer success does not replace Account; returning shows the receipt without resubmitting', async ({ page }) => {
  const unexpected = await setup(page);
  const gate = await delayFirst(page, 'rounds/fixture-round/answer', 'answer-late', { json: feedback });
  try {
    await openQuestion(page);
    await submitAnswer(page);
    await gate.entered;
    await account(page);
    await navigate(page, '#/play');
    await expect(page.getByText('Loading your round…')).toBeVisible();
  } finally { gate.release(); }
  await gate.settled();
  await expect(page.locator('.verdict')).toContainText('Fixture feedback');
  await expect(page.locator('#qtext')).toHaveText(q(0).q);
  expect(unexpected).toEqual([]);
});
test('late answer failure cannot alter Account or restart the old timer', async ({ page }) => {
  const unexpected = await setup(page);
  const gate = await delayFirst(page, 'rounds/fixture-round/answer', 'answer-error', { status: 503, json: { error: 'Delayed answer failure' } });
  try {
    await openQuestion(page);
    await submitAnswer(page);
    await gate.entered;
    await account(page);
  } finally { gate.release(); }
  await gate.settled();
  await stillAccount(page);
  expect(unexpected).toEqual([]);
});
test('Continue in flight cannot force navigation; return waits for the next question', async ({ page }) => {
  const unexpected = await setup(page);
  await page.route('**/api/rounds/open', route => route.fulfill({ json: { ...openRound, feedback: { question: q(0), choice: 0, result: feedback } } }));
  const gate = await delayFirst(page, 'rounds/fixture-round/next', 'next-late', { json: { question: q(1) } });
  try {
    await page.goto('/#/play');
    await expect(page.locator('.verdict')).toBeVisible();
    await page.locator('#next').click();
    await gate.entered;
    await account(page);
    await navigate(page, '#/play');
    await expect(page.getByText('Loading your round…')).toBeVisible();
  } finally { gate.release(); }
  await gate.settled();
  await expect(page.locator('#qtext')).toHaveText(q(1).q);
  await expect(page.locator('.verdict')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('confirmed expiration during answer cannot revive the round or dereference cleared state', async ({ page }) => {
  const unexpected = await setup(page), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const gate = await delayFirst(page, 'rounds/fixture-round/answer', 'answer-expired', { status: 401, json: { signIn: true, error: 'Sign in again' } });
  try {
    await openQuestion(page);
    await submitAnswer(page);
    await gate.entered;
  } finally { gate.release(); }
  await gate.settled();
  await expect(page.getByText(/invite-only/)).toBeVisible();
  await expect(page.locator('#qtext')).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(unexpected).toEqual([]);
});

test('offline boot stays on intended route and retries without asking for login', async ({ page }) => {
  const unexpected = await setup(page);
  const replies = { ok: true, id: 'fixture-player', name: 'Sample Engineer', team: 'fixture-team', competitionMode: 'collaborative' };
  let calls = 0;
  await page.route('**/api/auth/me', route => ++calls === 1 ? route.abort('internetdisconnected') : route.fulfill({ json: replies }));
  await page.goto('/#/account');
  await expect(page.getByRole('heading', { name: 'Connection unavailable' })).toBeVisible();
  await expect(page.getByText('You have not been signed out.', { exact: false })).toBeVisible();
  await expect(page.getByText(/invite-only/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Try again' }).click();
  await stillAccount(page);
  expect(unexpected).toEqual([]);
});
test('explicit unauthenticated boot shows login, not the connection retry', async ({ page }) => {
  const unexpected = await setup(page);
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: { signIn: true, error: 'Sign in to RootTrainer.' } }));
  await page.goto('/#/account');
  await expect(page.getByText(/invite-only/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Connection unavailable' })).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('review network failure preserves route and allows retry', async ({ page }) => {
  const unexpected = await setup(page);
  let calls = 0;
  await page.route('**/api/rounds/last', route => ++calls === 1 ? route.abort('internetdisconnected') : route.fulfill({ json: { done: { right: 1, of: 1, recap: [{ q: 'Recovered review', correct: true, answer: 'First' }] } } }));
  await page.goto('/#/review');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page).toHaveURL(/#\/review$/);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Recovered review', { exact: false })).toBeVisible();
  expect(unexpected).toEqual([]);
});
test('lost answer response keeps exact selection and guess until explicitly retried', async ({ page }) => {
  const unexpected = await setup(page), bodies = [];
  await page.route('**/api/rounds/fixture-round/answer', route => {
    bodies.push(route.request().postDataJSON());
    return bodies.length === 1 ? route.abort('internetdisconnected') : route.fulfill({ json: { ...feedback, repeat: true } });
  });
  await openQuestion(page);
  await page.locator('#guess').check();
  await submitAnswer(page);
  await expect(page.getByRole('button', { name: 'Retry answer' })).toBeVisible();
  await expect(page.locator('.ans').nth(1)).toBeDisabled();
  await expect(page.locator('#guess')).toBeDisabled();
  await page.getByRole('button', { name: 'Retry answer' }).click();
  await expect(page.locator('.verdict')).toContainText('Fixture feedback');
  expect(bodies).toEqual([{ n: 0, choice: 0, guess: true }, { n: 0, choice: 0, guess: true }]);
  expect(unexpected).toEqual([]);
});
test('round reload after final commit restores matching finished results, never an unrelated result', async ({ page }) => {
  const unexpected = await setup(page);
  await openQuestion(page);
  const done = { practice: true, category: 'practice', categoryName: 'Practice', of: 10, right: 9, score: 0, missed: 1, recap: [], bestCombo: 5 };
  await page.unroute('**/api/rounds/open');
  await page.route('**/api/rounds/open', route => route.fulfill({ json: { none: true } }));
  await page.route('**/api/rounds/last', route => route.fulfill({ json: { round: 'fixture-round', done } }));
  await page.reload();
  await expect(page.locator('.final .result-accuracy')).toHaveText('9 / 10 correct');
  await expect(page.locator('.final')).toContainText('Detailed outcomes are unavailable for this saved round.');
  expect(unexpected).toEqual([]);
});
test('round load can retry without redirecting or creating a new round', async ({ page }) => {
  const unexpected = await setup(page);
  let calls = 0;
  await page.route('**/api/rounds/open', route => ++calls === 1 ? route.abort('internetdisconnected') : route.fulfill({ json: openRound }));
  await page.route('**/api/rounds/fixture-round/next', route => route.fulfill({ json: { question: q(0) } }));
  await page.goto('/#/play');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#qtext')).toHaveText(q(0).q);
  expect(unexpected).toEqual([]);
});
test('Continue response loss retries the current server question without advancing twice', async ({ page }) => {
  const unexpected = await setup(page);
  let calls = 0;
  await page.route('**/api/rounds/open', route => route.fulfill({ json: { ...openRound, feedback: { question: q(0), choice: 0, result: feedback } } }));
  await page.route('**/api/rounds/fixture-round/next', route => ++calls === 1 ? route.abort('internetdisconnected') : route.fulfill({ json: { question: q(1) } }));
  await page.goto('/#/play');
  await page.locator('#next').click();
  await expect(page.getByRole('button', { name: 'Retry next question' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry next question' }).click();
  await expect(page.locator('#qtext')).toHaveText(q(1).q);
  expect(calls).toBe(2);
  expect(unexpected).toEqual([]);
});

test('boot service failure is not a sign-out and retry can restore the session', async ({ page }) => {
  const unexpected = await setup(page);
  let calls = 0;
  await page.route('**/api/auth/me', route => ++calls === 1 ? route.fulfill({ status: 503, json: { error: 'Unavailable' } }) : route.fulfill({ json: { ok: true, id: 'fixture-player', name: 'Sample Engineer', team: 'fixture-team' } }));
  await page.goto('/#/account');
  await expect(page.getByRole('heading', { name: 'Connection unavailable' })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await stillAccount(page);
  expect(unexpected).toEqual([]);
});
test('unrelated latest receipt is not shown for a remembered round', async ({ page }) => {
  const unexpected = await setup(page);
  await openQuestion(page);
  await page.unroute('**/api/rounds/open');
  await page.route('**/api/rounds/open', route => route.fulfill({ json: { none: true } }));
  await page.route('**/api/rounds/last', route => route.fulfill({ json: { round: 'different-round', done: { practice: true, right: 1, of: 10 } } }));
  await page.reload();
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();
  await expect(page.locator('.final')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('explicit session expiration offers sign-in with a distinct explanation', async ({ page }) => {
  const unexpected = await setup(page);
  await page.route('**/api/achievements', route => route.fulfill({ status: 401, json: { signIn: true, error: 'Sign in again' } }));
  await page.goto('/#/achievements');
  await expect(page.getByText('Your session expired. Sign in again to continue.')).toBeVisible();
  await expect(page.getByText(/invite-only/)).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('lost receipt lookup can be retried without discarding the remembered round', async ({ page }) => {
  const unexpected = await setup(page);
  await openQuestion(page);
  await page.unroute('**/api/rounds/open');
  await page.route('**/api/rounds/open', route => route.fulfill({ json: { none: true } }));
  let calls = 0;
  await page.route('**/api/rounds/last', route => ++calls === 1
    ? route.abort('internetdisconnected')
    : route.fulfill({ json: { round: 'fixture-round', done: {
        practice: true, category: 'practice', categoryName: 'Practice', of: 10, right: 9,
        score: 0, missed: 1, recap: [], bestCombo: 5
      } } }));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page).toHaveURL(/#\/play$/);
  expect(await page.evaluate(() => sessionStorage.getItem('rt-round:fixture-player'))).toBe('fixture-round');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('.final .result-accuracy')).toHaveText('9 / 10 correct');
  await expect(page.locator('.final')).toContainText('Detailed outcomes are unavailable for this saved round.');
  expect(calls).toBe(2);
  expect(unexpected).toEqual([]);
});
