import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import {offlineCatalog} from '../src/offline-learning.js';
test.use({serviceWorkers:'allow',reducedMotion:'reduce'});
const identity={ok:true,id:'1'.repeat(20),team:'alpha',binding:'a'.repeat(64),features:{reference:true,lessons:true}};
const shellPaths=['/offline-store.js','/offline-workspace.js','/offline.html','/sounds.js'];
// Chromium's page-level offline emulation may not disconnect fetches made
// from the service-worker target. Give the actual app a dedicated loopback
// origin whose network can be physically cut, including worker requests.
// No mock service worker, offline response, or protected content is served here.
async function networkSwitch(upstream){
 let disconnected=false;
 const server=createServer(async(req,res)=>{
  if(disconnected){req.socket.destroy();return;}
  try{
   const response=await fetch(new URL(req.url,upstream),{redirect:'manual',headers:{'Accept-Encoding':'identity'}});
   if(disconnected){req.socket.destroy();return;}
   const headers=Object.fromEntries(response.headers);
   for(const key of ['content-encoding','content-length','transfer-encoding','connection','keep-alive'])delete headers[key];
   res.writeHead(response.status,headers);
   res.end(Buffer.from(await response.arrayBuffer()));
  }catch{req.socket.destroy();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {origin:'http://127.0.0.1:'+server.address().port,setOffline(value){disconnected=value;if(value)server.closeAllConnections();},close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
test('authorized offline shell, tab isolation, correct check and safe reconnect retry',async({page,context,baseURL})=>{
 const network=await networkSwitch(baseURL);
 try{
 const content=await offlineCatalog(identity.features),issued=Date.now();
 const pack={...identity,schema:1,issued,expires:issued+86400000,grant:'b'.repeat(64),content};
 let disconnected=false,failSync=true;const sent=[];
 await context.route('**/api/offline/status',r=>disconnected?r.abort():r.fulfill({json:identity}));
 await context.route('**/api/offline/pack',r=>disconnected?r.abort():r.fulfill({json:pack}));
 await context.route('**/api/offline/sync',r=>{
  sent.push(r.request().postDataJSON());
  if(failSync){failSync=false;return r.abort();}
  return r.fulfill({json:{ok:true,accepted:sent.at(-1).checks.map(c=>c.lesson),rejected:[]}});
 });
 await page.goto(network.origin+'/offline.html');
 await expect(page.locator('#connection')).toContainText('current access verified');
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),{timeout:15000}).toBe(true);
 await page.getByRole('button',{name:'Download learning materials'}).click();
 await expect(page.getByRole('heading',{name:'Quick Reference'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Lessons',exact:true})).toBeVisible();
 const paths=await page.evaluate(async()=>{const c=await caches.open('roottrainer-offline-v4');return (await c.keys()).map(r=>new URL(r.url).pathname).sort();});
 expect(paths).toEqual(shellPaths);
 // The real service worker must serve the public shell during a cold
 // navigation, not cache an authenticated app shell or protected API.
 disconnected=true;network.setOffline(true);await context.setOffline(true);
 const fallback=await page.goto(network.origin+'/');
 expect(fallback.fromServiceWorker()).toBe(true);
 expect(fallback.status()).toBe(200);
 expect(fallback.headers()['content-type']).toContain('text/html');
 expect(fallback.headers()['content-security-policy']).toContain("script-src 'self'");
 await expect(page.getByRole('heading',{name:'Offline learning'})).toBeVisible();
 const quickSound=page.getByRole('button',{name:'Sound effects',exact:true});await expect(quickSound).toHaveAttribute('aria-pressed','false');await quickSound.click();await expect(quickSound).toHaveAttribute('aria-pressed','true');await quickSound.click();await expect(quickSound).toHaveAttribute('aria-pressed','false');
 await expect(page.locator('#connection')).toContainText('Disconnected');
 await page.getByRole('searchbox').fill('journalctl');
 await expect(page.getByRole('heading',{name:'Collect current-boot service logs'})).toBeVisible();
 const lesson=content.lessons.items[0],topic=content.lessons.topics[lesson.category];
 await page.getByText(topic,{exact:true}).click();
 await page.getByText(lesson.title,{exact:true}).click();
 await page.getByRole('button',{name:lesson.check.options[lesson.check.correct].text,exact:true}).click();
 await expect(page.getByText(/Check saved locally/)).toBeVisible();
 await expect(page.getByRole('button',{name:'Sync completed checks'})).toBeDisabled();
 const saved=await page.evaluate(()=>OfflineStore.read());
 expect(saved.checks).toEqual([{lesson:lesson.id,choice:lesson.check.correct,version:lesson.version}]);
 // A failed replay must preserve the exact pending completion.
 disconnected=false;network.setOffline(false);await context.setOffline(false);
 // The online event automatically revalidates and attempts the queued replay.
 await expect(page.locator('#connection')).toContainText('current access verified',{timeout:15000});
 await expect(page.locator('#notice')).toContainText('Sync not confirmed');
 await expect(page.getByRole('button',{name:'Sync completed checks'})).toBeEnabled();
 await page.getByRole('button',{name:'Sync completed checks'}).click();
 await expect(page.locator('#notice')).toContainText('1 checks synced');
 expect(sent.length).toBe(2);expect(sent[1]).toEqual(sent[0]);
 expect(await page.evaluate(()=>OfflineStore.read().checks)).toEqual([]);
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:720});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 // Test a fresh browsing context after replay so foreground changes cannot
 // inadvertently trigger an additional automatic reconnect retry.
 disconnected=true;network.setOffline(true);await context.setOffline(true);
 const other=await context.newPage();const otherFallback=await other.goto(network.origin+'/');
 expect(otherFallback.fromServiceWorker()).toBe(true);
 await expect(other.locator('#connection')).toContainText('Disconnected');
 await expect(other.locator('#library')).toBeHidden();
 await other.close();
 await expect(page.locator('#connection')).toContainText('Disconnected');
 await page.getByRole('button',{name:'Discard offline data'}).click();
 await expect(page.locator('#library')).toBeHidden();
 expect(await page.evaluate(()=>sessionStorage.getItem(OfflineStore.PACK))).toBeNull();
 }finally{await network.close();}
});
test('online identity change or revocation clears saved materials; no offline fallback on authorization denial',async({page,context})=>{
 const issued=Date.now(),content=await offlineCatalog(identity.features);
 const pack={...identity,schema:1,issued,expires:issued+86400000,grant:'b'.repeat(64),content};
 let current=identity,revoked=false;
 await context.route('**/api/offline/status',r=>revoked?r.fulfill({status:401,json:{error:'Sign in again.',signIn:true}}):r.fulfill({json:current}));
 await context.route('**/api/offline/pack',r=>r.fulfill({json:pack}));
 await page.goto('/offline.html');
 await expect(page.locator('#connection')).toContainText('current access verified');
 await page.getByRole('button',{name:'Download learning materials'}).click();
 await expect(page.getByRole('heading',{name:'Quick Reference'})).toBeVisible();
 current={...identity,binding:'c'.repeat(64)};
 await page.reload();
 await expect(page.locator('#connection')).toContainText('current access verified');
 await expect(page.locator('#library')).toBeHidden();
 expect(await page.evaluate(()=>OfflineStore.read())).toBeNull();
 current=identity;
 await page.reload();await expect(page.getByRole('button',{name:'Download learning materials'})).toBeEnabled();
 await page.getByRole('button',{name:'Download learning materials'}).click();await expect(page.locator('#library')).toBeVisible();
 revoked=true;await page.reload();
 await expect(page.locator('#connection')).toContainText('Access could not be verified');
 await expect(page.locator('#library')).toBeHidden();
 expect(await page.evaluate(()=>sessionStorage.getItem(OfflineStore.PACK))).toBeNull();
});
