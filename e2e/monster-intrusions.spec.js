import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block'});
async function fixture(page,enabled=true){
 const unexpected=await installTeamFixture(page,'collaborative');
 const account={...teamResponses('collaborative')['/api/auth/me'],encounters:enabled};
 let calls=0;let preference=true;
 await page.addInitScript(()=>{Math.random=()=>0;});
 await page.route('**/api/auth/me',route=>route.fulfill({json:account}));
 await page.route('**/api/auth/passkeys',route=>route.fulfill({json:{ok:true,passkeys:[]}}));
 await page.route('**/api/duel/preference',route=>route.fulfill({json:{enabled:true}}));
 await page.route('**/api/encounters/intrusion/preference',route=>{if(route.request().method()==='POST')preference=route.request().postDataJSON().enabled;return route.fulfill({json:{ok:true,enabled:preference}});});
 await page.route('**/api/encounters/intrusion',route=>{calls++;const context=route.request().postDataJSON().context;return route.fulfill({json:{ok:true,intrusion:preference?{id:'fixture',line:context==='reference'?'Looking up commands? Sensible.':'My core is online.',monster:'kernel-golem',week:'2026-12-07',state:'idle'}:null}});});
 return {unexpected,calls:()=>calls,preference:()=>preference};
}
test('rare claim path renders inline JRPG speech, dismisses and suppresses unsafe views',async({page})=>{
 const f=await fixture(page);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/#/');const card=page.locator('.monster-intrusion');
 await expect(card).toBeVisible();await expect(card.locator('.encounter-dialog')).toContainText('My core is online.');
 await expect(card).toHaveCSS('animation-name','none');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 const layout=await card.evaluate(el=>({position:getComputedStyle(el).position,fits:el.scrollWidth<=el.clientWidth+1,focus:el.contains(document.activeElement)}));assertLayout(layout);
 await card.getByRole('button',{name:'Dismiss monster'}).click();await expect(card).toHaveCount(0);expect(f.calls()).toBe(1);
 await page.goto('/#/reference');await expect(card).toContainText('Looking up commands? Sensible.');
 await page.locator('input[type=search],#ref-search').first().focus();await expect(card).toHaveCount(0);
 const before=f.calls();
 await page.goto('/#/account');await expect(page.locator('#monster-intrusions')).toBeEnabled();expect(f.calls()).toBe(before);
 await page.locator('#monster-intrusions').uncheck();await expect(page.locator('#intrusion-preference-status')).toHaveText('Preference saved.');expect(f.preference()).toBe(false);
 await page.locator('.bottomnav a[href="#/"]').click();await expect(page.locator('main')).toContainText('Your learning');await expect(card).toHaveCount(0);expect(f.calls()).toBe(before);
 expect(f.unexpected).toEqual([]);
});
function assertLayout(x){expect(x).toEqual({position:'relative',fits:true,focus:false});}
test('disabled teams never request monster dialogue',async({page})=>{
 const f=await fixture(page,false);await page.goto('/#/');await expect(page.locator('main')).toContainText('Your learning');await expect(page.locator('.monster-intrusion')).toHaveCount(0);expect(f.calls()).toBe(0);expect(f.unexpected).toEqual([]);
});
