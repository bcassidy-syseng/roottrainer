import {test,expect} from '@playwright/test';
import {installTeamFixture} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block'});
test('keyboard bypass reaches main without changing route; page titles identify views',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 await page.route('**/api/auth/passkeys',r=>r.fulfill({json:{passkeys:[]}}));
 await page.goto('/#/reference');
 await expect(page.getByRole('heading',{name:'Quick Reference',exact:true})).toBeVisible();
 await expect(page).toHaveTitle('Quick Reference · RootTrainer');
 const skip=page.getByRole('button',{name:'Skip to main content'});
 await skip.focus();await expect(skip).toBeFocused();
 await skip.press('Enter');
 await expect(page.locator('main')).toBeFocused();
 expect(new URL(page.url()).hash).toBe('#/reference');
 await page.keyboard.press('Tab');
 expect(await page.evaluate(()=>document.querySelector('main').contains(document.activeElement))).toBe(true);
 await page.goto('/#/account');
 await expect(page).toHaveTitle('Account · RootTrainer');
 await expect(page.locator('#app-announcement')).toHaveAttribute('aria-live','polite');
 expect(unexpected).toEqual([]);
});
test('keyboard selection remains discernible in forced colors',async({page})=>{
 await installTeamFixture(page,'collaborative');
 await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
 await page.goto('/#/');
 const current=page.locator('.bottomnav a[aria-current=page]');
 await expect(current).toBeVisible();
 expect(await current.evaluate(el=>parseFloat(getComputedStyle(el).borderTopWidth))).toBeGreaterThanOrEqual(2);
 await current.focus();
 expect(await current.evaluate(el=>getComputedStyle(el).outlineStyle)).not.toBe('none');
});
test('public policy pages reflow with enlarged text and have accessible landmarks',async({page})=>{
 for(const path of ['/legal.html','/credits.html','/security.html','/offline.html']){
  await page.setViewportSize({width:320,height:700});
  await page.goto(path);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
  await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),path).toBeLessThanOrEqual(1);
  const link=page.getByRole('main').getByRole('link').first();
  await link.focus();
  expect(await link.evaluate(el=>getComputedStyle(el).outlineStyle),path).not.toBe('none');
 }
});
