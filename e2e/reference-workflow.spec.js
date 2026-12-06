import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
test('favorites, intent search, ordered recipe and linked learning',async({page},info)=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const favorites=new Set();let requests=0,failNext=false;
 await page.route('**/api/reference/favorites',route=>{
   requests++;
   if(route.request().method()==='POST'){
     if(failNext){failNext=false;return route.abort();}
     const {id,favorite}=route.request().postDataJSON();
     if(favorite)favorites.add(id);else favorites.delete(id);
   }
   return route.fulfill({json:{ok:true,favorites:[...favorites]}});
 });
 await page.goto('/#/reference');
 await expect(page.locator('#ref-count')).toHaveText('51 of 51 commands');
 const search=page.getByRole('searchbox');
 const initialRequests=requests;
 await search.fill('disk full');
 await expect(page.locator('[data-ref-id=filesystem-usage]')).toBeVisible();
 await expect(page.locator('[data-ref-id=inode-usage]')).toBeVisible();
 expect(requests).toBe(initialRequests);
 const recipe=page.locator('[data-recipe=disk-full]');
 await recipe.locator('summary').click();
 await expect(recipe).toHaveAttribute('open','');
 expect(await recipe.locator('[data-recipe-copy]').evaluateAll(nodes=>nodes.map(n=>n.dataset.recipeCopy))).toEqual(['filesystem-usage','inode-usage','active-mount','directory-usage']);
 await expect(recipe.locator('.ref-recipe-stop')).toContainText('stop writes');
 await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__recipeCopied=text;}}});});
 await recipe.locator('[data-recipe-copy=filesystem-usage]').click();
 await expect.poll(()=>page.evaluate(()=>window.__recipeCopied)).toBe('df -hT');
 const star=page.locator('[data-favorite-ref=filesystem-usage]');
 await star.click();await expect(star).toHaveAttribute('aria-pressed','true');
 await page.locator('#ref-favorites-only').check();
 await expect(page.locator('#ref-results .ref-row')).toHaveCount(1);
 await expect(page.locator('#ref-recipes')).toBeHidden();
 await page.reload();
 await expect(star).toHaveAttribute('aria-pressed','true');
 await page.locator('#ref-favorites-only').check();
 failNext=true;await star.click();
 await expect(page.locator('#ref-favorite-status')).toContainText('Could not confirm');
 await expect(star).toHaveAttribute('aria-pressed','true');
 await star.click();await expect(page.locator('#ref-results')).toContainText('No matching favorites');
 await page.locator('#ref-favorites-only').uncheck();
 await search.fill('SSH permission denied');
 const row=page.locator('[data-ref-id=ssh-agent]');
 await expect(row).toBeVisible();
 await row.locator('[data-inspect-ref]').click();
 await expect(row.getByRole('link',{name:/Related lesson/})).toHaveAttribute('href','#/lesson/ssh-agent-selection');
 await expect(row.getByRole('link',{name:/Related topic/})).toHaveAttribute('href','#/topic/ssh-troubleshooting');
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:700});
  expect(await page.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1)).toBe(true);
  const bounds=await row.locator('[data-favorite-ref]').boundingBox();
  expect(bounds.width).toBeGreaterThanOrEqual(44);expect(bounds.height).toBeGreaterThanOrEqual(44);
 }
 await page.setViewportSize({width:320,height:700});
 await info.attach('quick-reference-intent-320',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 expect(unexpected).toEqual([]);
});
test('reference-only policy hides learning links and failed favorites reads do not block commands',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const account=teamResponses('collaborative')['/api/auth/me'];account.features=Object.fromEntries(Object.keys(account.features).map(k=>[k,k==='reference']));
 await page.route('**/api/auth/me',route=>route.fulfill({json:account}));
 await page.route('**/api/reference/favorites',route=>route.abort());
 await page.goto('/#/reference');
 await expect(page.locator('#ref-count')).toHaveText('51 of 51 commands');
 await expect(page.locator('#ref-favorite-status')).toContainText('Favorites unavailable');
 await expect(page.locator('#ref-favorites-only')).toBeDisabled();
 const row=page.locator('[data-ref-id=ssh-agent]');
 await row.locator('[data-inspect-ref]').click();
 await expect(row.getByRole('link',{name:/Related lesson|Related topic/})).toHaveCount(0);
 await expect(row.getByRole('link',{name:/Documentation/})).toBeVisible();
 expect(unexpected).toEqual([]);
});
