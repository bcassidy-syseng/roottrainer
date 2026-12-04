import {test,expect} from '@playwright/test';
test('mobile join, quiz, resume and rankings',async({page})=>{const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await page.locator('[name=name]').fill('Test operator');await page.locator('[name=invite]').fill('test-invite-2026-only');await page.getByRole('button',{name:'Join & play'}).click();await expect(page.getByRole('heading',{name:'Save your recovery code'})).toBeVisible();await page.locator('#continue').click();await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();await page.locator('[data-topic=linux-cli]').click();await page.locator('[data-m=play]').click();await expect(page.locator('#qtext')).toBeVisible();const q=await page.locator('#qtext').textContent();await page.reload();await expect(page.locator('#qtext')).toHaveText(q);await page.locator('.ans').first().click();await page.locator('#check').click();await expect(page.locator('#next')).toBeVisible();await page.goto('/#/leaderboard');await page.locator('[data-tab=week]').click();await expect(page.getByText(/Only completed daily challenges count/)).toBeVisible();expect(errors).toEqual([]);});
test('invalid invite and unauthenticated requests do not grant access',async({page,request})=>{await page.goto('/');await page.locator('[name=name]').fill('Unknown');await page.locator('[name=invite]').fill('invalid');await page.getByRole('button',{name:'Join & play'}).click();await expect(page.locator('#login-error')).toHaveText('Invalid invite.');expect((await request.get('/api/me')).status()).toBe(401);});

test('recovery on a second device, rotation signs it out, and account deletion', async ({ page, browser }) => {
  page.on('dialog', d => d.accept());
  const name = 'Recover ' + Date.now().toString(36).slice(-5);
  await page.goto('/');
  await page.locator('[name=name]').fill(name);
  await page.locator('[name=invite]').fill('test-invite-2026-only');
  await page.getByRole('button', { name: 'Join & play' }).click();
  const code = (await page.locator('#recovery-code').textContent()).trim();
  expect(code).toMatch(/^[a-f0-9]{8}(-[a-f0-9]{8}){7}$/);
  await page.locator('#continue').click();
  await expect(page.locator('[data-topic=linux-cli]')).toBeVisible();

  const other = await browser.newContext();
  const phone = await other.newPage();
  await phone.goto('/');
  await phone.getByText('Already have an account?').click();
  await phone.locator('[name=recovery]').fill(code);
  await phone.getByRole('button', { name: 'Recover account' }).click();
  await expect(phone.locator('[data-topic=linux-cli]')).toBeVisible();

  await page.goto('/#/account');
  await page.getByRole('button', { name: 'New recovery code' }).click();
  await expect(page.getByRole('heading', { name: 'Your new recovery code' })).toBeVisible();
  const fresh = (await page.locator('#recovery-code').textContent()).trim();
  expect(fresh).not.toBe(code);
  await page.locator('#continue').click();
  await phone.reload();
  await expect(phone.getByRole('button', { name: 'Join & play' })).toBeVisible();
  await other.close();

  await page.locator('#confirm-name').fill(name);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('button', { name: 'Join & play' })).toBeVisible();
  expect((await page.request.get('/api/me')).status()).toBe(401);
});
