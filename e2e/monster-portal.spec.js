import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
import {MONSTER_CATALOG,monsterSettings} from '../src/monster-catalog.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
test('developer portal is discoverable, renders eleven original images, and saves a team-specific queued boss',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const account={...teamResponses('collaborative')['/api/auth/me'],developer:true};
 let granted=true,team={id:account.team,name:'Example team',enabled:false,settings:monsterSettings(),current:null},posts=0;
 await page.route('**/api/auth/me',route=>route.fulfill({json:{...account,developer:granted}}));
 await page.route('**/api/teams/monsters',route=>{
  if(!granted)return route.fulfill({status:403,json:{error:'Not allowed.'}});
  if(route.request().method()==='POST'){
   const body=route.request().postDataJSON();posts++;
   expect(body.team).toBe(account.team);
   expect(body.settings.nextMonster).toBe('purrminator');
   expect(body.settings.fixedHp).toBe(550);
   team={...team,enabled:body.enabled,settings:body.settings};
   return route.fulfill({json:{ok:true,encounters:body.enabled,settings:body.settings}});
  }
  return route.fulfill({json:{ok:true,teams:[team],catalog:MONSTER_CATALOG}});
 });
 await page.goto('/#/leaderboard');
 await page.getByRole('link',{name:/Monster Portal/}).click();
 await expect(page.getByRole('heading',{name:'Monster Portal',exact:true})).toBeVisible();
 await expect(page.locator('.monster-library-card')).toHaveCount(11);
 const cat=page.locator('.monster-library-card').filter({has:page.getByRole('heading',{name:'The Purrminator',exact:true})});
 await cat.scrollIntoViewIfNeeded();await expect.poll(()=>cat.locator('img').evaluate(el=>el.naturalWidth)).toBeGreaterThan(100);
 await cat.getByRole('button',{name:'Preview dialogue'}).click();
 await page.locator('#monster-preview-state').selectOption('3');
 await expect(page.locator('#monster-preview .encounter-dialog')).toContainText('taking a nap');
 await expect(page.locator('#monster-preview img')).toHaveAttribute('src','/assets/monsters/purrminator.webp');
 await page.locator('#close-monster-preview').click();
 await page.locator('#monster-next').selectOption('purrminator');
 await page.locator('#monster-hp-mode').selectOption('fixed');
 await page.locator('#monster-fixed-hp').fill('550');
 await page.locator('#monster-enabled').check();
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('#save-monster-settings').click();
 await expect(page.locator('#monster-portal-status')).toHaveText('Monster settings saved.');
 await expect(page.locator('#monster-next')).toHaveValue('purrminator');
 await expect(page.locator('#monster-enabled')).toBeChecked();expect(posts).toBe(1);
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1)).toBe(true);
 }
 granted=false;
 await page.locator('#save-monster-settings').click();
 await expect(page.getByRole('heading',{name:'Administration unavailable'})).toBeVisible();await expect(page.locator('.monster-library-card,#monster-settings-form')).toHaveCount(0);
 expect(unexpected).toEqual([]);
});
test('ordinary member cannot open portal but can see the cute cat encounter',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 await page.route('**/api/teams/monsters',route=>route.fulfill({status:403,json:{error:'Not allowed.'}}));
 await page.goto('/#/account/monsters');
 await expect(page.getByRole('heading',{name:'Administration unavailable'})).toBeVisible();
 await expect(page.locator('#monster-settings-form,.monster-library-card')).toHaveCount(0);
 await page.route('**/api/boards',route=>route.fulfill({json:{...teamResponses('collaborative')['/api/boards'],encounter:{enabled:true,week:'2026-12-07',nextWeek:'2026-12-14',monster:'purrminator',generation:1,maxHp:500,hp:0,status:'defeated',yourDamage:50,history:[]}}}));
 await page.goto('/#/leaderboard');
 await expect(page.locator('.encounter-card .encounter-dialog')).toContainText('The Purrminator');
 await expect(page.locator('.encounter-card')).toContainText('Nap achieved');
 await expect(page.locator('.encounter-card img')).toHaveClass(/encounter-cat/);
 await expect(page.locator('.encounter-card img')).toHaveCSS('opacity','1');
 await expect.poll(()=>page.locator('.encounter-card img').evaluate(el=>el.naturalWidth)).toBeGreaterThan(100);
 await expect(page.getByRole('link',{name:/Monster Portal/})).toHaveCount(0);
 expect(unexpected).toEqual([]);
});
