import {test,expect} from '@playwright/test';
import {installTeamFixture} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
test('device haptic preference persists, accessible label and motion remain independent',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/auth/passkeys',r=>r.fulfill({json:{passkeys:[]}}));
 await page.goto('/#/account');
 expect(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
 const toggle=page.getByRole('checkbox',{name:'Haptic feedback'});
 await expect(toggle).toBeChecked();
 await toggle.uncheck();
 await expect(page.locator('#haptic-status')).toContainText('Preference saved');
 expect(await page.evaluate(()=>localStorage.getItem('roottrainer:haptics:v1'))).toBe('off');
 await page.reload();
 await expect(toggle).not.toBeChecked();
 expect(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
 await toggle.focus();await page.keyboard.press('Space');await expect(toggle).toBeChecked();
 await page.reload();await expect(toggle).toBeChecked();
 await page.emulateMedia({reducedMotion:'no-preference'});
 expect(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(false);
 await expect(toggle).toBeChecked();
 expect(unexpected).toEqual([]);
});
test('keyboard route, leaderboard tabs and modal focus restoration',async({page})=>{
 const unexpected=await installTeamFixture(page,'competitive');
 await page.route('**/api/auth/passkeys',r=>r.fulfill({json:{passkeys:[]}}));
 await page.route('**/api/auth/link',r=>r.fulfill({json:{ok:true,code:'A'.repeat(22),expires:Date.UTC(2026,11,5,20,5)}}));
 await page.goto('/#/leaderboard');
 const today=page.getByRole('tab',{name:'Today'}),week=page.getByRole('tab',{name:'Week'});
 await expect(today).toHaveAttribute('tabindex','0');
 await today.focus();await today.press('ArrowRight');
 await expect(week).toHaveAttribute('aria-selected','true');await expect(week).toBeFocused();
 await expect(today).toHaveAttribute('tabindex','-1');
 await expect(page.getByRole('tabpanel',{name:'Week'})).toBeVisible();
 await week.press('Home');await expect(today).toBeFocused();
 await today.press('End');await expect(page.getByRole('tab',{name:'Achievements'})).toBeFocused();
 await page.getByRole('banner').getByRole('link',{name:'Account',exact:true}).focus();
 await page.keyboard.press('Enter');
 await expect(page.getByRole('heading',{name:'Account',exact:true})).toBeFocused();
 const link=page.getByRole('button',{name:'Show sign-in code'});
 await link.focus();await link.press('Enter');
 const dialog=page.getByRole('dialog');
 await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Copy link'})).toBeFocused();
 await expect(page.locator('#app')).toHaveAttribute('inert','');
 await page.keyboard.press('Shift+Tab');await expect(dialog.getByRole('button',{name:'Done'})).toBeFocused();
 await page.keyboard.press('Tab');await expect(dialog.getByRole('button',{name:'Copy link'})).toBeFocused();
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(link).toBeFocused();
 expect(unexpected).toEqual([]);
});
test('relative text sizing and mobile targets on reference, account and progress',async({page},info)=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 await page.route('**/api/auth/passkeys',r=>r.fulfill({json:{passkeys:[]}}));
 await page.goto('/#/reference');
 await expect(page.locator('[data-copy-ref]').first()).toBeVisible();
 const baseline=await page.locator('main h1').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:700});
  for(const selector of ['[data-copy-ref]','[data-inspect-ref]','[data-favorite-ref]','.bottomnav a']){
   const box=await page.locator(selector).first().boundingBox();
   expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);
  }
 }
 await page.setViewportSize({width:390,height:700});
 await page.evaluate(()=>document.documentElement.style.fontSize='200%');
 expect(await page.locator('main h1').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(baseline*2,0);
 const reflow=async()=>{
  const result=await page.evaluate(()=>{
   const main=document.querySelector('main'),bounds=main.getBoundingClientRect();
   const offenders=[...main.querySelectorAll('*')].filter(el=>{
    const r=el.getBoundingClientRect();
    return r.width&&r.right>bounds.right+1&&!el.closest('pre,.code,.sr');
   }).slice(0,10).map(el=>({tag:el.tagName,id:el.id,className:String(el.className),right:Math.round(el.getBoundingClientRect().right)}));
   return {excess:main.scrollWidth-main.clientWidth,offenders};
  });
  expect(result.excess,JSON.stringify(result)).toBeLessThanOrEqual(1);
  return result.excess<=1;
 };
 expect(await reflow()).toBe(true);
 await page.goto('/#/account');
 await expect(page.getByRole('checkbox',{name:'Haptic feedback'})).toBeVisible();
 expect(await reflow()).toBe(true);
 await page.goto('/#/progress');await expect(page.locator('#personal-coverage')).toBeVisible();
 expect(await reflow()).toBe(true);
 await info.attach('progress-200-percent-text',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 expect(unexpected).toEqual([]);
});
test('answer keyboard shortcut is scoped, Enter on Quit opens dialog instead of submitting',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const round='a'.repeat(24);let answers=0;
 await page.route('**/api/rounds/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith('/open'))return route.fulfill({json:{round,category:'practice',practice:true,total:10,score:0}});
  if(path.endsWith('/next'))return route.fulfill({json:{round,score:0,question:{n:0,of:10,q:'Keyboard fixture',answers:['One','Two','Three','Four'],category:'linux-cli',practice:true}}});
  if(path.endsWith('/answer')){answers++;return route.fulfill({json:{error:'Unexpected submit'},status:400});}
  return route.fallback();
 });
 await page.goto('/#/play');
 await expect(page.locator('#qtext')).toBeFocused();
 await page.keyboard.press('2');await expect(page.locator('.ans').nth(1)).toHaveAttribute('aria-pressed','true');
 await page.locator('#quit').focus();await page.keyboard.press('3');
 await expect(page.locator('.ans').nth(1)).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('Enter');await expect(page.getByRole('dialog')).toBeVisible();
 expect(answers).toBe(0);
 await page.keyboard.press('Escape');await expect(page.locator('#quit')).toBeFocused();
 expect(unexpected).toEqual([]);
});
