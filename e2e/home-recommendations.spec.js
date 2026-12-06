import { test, expect } from '@playwright/test';
import { installTeamFixture, teamResponses } from './fixtures/team-modes.js';
test.use({ serviceWorkers:'block', reducedMotion:'reduce' });
async function home(page, change, mode='collaborative') {
  const unexpected=await installTeamFixture(page,mode);
  const responses=teamResponses(mode);
  change(responses);
  const requests=[];
  await page.route('**/api/**',async route=>{
    const req=route.request(), path=new URL(req.url()).pathname;
    requests.push(req.method()+' '+path);
    if (req.method()==='GET' && Object.hasOwn(responses,path)) return route.fulfill({json:responses[path],headers:{'X-RootTrainer-Competition-Mode':mode}});
    return route.fallback();
  });
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Your learning',exact:true})).toBeVisible();
  return {unexpected,requests};
}
function features(r, overrides) {
  const flags={...r['/api/categories'].features,...overrides};
  r['/api/categories'].features=flags;r['/api/auth/me'].features=flags;
}
for(const mode of ['collaborative','friendly','competitive']) {
  test(mode+' Home prioritizes an open round over misses; secondary actions stay accessible',async({page})=>{
    const {unexpected,requests}=await home(page,r=>{r['/api/me'].open='fixture-round';r['/api/me'].daily.played=false;r['/api/me'].daily.done=false;},mode);
    await expect(page.locator('[data-next-step]')).toHaveCount(1);
    await expect(page.locator('[data-next-step=resume] a')).toHaveAttribute('href','#/play');
    await expect(page.locator('#misses')).toBeVisible();
    await expect(page.locator('[data-next-step=resume] #misses')).toHaveCount(0);
    await expect(page.locator('.home-review-tools #misses')).toBeVisible();
    await expect(page.locator('.home-reference')).toHaveAttribute('href','#/reference');
    await expect(page.locator('[data-cat=daily]')).toBeVisible();
    expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);
    expect(requests.filter(x=>x.startsWith('GET ')).sort()).toEqual(['GET /api/auth/me','GET /api/categories','GET /api/me'].sort());
    expect(unexpected).toEqual([]);
  });
}
test('in-progress daily remains in the priority stack with a single resume link',async({page})=>{
  const {unexpected}=await home(page,r=>{r['/api/me'].open='daily-round';r['/api/me'].daily.done=false;});
  await expect(page.locator('[data-next-step]')).toHaveCount(1);
  await expect(page.locator('[data-next-step=daily] .daily')).toHaveCount(1);
  await expect(page.locator('main a[href="#/play"]')).toHaveCount(1);
  await expect(page.locator('.daily')).toHaveCount(1);
  await expect(page.locator('#misses')).toBeVisible();
  expect(unexpected).toEqual([]);
});
test('missed practice starts the existing practice route only on explicit tap',async({page})=>{
  const {unexpected,requests}=await home(page,()=>{});
  await expect(page.locator('.home-review-tools #misses')).toBeVisible();
  const writes=[];
  await page.route('**/api/rounds',route=>{
    writes.push(route.request().postDataJSON());
    return route.fulfill({status:201,json:{round:'fixture-round',practice:true,total:10,question:{n:0,of:10,q:'Review a missed question',answers:['A','B','C','D'],category:'linux-cli',practice:true,combo:0}}});
  });
  expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);
  await page.locator('#misses').click();
  await expect(page.locator('#qtext')).toHaveText('Review a missed question');
  expect(writes).toEqual([{category:'practice',from:'missed',tier:'all'}]);
  expect(unexpected).toEqual([]);
});
test('partly explored topic wins over untouched topics without starting a round',async({page})=>{
  const {unexpected,requests}=await home(page,r=>{r['/api/me'].missed=0;});
  await expect(page.locator('[data-next-step=topic]')).toContainText('Continue Linux Command Line');
  await page.locator('[data-next-topic=linux-cli]').click();
  await expect(page.getByRole('heading',{name:'Linux Command Line',exact:true})).toBeVisible();
  expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);
  expect(unexpected).toEqual([]);
});
test('fresh account suggests one eligible topic; disabled practice and daily never advertised',async({page})=>{
  const {unexpected}=await home(page,r=>{
    r['/api/me'].coverage={};r['/api/me'].missed=5;features(r,{practice:false,daily:false,reference:false});
  });
  await expect(page.locator('[data-next-step=topic]')).toContainText('Explore Linux Command Line');
  await expect(page.locator('#misses,.daily,.ref-entry')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('no eligible learning feature means no recommendation, while permitted reference stays direct',async({page})=>{
  const {unexpected}=await home(page,r=>features(r,{quiz:false,practice:false,lessons:false,daily:false,duels:false}));
  await expect(page.locator('[data-next-step]')).toHaveCount(0);
  await expect(page.locator('.home-reference')).toHaveAttribute('href','#/reference');
  await expect(page.locator('.daily,.duelcard,#misses')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('all topic coverage complete leaves recommendations quiet',async({page})=>{
  const {unexpected}=await home(page,r=>{
    r['/api/me'].missed=0;
    r['/api/me'].coverage=Object.fromEntries(r['/api/categories'].categories.map(c=>[c.id,{seen:c.count,of:c.count}]));
  });
  await expect(page.locator('[data-next-step]')).toHaveCount(0);
  await expect(page.locator('.daily')).toBeVisible();
  await expect(page.locator('.home-reference')).toBeVisible();
  expect(unexpected).toEqual([]);
});

test('Daily Challenge starts directly even when missed practice is recommended',async({page})=>{
  const {unexpected}=await home(page,r=>{r['/api/me'].daily.played=false;r['/api/me'].daily.done=false;});
  await expect(page.locator('[data-next-step=missed]')).toBeVisible();
  const writes=[];
  await page.route('**/api/rounds',route=>{
    writes.push(route.request().postDataJSON());
    return route.fulfill({status:201,json:{round:'daily-round',total:10,question:{n:0,of:10,q:'Daily fixture question',answers:['A','B','C','D'],category:'linux-cli',daily:true,seconds:30,combo:0}}});
  });
  await page.getByRole('button',{name:'Start today’s challenge'}).click();
  await expect(page.locator('#qtext')).toHaveText('Daily fixture question');
  expect(writes).toEqual([{category:'daily'}]);
  expect(unexpected).toEqual([]);
});
test('enabled but unavailable Daily Challenge is explained without a dead start button',async({page})=>{
  const {unexpected}=await home(page,r=>{r['/api/me'].daily.ready=false;});
  await expect(page.getByRole('region',{name:'Daily challenge'})).toContainText('Not available yet');
  await expect(page.locator('[data-cat=daily]')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});

test('both review actions are below the topic library, without duplicating active daily or round actions',async({page})=>{
 const {unexpected,requests}=await home(page,r=>{r['/api/me'].retention={due:3,tracked:8,resume:null};});
 const ordered=await page.locator('main').evaluate(main=>['.home-summary','.home-reference','.home-daily','.home-leaderboard','.home-achievements','.topic-browser','#misses','.home-retention','.duelcard'].map(selector=>{const node=main.querySelector(selector);return node?node.getBoundingClientRect().top:null;}).filter(x=>x!==null));
 expect(ordered).toEqual([...ordered].sort((a,b)=>a-b));
 await expect(page.locator('.home-review-tools #misses')).toHaveCount(1);
 await expect(page.locator('.home-review-tools .home-retention')).toContainText('3 questions ready · check what you remember');
 await expect(page.locator('.home-retention .home-emoji')).toHaveText('🧠');
 expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);
 expect(unexpected).toEqual([]);
});
