import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
for(const mode of ['collaborative','friendly','competitive']){
 test('personal security and policy stay accessible, administration requires server grant — '+mode,async({page},info)=>{
  const unexpected=await installTeamFixture(page,mode);
  let granted=false,policyFails=false;
  const account=teamResponses(mode)['/api/auth/me'];
  account.features.duels=false;
  await page.route('**/api/auth/me',route=>policyFails?route.abort():route.fulfill({json:{...account,developer:granted},headers:{'X-RootTrainer-Competition-Mode':mode}}));
  await page.route('**/api/auth/passkeys',route=>route.fulfill({json:{passkeys:[]}}));
  await page.route('**/api/teams',route=>granted?route.fulfill({json:{ok:true,teams:[],catalog:[]}}):route.fulfill({status:403,json:{error:'Not allowed.'}}));
  await page.route('**/api/invites/teams',route=>route.fulfill({json:{ok:true,teams:[account.team]}}));
  await page.route('**/api/invites?*',route=>route.fulfill({json:{ok:true,invites:[]}}));
  await page.goto('/#/account');
  await expect(page.locator('#account-policy')).toContainText(mode[0].toUpperCase()+mode.slice(1));
  await expect(page.getByRole('heading',{name:'Sign-in and security'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Show sign-in code'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Sign out everywhere'})).toBeVisible();
  await expect(page.locator('#team-create,#invite-team,#account-admin-entry a')).toHaveCount(0);
  await page.locator('.account-feature-list summary').click();
  await expect(page.locator('.account-feature-list li').filter({hasText:'Duels'})).toContainText('Disabled');
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:700});
   expect(await page.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1)).toBe(true);
  }
  await page.goto('/#/account/admin');
  await expect(page.getByRole('heading',{name:'Administration unavailable'})).toBeVisible();
  await expect(page.locator('#team-create,#invite-team')).toHaveCount(0);
  granted=true;
  await page.getByRole('link',{name:'‹ Account'}).click();
  await page.getByRole('link',{name:/Team administration/}).click();
  await expect(page.getByRole('heading',{name:'Create a team'})).toBeVisible();
  await expect(page.getByLabel('Destination team')).toHaveValue(account.team);
  await expect(page.locator('#logout,#rotate,#link-dev,#delete')).toHaveCount(0);
  granted=false;
  await page.locator('#manage-teams summary').click();
  await expect(page.getByRole('heading',{name:'Administration unavailable'})).toBeVisible();
  await expect(page.locator('#team-create,#invite-team,#team-list')).toHaveCount(0);
  await page.getByRole('link',{name:'‹ Account'}).click();
  await expect(page.locator('#account-policy')).toContainText(mode[0].toUpperCase()+mode.slice(1));
  await expect(page.locator('#account-admin-entry a')).toHaveCount(0);
  if(mode==='collaborative'){
   await page.setViewportSize({width:320,height:700});
   await info.attach('account-policy-security-320',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
  }
  expect(unexpected).toEqual([]);
 });
}
