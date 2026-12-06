import {test,expect} from '@playwright/test';
import {installTeamFixture} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
test('Playbooks replaces Account dock, preserves built-ins and supports private/public authoring',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 const saved=new Map();
 await page.route('**/api/playbooks**',route=>{
   const req=route.request(),id=new URL(req.url()).searchParams.get('id');
   if(req.method()==='POST'){
     const p=req.postDataJSON();
     if(p.action==='delete')saved.delete(p.id);
     else saved.set(p.id,{...p,revision:p.revision+1,author:'Sample Engineer',editable:true,steps:p.steps.map(s=>s.referenceId==='memory'?{...s,command:'free -h',title:'Memory usage'}:s)});
     return route.fulfill({json:{ok:true}});
   }
   if(id)return route.fulfill({json:{ok:true,playbook:saved.get(id)}});
   return route.fulfill({json:{ok:true,mine:[...saved.values()].map(p=>({...p,steps:p.steps.length})),team:[]}});
 });
 await page.goto('/#/');
 await expect(page.locator('.appbar a[href="#/account"]')).toBeVisible();
 await page.locator('.bottomnav a[href="#/playbooks"]').click();
 await expect(page.getByRole('heading',{name:'Built-in playbooks'})).toBeVisible();
 await page.getByRole('searchbox',{name:'Search playbooks'}).fill('disk full');
 await page.getByRole('link',{name:/Disk full or no space left/}).click();
 await expect(page.locator('.pb-detail ol li')).toHaveCount(4);
 await expect(page.locator('.ref-recipe-stop')).toContainText('stop writes');
 await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__pbCopied=text;}}});});
 await page.locator('[data-pb-copy]').first().click();await expect.poll(()=>page.evaluate(()=>window.__pbCopied)).toBe('df -hT');
 await page.getByRole('link',{name:'‹ All playbooks'}).click();
 await page.getByRole('button',{name:'+ Create'}).click();
 const editor=page.getByRole('dialog',{name:'Playbook editor'});
 await editor.getByLabel('Title').fill('My memory checks');
 await expect(editor.getByLabel('Visibility')).toHaveValue('private');
 await editor.locator('[data-instruction]').first().fill('Check RAM');
 await editor.locator('[data-reference]').first().selectOption('memory');
 await editor.getByRole('button',{name:'+ Add step'}).click();
 await editor.locator('[data-instruction]').nth(1).fill('Show uptime');
 await editor.locator('[data-command]').nth(1).fill('uptime');
 await editor.getByRole('button',{name:'Move step 2 up'}).click();
 await expect(editor.locator('[data-instruction]').first()).toHaveValue('Show uptime');
 for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:700});
   expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 }
 await editor.getByRole('button',{name:'Save playbook'}).click();
 await expect(page.getByRole('heading',{name:'My memory checks'})).toBeVisible();
 await expect(page.locator('.pb-detail')).toContainText('Private · only you');
 await expect(page.locator('[data-pb-copy] code').first()).toHaveText('uptime');
 await page.getByRole('button',{name:'Edit playbook'}).click();
 await editor.getByLabel('Visibility').selectOption('public');
 page.once('dialog',d=>d.accept());await editor.getByRole('button',{name:'Save playbook'}).click();
 await expect(page.locator('.pb-detail')).toContainText('Public · your team');
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete',exact:true}).click();
 await expect(page.getByRole('heading',{name:'My playbooks'})).toBeVisible();
 await expect(page.getByRole('link',{name:/My memory checks/})).toHaveCount(0);
 expect(unexpected).toEqual([]);
});
