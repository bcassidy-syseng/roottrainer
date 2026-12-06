import {test,expect} from '@playwright/test';
import {installTeamFixture} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
test('sound controls opt in, audition all 44 sounds and remember the device preference',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 await page.route('**/api/auth/passkeys',r=>r.fulfill({json:{passkeys:[]}}));
 await page.addInitScript(()=>{
  window.audioCalls={contexts:0,starts:0,stops:0};
  window.AudioContext=class{
   constructor(){window.audioCalls.contexts++;this.state='suspended';this.destination={};}
   resume(){this.state='running';return Promise.resolve();}
   createBuffer(_,n){const data=new Float32Array(n);return {getChannelData:()=>data};}
   createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
   createBufferSource(){return {connect(){},disconnect(){},start(){window.audioCalls.starts++;},stop(){window.audioCalls.stops++;this.onended?.();}};}
  };
 });
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/#/account');
 const toggle=page.getByRole('checkbox',{name:'Sound effects'}),preview=page.getByRole('button',{name:'Preview sound'}),quick=page.getByRole('button',{name:'Sound effects',exact:true});
 await expect(quick).toHaveAttribute('aria-pressed','false');
 await expect(toggle).not.toBeChecked();
 await expect.poll(()=>page.evaluate(()=>window.audioCalls.contexts)).toBe(0);
 await page.getByText('Sound preview library',{exact:true}).click();
 await expect(preview).toBeDisabled();
 await quick.click();await expect(toggle).toBeChecked();await expect(quick).toHaveAttribute('aria-pressed','true');
 await expect.poll(()=>page.evaluate(()=>window.audioCalls.starts)).toBeGreaterThan(0);
 await expect(preview).toBeEnabled();
 await expect(page.getByRole('combobox',{name:'Choose a sound'}).locator('option')).toHaveCount(44);
 await page.getByRole('combobox',{name:'Choose a sound'}).selectOption('cry-purrminator');
 await preview.click();await expect(page.locator('[data-sound-status]')).toHaveText('Sound preview played.');
 const count=await page.evaluate(()=>window.audioCalls.starts);
 await toggle.uncheck();await expect(preview).toBeDisabled();await expect(quick).toHaveAttribute('aria-pressed','false');
 expect(await page.evaluate(()=>window.audioCalls.starts)).toBe(count);
 await page.reload();await expect(toggle).not.toBeChecked();
 await toggle.check();
 await page.reload();await expect(toggle).toBeChecked();await expect(quick).toHaveAttribute('aria-pressed','true');
 expect(await page.evaluate(()=>window.audioCalls.contexts)).toBe(0);
 expect(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});const bounds=await quick.boundingBox();expect(bounds.width).toBeGreaterThanOrEqual(44);expect(bounds.height).toBeGreaterThanOrEqual(44);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}
 await page.getByRole('link',{name:'RootTrainer home'}).click();await expect(quick).toHaveAttribute('aria-pressed','true');await quick.focus();await quick.press('Space');await expect(quick).toHaveAttribute('aria-pressed','false');
 expect(unexpected).toEqual([]);
});
