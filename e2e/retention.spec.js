import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
const summary={tracked:12,due:3,recalled:5,stable:2,nextDue:Date.UTC(2026,11,7),resume:null,topics:{'ssh-troubleshooting':3}};
test('private review queue, narrow layout, explicit start and resume',async({page},info)=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const me=teamResponses('collaborative')['/api/me'];me.retention=summary;
 let started=0,phase=0;
 await page.route('**/api/me',route=>route.fulfill({json:me}));
 await page.route('**/api/retention',route=>route.fulfill({json:{...summary,...(phase?{resume:{answered:1,total:3}}:{})}}));
 const q={n:0,of:3,category:'ssh-troubleshooting',categoryName:'SSH Troubleshooting',q:'Which diagnostic command shows connection stages?',answers:['ssh -v','ssh -q','ssh -N','ssh -T'],retention:true,practice:true,tier:'all',combo:0};
 await page.route('**/api/rounds',route=>{
   started++;
   expect(route.request().postDataJSON()).toEqual({category:'practice',from:'retention',tier:'all'});
   phase=1;
   return route.fulfill({status:201,json:{round:'a'.repeat(24),category:'practice',from:'retention',practice:true,total:3,question:q}});
 });
 await page.route('**/api/rounds/open',route=>route.fulfill({json:{round:'a'.repeat(24),category:'practice',from:'retention',practice:true,total:3,score:0,n:1}}));
 await page.route('**/api/rounds/*/next',route=>route.fulfill({json:{round:'a'.repeat(24),score:0,question:{...q,n:1,q:'Resumed knowledge question'}}}));
 await page.goto('/#/');
 await page.getByRole('link',{name:/Knowledge review/}).click();
 await expect(page.locator('.retention-due')).toContainText('3 questions ready');
 await expect(page.locator('.retention-stats')).toContainText('Recalled after an interval');
 expect(started).toBe(0);
 for(const width of [320,360,390,412,768,1280]){
   await page.setViewportSize({width,height:650});
   const layout=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1||document.querySelector('main').scrollWidth>document.querySelector('main').clientWidth+1,button:document.querySelector('#start-retention').getBoundingClientRect().height>=44}));
   expect(layout).toEqual({overflow:false,button:true});
 }
 await page.setViewportSize({width:320,height:650});
 await info.attach('knowledge-review-320',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 await page.getByRole('button',{name:'Start knowledge review'}).click();
 await expect(page.locator('#qtext')).toHaveText(q.q);
 await expect(page.locator('.qmeta')).toContainText('Knowledge review');
 await expect(page.locator('#timer')).toHaveCount(0);
 await page.goto('/#/retention');
 await expect(page.getByRole('link',{name:'Resume knowledge review'})).toBeVisible();
 await page.getByRole('link',{name:'Resume knowledge review'}).click();
 await expect(page.locator('#qtext')).toHaveText('Resumed knowledge question');
 expect(started).toBe(1);expect(unexpected).toEqual([]);
});
test('empty and disabled queues never start a review',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 await page.route('**/api/retention',route=>route.fulfill({json:{tracked:0,due:0,recalled:0,stable:0,nextDue:null,resume:null,topics:{}}}));
 await page.goto('/#/retention');
 await expect(page.getByText(/Answer questions in a normal round/)).toBeVisible();
 await expect(page.locator('#start-retention')).toHaveCount(0);
 const account=teamResponses('collaborative')['/api/auth/me'];account.features={...account.features,practice:false};
 await page.route('**/api/auth/me',route=>route.fulfill({json:account}));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Not available'})).toBeVisible();
 expect(unexpected).toEqual([]);
});
