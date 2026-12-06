import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block'});
test('personal relic inventory, optional enchanted round, compass and honest retry feedback',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const account={...teamResponses('collaborative')['/api/auth/me'],encounters:true};
 const owned=id=>({id,owned:1,charges:1,equipped:false,cap:3});
 let items=['wraith-compass','hydra-grimoire','devourer-hourglass'].map(owned);
 const id='aaaaaaaaaaaaaaaaaaaaaaaa';
 let n=0,armed=null,eliminated=null,retry=false,score=0;
 const question=()=>({n,of:10,category:'linux-cli',categoryName:'Linux Command Line',difficulty:1,q:'Which command prints the working directory?',answers:['pwd','ls','cd','mkdir'],practice:true,enchanted:true,seconds:30,left:29000,deadline:Date.now()+29000,combo:n,relics:items.filter(x=>x.id!=='devourer-hourglass'),armed,eliminated,retry:retry?{eliminated:2}:null});
 await page.route('**/api/auth/me',r=>r.fulfill({json:account}));
 await page.route('**/api/relics',r=>{
  if(r.request().method()==='POST'){const b=r.request().postDataJSON();items=items.map(x=>x.id===b.id?{...x,equipped:b.enabled}:x);}
  return r.fulfill({json:{items,shield:null,canShield:false}});
 });
 await page.route('**/api/rounds',r=>{
  expect(r.request().postDataJSON()).toMatchObject({category:'practice',from:'mixed',enchanted:true});
  return r.fulfill({status:201,json:{round:id,category:'practice',practice:true,enchanted:true,total:10,question:question()}});
 });
 await page.route('**/api/rounds/'+id+'/relic',r=>{
  const b=r.request().postDataJSON();expect(b.n).toBe(n);armed=b.item;
  if(armed==='wraith-compass'){eliminated=1;items=items.map(x=>x.id===armed?{...x,charges:0}:x);}
  return r.fulfill({json:{round:id,score,question:question()}});
 });
 await page.route('**/api/rounds/'+id+'/answer',r=>{
  const b=r.request().postDataJSON();expect(b.n).toBe(n);
  if(n===1&&!retry){expect(b.choice).toBe(2);retry=true;items=items.map(x=>x.id==='hydra-grimoire'?{...x,charges:0}:x);return r.fulfill({json:{retry:true,question:question(),score,correct:false}});}
  expect(b.choice).toBe(0);score+=100;
  return r.fulfill({json:{n,id:'relic-q-'+n,correct:n===0,enchanted:true,firstPicked:n===0?0:2,relicUsed:[armed],...(n===1?{retryCorrect:true}:{}),points:100,score,right:0,combo:n===0?1:0,relicCombo:n===0?1:0,explain:'pwd prints the working directory.',more:true}});
 });
 await page.route('**/api/rounds/'+id+'/next',r=>{n++;armed=null;eliminated=null;retry=false;return r.fulfill({json:{round:id,score,question:question()}});});
 await page.goto('/#/relics');
 await expect(page.getByRole('heading',{name:'Relics & Enchantments',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Hourglass of Containment'})).toBeVisible();
 await page.locator('[data-equip-relic="devourer-hourglass"]').check();
 await expect(page.locator('[data-equip-relic="devourer-hourglass"]')).toBeChecked();
 await page.getByRole('button',{name:'Start enchanted round'}).click();
 await expect(page.locator('.qmeta')).toContainText('Enchanted');
 await expect(page.locator('#timer')).toBeVisible();
 await page.locator('.question-relics summary').click();
 await page.locator('[data-question-relic="wraith-compass"]').click();
 await expect(page.locator('.ans[data-i="1"]')).toBeDisabled();
 await page.locator('.ans[data-i="0"]').click();await page.locator('#check').click();
 await expect(page.locator('.relic-feedback')).toContainText('100 enchanted points');
 await page.locator('#next').click();
 await page.locator('.question-relics summary').click();
 await page.locator('[data-question-relic="hydra-grimoire"]').click();
 await page.locator('.ans[data-i="2"]').click();await page.locator('#check').click();
 await expect(page.locator('.relic-question-note')).toContainText('recorded miss');
 await expect(page.locator('.ans[data-i="2"]')).toBeDisabled();
 await expect(page.locator('.verdict')).toHaveCount(0);
 await page.locator('.ans[data-i="0"]').click();await page.locator('#check').click();
 await expect(page.locator('.verdict h2')).toContainText('Not quite');
 await expect(page.locator('.relic-feedback')).toContainText('Retry correct. First answer remains incorrect.');
 expect(unexpected).toEqual([]);
});
