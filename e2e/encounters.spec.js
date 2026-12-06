import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
for(const mode of ['collaborative','friendly','competitive'])test(mode+': cooperative boss and inline JRPG dialogue',async({page})=>{
 const unexpected=await installTeamFixture(page,mode);
 let hp=600,mine=120;
 const base=teamResponses(mode)['/api/boards'];
 await page.route('**/api/boards',route=>route.fulfill({json:{...base,encounter:{enabled:true,week:'2026-12-07',nextWeek:'2026-12-14',monster:'kernel-golem',maxHp:1000,hp,yourDamage:mine,status:hp===0?'defeated':'active',history:[{week:'2026-11-30',monster:'packet-wraith',maxHp:800,hp:0,status:'defeated'}]}}}));
 // Explicitly emulate motion preferences rather than rely on project/device defaults.
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto('/#/leaderboard');
 const card=page.locator('.encounter-card'),dialog=card.locator('.encounter-dialog');
 await expect(card.getByRole('heading',{name:'Weekly Encounter'})).toBeVisible();
 await expect(dialog).toBeVisible();await expect(dialog).toContainText('The Kernel Golem');await expect(dialog).toContainText('cracks');
 await expect(card.getByRole('progressbar',{name:'Monster health'})).toHaveAttribute('aria-valuenow','600');
 await expect(card).toContainText('Your damage');await expect(card).toContainText('120');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect(card.locator('.encounter-sprite')).toHaveCSS('animation-name','encounter-idle');
 await page.emulateMedia({reducedMotion:'reduce'});
 expect(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
 await expect(card.locator('.encounter-sprite')).toHaveCSS('animation-name','none');
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  const layout=await card.evaluate(el=>({fits:el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,dialogAfter:el.querySelector('.encounter-dialog').getBoundingClientRect().top>=el.querySelector('.encounter-arena').getBoundingClientRect().bottom,animation:getComputedStyle(el.querySelector('.encounter-sprite')).animationName}));
  expect(layout).toEqual({fits:true,dialogAfter:true,animation:'none'});
 }
 await card.locator('.encounter-history summary').click();await expect(card.locator('.encounter-history')).toContainText('The Packet Wraith');await expect(card.locator('.encounter-history')).toContainText('Defeated');
 hp=0;mine=300;await page.reload();
 await expect(card.locator('.encounter-sprite')).toHaveClass(/encounter-defeated/);await expect(card.locator('.encounter-sprite')).toHaveCSS('animation-name','none');await expect(dialog).toContainText('You worked as one');await expect(card).toContainText('trophy');
 expect(unexpected).toEqual([]);
});
test('off by default; existing board unchanged',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');await page.goto('/#/leaderboard');
 await expect(page.getByRole('heading',{name:'Team Progress'})).toBeVisible();
 await expect(page.locator('.encounter-card')).toHaveCount(0);expect(unexpected).toEqual([]);
});
