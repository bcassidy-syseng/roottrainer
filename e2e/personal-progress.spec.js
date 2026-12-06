import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses,otherPlayer} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
for(const mode of ['collaborative','friendly','competitive']){
 test('private personal progress and unchanged bottom navigation — '+mode,async({page},info)=>{
  const unexpected=await installTeamFixture(page,mode);
  const data=teamResponses(mode)['/api/progress'];
  data.achievements={count:1,recent:[{id:'earned-fixture',name:'Synthetic earned award',description:'An earned milestone',earned:Date.UTC(2026,11,4),retired:true}]};
  data.prestige={total:2,ranks:[{id:'linux-cli',name:'Linux Command Line',rank:2}]};
  await page.route('**/api/progress',route=>route.fulfill({json:data,headers:{'X-RootTrainer-Competition-Mode':mode}}));
  await page.goto('/#/');
  const nav=await page.locator('.bottomnav a').evaluateAll(nodes=>nodes.map(n=>[n.getAttribute('href'),n.textContent]));
  await page.getByRole('link',{name:/Your personal progress — open dashboard/}).click();
  await expect(page.getByRole('heading',{name:'My progress'})).toBeVisible();
  await expect(page.locator('#personal-coverage')).toBeVisible();
  await expect(page.locator('.personal-panel').filter({has:page.locator('#personal-coverage')})).toContainText('20 / 50');
  await expect(page.locator('.personal-panel').filter({has:page.locator('#personal-recall')})).toContainText('Recalled when due');
  await expect(page.locator('.personal-panel').filter({has:page.locator('#personal-lessons')})).toContainText('2 / 24');
  await expect(page.getByText('Synthetic earned award')).toBeVisible();
  await expect(page.getByText(/Retired, yours to keep/)).toBeVisible();
  await expect(page.locator('#personal-prestige')).toBeVisible();
  await expect(page.locator('.personal-prestige')).toContainText('Prestige 2');
  await expect(page.locator('.personal-score')).not.toHaveAttribute('open','');
  await page.locator('.personal-score summary').click();
  await expect(page.locator('.personal-score')).toContainText('3,450');
  await expect(page.locator('.personal-score')).toContainText('80%');
  await page.locator('.personal-topics summary').click();
  await expect(page.locator('.personal-topics a')).toHaveAttribute('href','#/topic/linux-cli');
  await expect(page.getByRole('link',{name:/Open knowledge review/})).toHaveAttribute('href','#/retention');
  await expect(page.locator('main')).not.toContainText(otherPlayer);
  expect(await page.locator('.bottomnav a').evaluateAll(nodes=>nodes.map(n=>[n.getAttribute('href'),n.textContent]))).toEqual(nav);
  for(const width of [320,360,390,412,768,1280]){
   await page.setViewportSize({width,height:650});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1)).toBe(true);
  }
  if(mode==='collaborative'){
   await page.setViewportSize({width:320,height:650});
   await info.attach('personal-progress-320',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
  }
  await page.reload();
  await expect(page.getByText('Synthetic earned award')).toBeVisible();
  expect(unexpected).toEqual([]);
 });
}
test('empty and feature-restricted progress remains private, historical and navigable',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const data=teamResponses('collaborative')['/api/progress'];
 data.features={quiz:false,practice:false,lessons:false,reference:true,daily:false,duels:false};
 delete data.retention;delete data.lessons;
 data.scored={rounds:0,answered:0,correct:0,points:0};
 data.coverage={of:50,seen:0,right:0,first:0,topics:[{id:'linux-cli',name:'Linux Command Line',of:50,seen:0,right:0,first:0}]};
 await page.route('**/api/progress',route=>route.fulfill({json:data}));
 await page.goto('/#/progress');
 await expect(page.getByRole('heading',{name:'My progress'})).toBeVisible();
 await expect(page.getByText('No recorded awards yet. Explore at your own pace.')).toBeVisible();
 await expect(page.locator('#personal-prestige,#personal-recall,#personal-lessons')).toHaveCount(0);
 await page.locator('.personal-topics summary').click();
 await expect(page.locator('.personal-topics a')).toHaveCount(0);
 await page.locator('.personal-score summary').click();
 await expect(page.locator('.personal-score')).toContainText('—');
 await expect(page.locator('.bottomnav a[href="#/duels"]')).toHaveCount(0);
 expect(unexpected).toEqual([]);
});
test('failed dashboard read offers retry rather than invented progress',async({page})=>{
 const unexpected=await installTeamFixture(page,'friendly');
 const data=teamResponses('friendly')['/api/progress'];
 let calls=0;
 await page.route('**/api/progress',route=>++calls===1?route.abort():route.fulfill({json:data}));
 await page.goto('/#/progress');
 await expect(page.getByRole('button',{name:'Try again'})).toBeVisible();
 await expect(page.locator('.personal-panel')).toHaveCount(0);
 await page.getByRole('button',{name:'Try again'}).click();
 await expect(page.locator('#personal-coverage')).toBeVisible();
 expect(calls).toBe(2);expect(unexpected).toEqual([]);
});
