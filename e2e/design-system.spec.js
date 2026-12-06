import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
test('canonical palette, shared navigation SVGs and view selections preserve effective appearance',async({page})=>{
 const unexpected=await installTeamFixture(page,'competitive');
 await page.route('**/api/achievements',route=>route.fulfill({json:{list:[],points:0,earned:0,of:0,milestones:[],waiting:{}}}));
 await page.goto('/#/leaderboard');
 await expect(page.getByRole('tab',{name:'Today'})).toHaveAttribute('aria-selected','true');
 await expect(page.locator('.bottomnav a[aria-current=page]')).toHaveAttribute('href','#/leaderboard');
 const links=await page.locator('.bottomnav a').evaluateAll(nodes=>nodes.map(n=>({href:n.getAttribute('href'),svg:n.querySelector('svg')?.getAttribute('aria-hidden'),focusable:n.querySelector('svg')?.getAttribute('focusable')})));
 expect(links.map(l=>l.href)).toEqual(['#/','#/leaderboard','#/duels','#/reference','#/playbooks']);
 expect(links.every(l=>l.svg==='true'&&l.focusable==='false')).toBe(true);
 const style=await page.evaluate(()=>{
  const root=getComputedStyle(document.documentElement);
  return {bg:getComputedStyle(document.body).backgroundColor,green:root.getPropertyValue('--rt-green').trim(),nav:getComputedStyle(document.querySelector('.bottomnav')).backgroundColor,legacy:root.getPropertyValue('--cb-line-hi').trim()};
 });
 expect(style).toEqual({bg:'rgb(16, 22, 25)',green:'#60dca0',nav:'rgb(23, 35, 31)',legacy:'#52705f'});
 await page.getByRole('tab',{name:'Week'}).click();
 await expect(page.getByRole('tab',{name:'Week'})).toHaveAttribute('aria-selected','true');
 await expect(page.locator('.bottomnav a[href="#/achievements"]')).toHaveCount(0);
 await page.locator('.bottomnav a[href="#/"]').click();
 await page.locator('.home-achievements a[href="#/achievements"]').click();
 await expect(page.getByRole('button',{name:'Overview',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-ui-state=empty]').first()).toContainText('No achievements recorded yet');
 await page.getByRole('button',{name:'Catalog',exact:true}).click();
 await expect(page.getByRole('button',{name:'Catalog',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.locator('.bottomnav a[href="#/"]').click();
 await page.getByRole('navigation',{name:'Game navigation'}).getByRole('link',{name:'Quick Reference',exact:true}).click();
 await expect(page.locator('.bottomnav a[aria-current=page]')).toHaveAttribute('href','#/reference');
 const copy=page.locator('[data-copy-ref]').first(),inspect=page.locator('[data-inspect-ref]').first();
 await expect(copy).toBeVisible();
 await expect(copy).toHaveAttribute('aria-label',/^Copy .+ command$/);
 await expect(copy.locator('svg')).toHaveAttribute('aria-hidden','true');
 await expect(inspect).toHaveAttribute('aria-expanded','false');
 await inspect.click();await expect(inspect).toHaveAttribute('aria-expanded','true');
 await page.getByRole('searchbox').fill('no-such-command-fixture');
 await expect(page.locator('[data-ui-state=empty]')).toContainText('No matching commands');
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:700});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1)).toBe(true);
 }
 expect(unexpected).toEqual([]);
});
test('loading, error, retry and empty are distinct states',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 let count=0,release,entered;
 const gate=new Promise(r=>release=r),seen=new Promise(r=>entered=r);
 const response=teamResponses('collaborative')['/api/progress'];
 await page.route('**/api/progress',async route=>{
  if(++count===1){entered();await gate;return route.fulfill({status:503,json:{error:'Fixture temporarily unavailable'}});}
  return route.fulfill({json:response});
 });
 await page.goto('/#/progress');
 try{
  await seen;
  await expect(page.locator('[data-ui-state=loading]')).toHaveAttribute('role','status');
  await expect(page.locator('[data-ui-state=empty]')).toHaveCount(0);
 }finally{release();}
 await expect(page.locator('[data-ui-state=error]')).toHaveAttribute('role','alert');
 await expect(page.locator('[data-ui-state=error]')).toContainText('Fixture temporarily unavailable');
 await expect(page.locator('[data-ui-state=empty]')).toHaveCount(0);
 await page.getByRole('button',{name:'Try again'}).click();
 await expect(page.locator('#personal-coverage')).toBeVisible();
 await expect(page.locator('[data-ui-state=error]')).toHaveCount(0);
 await expect(page.locator('[data-ui-state=empty]')).toContainText('No recorded awards yet');
 expect(count).toBe(2);expect(unexpected).toEqual([]);
});
