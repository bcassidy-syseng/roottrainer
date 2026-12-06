import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
const round='a'.repeat(24);
const code='  command: '+ 'very-long-identifier-'.repeat(10)+'\n  # <original>';
const rows=[
  {id:'ssh-1',q:'Incorrect only',answer:'Correct one',picked:'Wrong one',correct:false,code,version:'Original Ubuntu 24.04 LTS',explain:'Check the connection stage first.'},
  {id:'ssh-2',q:'Correct but uncertain',answer:'Correct two',picked:'Correct two',correct:true,guess:true,explain:'Collect evidence.'},
  {id:'ssh-3',q:'Incorrect and uncertain',answer:'Correct three',picked:'Wrong three',correct:false,guess:true,source:'https://example.com/docs'},
  {id:'ssh-4',q:'Correct without uncertainty',answer:'Correct four',picked:'Correct four',correct:true}
];
const done={of:4,right:2,score:250,bestCombo:1,category:'ssh-troubleshooting',categoryName:'SSH Troubleshooting',recap:rows,reviewRound:round,achievements:[]};
const q={n:3,of:4,category:'ssh-troubleshooting',categoryName:'SSH Troubleshooting',q:'Final question',answers:['Correct four','Wrong A','Wrong B','Wrong C'],combo:0,seconds:30,left:30000};
for(const mode of ['collaborative','friendly','competitive']){
 test('learning-first results and independent filters — '+mode,async({page},info)=>{
  const unexpected=await installTeamFixture(page,mode);
  const starts=[];
  await page.route('**/api/rounds/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/open'))return route.fulfill({json:{round,category:done.category,total:4,score:100,n:3}});
    if(path.endsWith('/next'))return route.fulfill({json:{round,score:100,question:q}});
    if(path.endsWith('/answer'))return route.fulfill({json:{n:3,id:'ssh-4',correct:true,right:0,points:150,score:250,combo:1,done,explain:'Correct.'}});
    if(path.endsWith('/last'))return route.fulfill({json:{round,at:1,done}});
    return route.fallback();
  });
  await page.route('**/api/rounds',route=>{
    starts.push(route.request().postDataJSON());
    return route.fulfill({status:201,json:{round:'b'.repeat(24),category:'practice',practice:true,total:3,question:{...q,n:0,of:3,practice:true,tier:'all',seconds:null,q:'Targeted practice question'}}});
  });
  await page.goto('/#/play');
  await expect(page.locator('#qtext')).toHaveText('Final question');
  await page.locator('.ans').first().click();
  await page.locator('#check').click();
  await page.getByRole('button',{name:'See results'}).click();
  await expect(page.getByRole('heading',{name:'Round complete'})).toBeVisible();
  await expect(page.locator('.result-accuracy')).toContainText('2 / 4');
  await expect(page.locator('.learning-counts')).toHaveText(/2Incorrect2Marked not sure/);
  await expect(page.locator('.result-details')).not.toHaveAttribute('open','');
  await expect(page.locator('.result-details summary')).toContainText('250 points');
  await page.locator('.result-details summary').click();
  await expect(page.locator('.result-details dd').first()).toHaveText('250');
  await expect(page.getByRole('button',{name:'Practice these questions'})).toBeVisible();
  await page.getByRole('link',{name:'Review answers'}).click();
  await expect(page.locator('#review-count')).toHaveText('Showing 4 of 4 saved answers');
  const visible=page.locator('.rv li:visible');
  await expect(visible).toHaveCount(4);
  await expect(page.locator('.review-version')).toHaveText('Original version: Original Ubuntu 24.04 LTS');
  expect(await page.locator('.rv .code code').textContent()).toBe(code);
  await page.getByRole('button',{name:'Incorrect (2)'}).click();
  await expect(visible).toHaveCount(2);await expect(visible.nth(0)).toContainText('Incorrect only');await expect(visible.nth(1)).toContainText('Incorrect and uncertain');
  await page.getByRole('button',{name:'Not sure (2)'}).click();
  await expect(visible).toHaveCount(2);await expect(visible.nth(0)).toContainText('Correct but uncertain');await expect(visible.nth(1)).toContainText('Incorrect and uncertain');
  await expect(page.getByRole('button',{name:'Not sure (2)'})).toHaveAttribute('aria-pressed','true');
  await visible.nth(0).getByRole('button',{name:/Report/}).click();
  await expect(page.getByRole('dialog')).toContainText('Correct but uncertain');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('button',{name:'All (4)'}).click();
  for(const width of [320,360,390,412,768,1280]){
    await page.setViewportSize({width,height:650});
    const layout=await page.evaluate(()=>{
      const pre=document.querySelector('.rv .code'),main=document.querySelector('main');
      return {overflow:document.documentElement.scrollWidth>innerWidth+1||main.scrollWidth>main.clientWidth+1,local:pre.scrollWidth>pre.clientWidth,targets:[...document.querySelectorAll('[data-review-filter],#practice-review')].every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44;})};
    });
    expect(layout).toEqual({overflow:false,local:true,targets:true});
  }
  await page.setViewportSize({width:320,height:650});
  if(mode==='collaborative')await info.attach('review-320',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
  await page.reload();
  await expect(page.locator('#review-count')).toHaveText('Showing 4 of 4 saved answers');
  expect(starts).toEqual([]);
  await page.getByRole('button',{name:'Practice these questions'}).click();
  await expect(page.locator('#qtext')).toHaveText('Targeted practice question');
  expect(starts).toEqual([{category:'practice',from:'review',tier:'all',reviewRound:round}]);
  expect(unexpected).toEqual([]);
 });
}
test('practice-disabled review and empty filters stay navigable',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const me=teamResponses('collaborative')['/api/auth/me'];me.features={...me.features,practice:false};
 await page.route('**/api/auth/me',route=>route.fulfill({json:me}));
 await page.route('**/api/rounds/last',route=>route.fulfill({json:{round,done:{...done,right:1,of:1,recap:[rows[3]]}}}));
 await page.goto('/#/review');
 await expect(page.locator('#review-count')).toHaveText('Showing 1 of 1 saved answers');
 await expect(page.getByRole('button',{name:'Practice these questions'})).toHaveCount(0);
 await page.getByRole('button',{name:'Incorrect (0)'}).click();
 await expect(page.locator('#review-empty')).toBeVisible();
 await page.getByRole('button',{name:'All (1)'}).click();
 await expect(page.locator('#review-empty')).toBeHidden();
 await expect(page.getByRole('link',{name:'Done',exact:true})).toBeVisible();
 expect(unexpected).toEqual([]);
});
