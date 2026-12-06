import {test,expect} from '@playwright/test';
import {installTeamFixture} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block'});
const id='d'+'a'.repeat(20);
const opponent={id:'222222222222222222',name:'Synthetic Colleague'};
const pending={id,status:'open',category:'mixed',categoryName:'Mixed',created:Date.now(),expires:Date.now()+86400000,you:'to',opponent,mine:{started:false,done:false,n:0},theirs:{started:false,done:false,n:0},canPlay:true,canDecline:true};
for(const mode of ['collaborative','friendly','competitive']){
 test('private preference and one-step neutral decline — '+mode,async({page},info)=>{
  const unexpected=await installTeamFixture(page,mode);
  let enabled=true,teamEnabled=true,declined=false,posts=0,declines=0,fail=false;
  const submitted=[];
  let releaseFailure;
  const failureGate=new Promise(resolve=>{releaseFailure=resolve;});
  await page.route('**/api/auth/passkeys',r=>r.fulfill({json:{passkeys:[]}}));
  await page.route('**/api/duels/preference',async r=>{
   if(r.request().method()==='POST'){
    posts++;submitted.push(r.request().postDataJSON().enabled);
    if(fail){fail=false;await failureGate;return r.abort();}
    enabled=r.request().postDataJSON().enabled;
   }
   return r.fulfill({json:{enabled}});
  });
  const current=()=>({...pending,status:declined?'declined':'open',canPlay:teamEnabled&&!declined,canDecline:!declined});
  await page.route('**/api/duels',r=>r.fulfill({json:{enabled:teamEnabled,preference:{enabled},friends:teamEnabled?[opponent]:[],duels:[current()],record:{w:0,l:0,t:0},hours:24}}));
  await page.route('**/api/duels/'+id+'/decline',r=>{declines++;declined=true;return r.fulfill({json:{duel:current(),enabled:teamEnabled}});});
  await page.goto('/#/account');
  await page.locator('.duel-preferences summary').click();
  const toggle=page.getByRole('checkbox',{name:'Allow new duel challenges'});
  await expect(toggle).toBeChecked();
  await toggle.uncheck();await expect(page.locator('#duel-pref-message')).toContainText('paused');
  await page.reload();await page.locator('.duel-preferences summary').click();
  await expect(toggle).not.toBeChecked();
  // A deliberately rejected save may revert the checkbox before check() can
  // verify its final checked state. Control the response and test both states.
  fail=true;
  try {
   await toggle.click();
   await expect.poll(()=>posts).toBe(2);
   await expect(toggle).toBeChecked();
   await expect(toggle).toBeDisabled();
   await expect(page.locator('#duel-pref-message')).toHaveText('Saving…');
   expect(submitted).toEqual([false,true]);
  } finally {releaseFailure();}
  await expect(page.locator('#duel-pref-message')).toContainText('Could not confirm');
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeEnabled();
  expect(enabled).toBe(false);
  expect(posts).toBe(2);
  await page.goto('/#/duels');await expect(page.locator('#challenge')).toBeDisabled();
  const decline=page.getByRole('button',{name:'Decline challenge from Synthetic Colleague'});
  await expect(decline).toBeVisible();
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:700});
   const box=await decline.boundingBox();expect(box.height).toBeGreaterThanOrEqual(44);
   expect(await page.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1)).toBe(true);
  }
  teamEnabled=false;await page.reload();
  await expect(page.getByText(/New duels are disabled for your team/)).toBeVisible();
  await decline.click();
  await expect(page.getByText('Challenge closed · no result')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(decline).toHaveCount(0);expect(declines).toBe(1);
  expect(unexpected).toEqual([]);
 });
}
