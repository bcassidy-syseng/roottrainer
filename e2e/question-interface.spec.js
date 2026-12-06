import {test,expect} from '@playwright/test';
import {installTeamFixture} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
const snippet='  server: '+ 'very-long-hostname-'.repeat(8)+'\n  enabled: true\n  # <literal>';
const prompt='Review the configuration and identify the safest next step.\n'+'UnbrokenIdentifier'.repeat(12);
const answers=['Inspect the evidence before changing the configuration.','An alternative '+ 'longidentifier'.repeat(18),'Restart all services','Remove the configuration'];
const explanation='Read the configuration first; do not change production settings without verification. '.repeat(18);
test('long question, optional uncertainty, inline feedback, retry and metadata omission',async({page},info)=>{
  const unexpected=await installTeamFixture(page,'collaborative');
  const question={n:0,of:2,category:'ssh-troubleshooting',categoryName:'SSH Troubleshooting',difficulty:2,version:'Ubuntu 24.04 LTS',q:prompt,code:snippet,answers,practice:true,tier:'all',combo:0};
  const submitted=[];let phase=0;
  await page.route('**/api/rounds/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(path==='/api/rounds/open')return route.fulfill({json:{round:'fixture-round',category:'practice',practice:true,total:2,score:0,n:phase}});
    if(path.endsWith('/next'))return route.fulfill({json:{round:'fixture-round',score:0,question:phase===0?question:{n:1,of:2,category:question.category,q:'A question without authored metadata',answers,practice:true,combo:1}}});
    if(path.endsWith('/answer')){
      submitted.push(req.postDataJSON());
      if(submitted.length===1)return route.abort();
      phase=1;
      return route.fulfill({json:{n:0,id:'test-only',correct:true,guess:true,right:0,points:0,score:0,combo:1,more:true,explain:explanation,source:'https://example.com/docs'}});
    }
    return route.fallback();
  });
  await page.goto('/#/play');
  await expect(page.locator('#qtext')).toHaveText(prompt);
  await expect(page.locator('.question-context')).toContainText('Applied');
  await expect(page.locator('.question-context')).toContainText('Ubuntu 24.04 LTS');
  await expect(page.locator('.code code')).toHaveText(snippet,{useInnerText:false});
  const check=page.locator('#check'), confident=page.getByRole('radio',{name:'Confident',exact:true}), unsure=page.getByRole('radio',{name:'Not sure',exact:true});
  await expect(check).toBeDisabled();
  await expect(confident).not.toBeChecked();await expect(unsure).not.toBeChecked();
  await page.locator('.ans').first().click();await expect(check).toBeEnabled();
  await unsure.check();await confident.check();await expect(unsure).not.toBeChecked();await unsure.check();
  for(const width of [320,360,390,412,768,1280]){
    await page.setViewportSize({width,height:650});
    const layout=await page.evaluate(()=>{
      const pre=document.querySelector('.code'), main=document.querySelector('main');
      return {pageOverflow:document.documentElement.scrollWidth>innerWidth+1,mainOverflow:main.scrollWidth>main.clientWidth+1,codeScroll:pre.scrollWidth>pre.clientWidth,controls:[...document.querySelectorAll('.ans,.confidence-choice,#check')].every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&e.scrollWidth<=e.clientWidth+1;})};
    });
    expect(layout.pageOverflow).toBe(false);expect(layout.mainOverflow).toBe(false);expect(layout.codeScroll).toBe(true);expect(layout.controls).toBe(true);
  }
  await page.setViewportSize({width:320,height:568});
  await check.click();
  await expect(page.getByRole('button',{name:'Retry answer'})).toBeVisible();
  await expect(confident).toBeDisabled();await expect(unsure).toBeDisabled();
  await page.getByRole('button',{name:'Retry answer'}).click();
  await expect(page.locator('#feedback-title')).toContainText('Correct');
  await expect(page.locator('#feedback-title')).toBeFocused();
  expect(submitted).toEqual([{n:0,choice:0,guess:true},{n:0,choice:0,guess:true}]);
  await expect(page.locator('.guessed')).toContainText('Marked not sure');
  await expect(page.locator('.why')).toHaveText(explanation.trim());
  await expect(page.locator('.ans.right')).toHaveCount(1);
  const feedback=await page.evaluate(()=>{
    const v=document.querySelector('.verdict'),inner=v.querySelector('.in'),a=document.querySelector('.answers');
    return {position:getComputedStyle(v).position,flow:v.getBoundingClientRect().top>=a.getBoundingClientRect().bottom,innerScroll:inner.scrollHeight>inner.clientHeight+1,overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  expect(feedback).toEqual({position:'static',flow:true,innerScroll:false,overflow:false});
  await info.attach('inline-long-feedback-320',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await expect(page.locator('#qtext')).toHaveText('A question without authored metadata');
  await expect(page.locator('.question-context')).toBeHidden();
  await expect(confident).not.toBeChecked();await expect(unsure).not.toBeChecked();
  expect(unexpected).toEqual([]);
});
