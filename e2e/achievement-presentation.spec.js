import {test,expect} from '@playwright/test';
import {installTeamFixture} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
const row=(id,name,group,extra={})=>({id,name,group,description:'A learning milestone for '+name,rarity:'bronze',points:5,earned:null,progress:2,need:5,available:true,...extra});
const earned=Array.from({length:7},(_,i)=>row('earned-'+i,'Earned '+i,'journey',{earned:Date.UTC(2026,11,i+1),retired:i===6,by:2}));
const milestone=row('milestone','Optional learning goal','learning',{by:0});
const unavailable=row('unavailable','Unavailable goal','duel',{available:false,by:1});
const data={points:35,earned:7,of:8,players:5,list:[...earned,milestone,unavailable],milestones:['milestone'],waiting:{duel:2}};
for(const mode of ['collaborative','friendly','competitive']){
 test('recent awards and optional goals first; complete catalog secondary — '+mode,async({page},info)=>{
  const unexpected=await installTeamFixture(page,mode);
  await page.route('**/api/achievements',route=>route.fulfill({json:mode==='competitive'?data:{...data,players:undefined,list:data.list.map(({by,...x})=>x)},headers:{'X-RootTrainer-Competition-Mode':mode}}));
  await page.goto('/#/achievements');
  await expect(page.getByRole('heading',{name:'Hall of Achievements'})).toBeVisible();
  await expect(page.locator('#award-recent')).toBeVisible();
  await expect(page.locator('#award-recent + .achs .ach')).toHaveCount(5);
  expect(await page.locator('#award-recent + .achs .ach').evaluateAll(rows=>rows.map(r=>r.dataset.achievementId))).toEqual(['earned-6','earned-5','earned-4','earned-3','earned-2']);
  await expect(page.locator('#award-milestones').locator('..')).toContainText('Optional learning goal');
  await expect(page.locator('.who,.pt,.award-wing')).toHaveCount(0);
  await expect(page.getByText('retired, yours to keep',{exact:false})).toBeVisible();
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:650});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1)).toBe(true);
   expect((await page.getByRole('button',{name:'Catalog',exact:true}).boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  if(mode==='collaborative'){await page.setViewportSize({width:320,height:650});await info.attach('award-overview-320',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});}
  await page.getByRole('button',{name:'See all earned achievements'}).click();
  await expect(page.locator('#award-earned + .achs .ach')).toHaveCount(7);
  await expect(page.getByRole('button',{name:'Earned',exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Catalog',exact:true}).click();
  await expect(page.locator('.award-wing[open]')).toHaveCount(0);
  await page.locator('[data-award-wing=duel] summary').click();
  await expect(page.getByText('Unavailable goal',{exact:true})).toBeVisible();
  await expect(page.getByText(/Not currently available to earn/)).toBeVisible();
  await page.locator('[data-award-wing=journey] summary').click();
  if(mode==='competitive')await expect(page.locator('.who').first()).toBeVisible();
  else await expect(page.locator('.who')).toHaveCount(0);
  await expect(page.locator('[data-achievement-id=earned-0]')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button',{name:'Overview',exact:true})).toHaveAttribute('aria-pressed','true');
  expect(unexpected).toEqual([]);
 });
}
test('empty or restricted overview has no pressure or invented milestone; retry works',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');let calls=0;
 await page.route('**/api/achievements',route=>++calls===1?route.abort():route.fulfill({json:{points:0,earned:0,of:1,list:[unavailable],milestones:[]}}));
 await page.goto('/#/achievements');await expect(page.getByRole('button',{name:'Try again'})).toBeVisible();
 await page.getByRole('button',{name:'Try again'}).click();
 await expect(page.getByText(/No achievements recorded yet/)).toBeVisible();
 await expect(page.getByText(/No suggested milestone right now/)).toBeVisible();
 await expect(page.locator('.ach')).toHaveCount(0);
 expect(unexpected).toEqual([]);
});
