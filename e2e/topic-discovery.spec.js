import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block',reducedMotion:'reduce'});
async function open(page,modify=()=>{},mode='collaborative'){
  const unexpected=await installTeamFixture(page,mode), r=teamResponses(mode), requests=[];
  modify(r);
  await page.route('**/api/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname; requests.push(req.method()+' '+path);
    return req.method()==='GET'&&Object.hasOwn(r,path)?route.fulfill({json:r[path],headers:{'X-RootTrainer-Competition-Mode':mode}}):route.fallback();
  });
  await page.goto('/');
  await expect(page.locator('.topic-browser')).toBeVisible();
  return {unexpected,requests};
}
test('synthetic response factories never share mutable topic data or flags',()=>{
  const first=teamResponses('collaborative'), second=teamResponses('collaborative');
  const ssh=first['/api/categories'].categories.find(c=>c.id==='ssh-troubleshooting');
  ssh.count=3; ssh.tiers.advanced=0;
  first['/api/categories'].categories.push({id:'fixture-only',count:0});
  first['/api/auth/me'].features.lessons=false;
  const next=teamResponses('collaborative');
  for(const r of [second,next]){
    const categories=r['/api/categories'].categories;
    expect(categories).toHaveLength(13);
    expect(categories.find(c=>c.id==='ssh-troubleshooting').count).toBe(50);
    expect(categories.find(c=>c.id==='ssh-troubleshooting').tiers.advanced).toBe(10);
    expect(r['/api/auth/me'].features.lessons).toBe(true);
  }
});
const visibleTopics=page=>page.locator('[data-topic]:visible');
const ids=page=>visibleTopics(page).evaluateAll(els=>els.map(e=>e.dataset.topic));
test('compact and grid retain identical topics, personal coverage and tab preference',async({page})=>{
  const {unexpected,requests}=await open(page);
  const root=page.locator('.topic-browser');
  await expect(root).toHaveAttribute('data-topic-view','compact');
  const original=await ids(page);
  expect(original.length).toBe(13);expect(new Set(original).size).toBe(13);
  await expect(page.locator('[data-topic=linux-cli] .seen')).toContainText('20/50 seen');
  const compactHeight=await root.evaluate(el=>el.getBoundingClientRect().height);
  await page.getByRole('button',{name:'Grid',exact:true}).click();
  await expect(root).toHaveAttribute('data-topic-view','grid');
  await expect(page.getByRole('button',{name:'Grid',exact:true})).toHaveAttribute('aria-pressed','true');
  expect(await ids(page)).toEqual(original);
  expect(await root.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThan(compactHeight);
  await page.reload();
  await expect(root).toHaveAttribute('data-topic-view','grid');
  await page.getByRole('button',{name:'Compact',exact:true}).click();
  await expect(root).toHaveAttribute('data-topic-view','compact');
  expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);
  expect(unexpected).toEqual([]);
});
test('local synonym and normalized multiword search, empty state, clear and focus',async({page})=>{
  const {unexpected,requests}=await open(page);
  const input=page.getByRole('searchbox',{name:'Search topics'}), before=requests.length;
  await input.fill('BASH');
  expect(await ids(page)).toEqual(['linux-cli']);
  await input.fill('remote-login');
  expect(await ids(page)).toEqual(['ssh-troubleshooting']);
  await input.fill('ansible YAML');
  expect(await ids(page)).toEqual(['ansible-core','ansible-playbooks']);
  await input.fill('journalctl');
  expect(await ids(page)).toEqual(['log-collection']);
  await input.fill('zz-no-such-topic');
  await expect(visibleTopics(page)).toHaveCount(0);
  await expect(page.locator('.topic-empty')).toBeVisible();
  await expect(page.locator('.topic-group:visible')).toHaveCount(0);
  await page.getByRole('button',{name:'Clear topic search'}).click();
  await expect(input).toBeFocused();
  await expect(visibleTopics(page)).toHaveCount(13);
  await expect(page.locator('.topic-empty')).toBeHidden();
  expect(requests.length).toBe(before);expect(unexpected).toEqual([]);
});
test('groups retain all subjects, search and layout switch preserve filter, result opens topic',async({page})=>{
  const {unexpected,requests}=await open(page);
  await expect(page.locator('.topic-group h3')).toHaveText(['Core skills & mixed practice','Automation','IT service management','Ubuntu troubleshooting','Technical labs']);
  await page.getByRole('searchbox').fill('Ubuntu');
  expect(await ids(page)).toEqual(['ssh-troubleshooting','log-collection','boot-recovery','network-troubleshooting']);
  await page.getByRole('button',{name:'Grid',exact:true}).click();
  await expect(visibleTopics(page)).toHaveCount(4);
  await page.locator('[data-topic=boot-recovery]').click();
  await expect(page.getByRole('heading',{name:'Boot & Recovery',exact:true})).toBeVisible();
  await expect(page).toHaveURL(/#\/topic\/boot-recovery$/);
  expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);expect(unexpected).toEqual([]);
});
test('upcoming subjects are quiet searchable text, not dead buttons; new IDs use fallback group',async({page})=>{
  const {unexpected}=await open(page,r=>{
    r['/api/categories'].categories.push({id:'cloud-fundamentals',name:'Cloud Fundamentals',count:0},{id:'security-basics',name:'Security Basics',count:20});
  });
  await expect(page.locator('.topic-upcoming')).toContainText('Cloud Fundamentals');
  await expect(page.locator('.topic-upcoming button,.topic-upcoming .ring')).toHaveCount(0);
  await expect(page.locator('#topic-count')).toHaveText('14 available topics · 1 coming soon');
  await expect(page.locator('#topic-group-other')).toHaveText('Other subjects');
  await page.getByRole('searchbox').fill('cloud');
  await expect(visibleTopics(page)).toHaveCount(0);
  await expect(page.locator('.topic-upcoming li:visible')).toHaveCount(1);
  await expect(page.locator('.topic-empty')).toBeHidden();
  expect(unexpected).toEqual([]);
});
test('lessons-only access includes available lesson subjects even with an incomplete quiz bank',async({page})=>{
  const {unexpected}=await open(page,r=>{
    const flags={...r['/api/categories'].features,quiz:false,practice:false,lessons:true};
    r['/api/categories'].features=flags;r['/api/auth/me'].features=flags;
    r['/api/categories'].categories.find(c=>c.id==='ssh-troubleshooting').count=3;
  });
  expect(await ids(page)).toEqual(['ssh-troubleshooting','log-collection','boot-recovery','network-troubleshooting']);
  await expect(page.locator('.topic-upcoming')).toHaveCount(0);
  await page.locator('[data-topic=ssh-troubleshooting]').click();
  await expect(page.getByRole('heading',{name:'SSH Troubleshooting',exact:true})).toBeVisible();
  await expect(page.locator('.topic-hub .lesson-entry')).toBeVisible();
  await expect(page.locator('.topic-hub [data-m]')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
test('compact layout fits 320px and preserves high Prestige without clipping',async({page})=>{
  const {unexpected}=await open(page,r=>{
    r['/api/me'].prestige.total=11;
    Object.assign(r['/api/me'].prestige.categories['linux-cli'],{rank:11,seen:50,right:50,ready:true});
    r['/api/categories'].categories.push({id:'new-subject',name:'Advanced infrastructure troubleshooting and administration',count:20});
  });
  await page.setViewportSize({width:320,height:844});
  await expect(page.locator('[data-topic=linux-cli] .prestige-medal')).toBeVisible();
  await expect(page.locator('[data-topic=linux-cli] .seen')).toContainText('P11');
  const layout=await page.locator('[data-topic]').evaluateAll(els=>els.map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,overflow:e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1})));
  expect(layout.every(r=>r.height>=44&&r.width>=44&&!r.overflow)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await expect(page.locator('[data-topic=new-subject]')).toContainText('Advanced infrastructure troubleshooting and administration');
  expect(unexpected).toEqual([]);
});

for (const mode of ['collaborative','friendly','competitive']) {
  test('topic hub deep links and private coverage — '+mode,async({page})=>{
    const {unexpected,requests}=await open(page,()=>{},mode);
    await page.locator('[data-topic=linux-cli]').click();
    await expect(page).toHaveURL(/#\/topic\/linux-cli$/);
    const hub=page.locator('.topic-hub');
    await expect(hub.getByRole('heading',{name:'Linux Command Line'})).toBeVisible();
    await expect(hub.getByRole('heading',{name:'Your progress'})).toBeVisible();
    await expect(hub.locator('.cov-key')).toContainText('20 of 50 seen');
    await expect(hub.locator('.cov-key')).toContainText('16 right');
    await expect(hub.locator('.cov-key')).toContainText('12 first try');
    await expect(hub.getByRole('button',{name:/Knowledge check/})).toBeVisible();
    await expect(hub.getByRole('button',{name:/Practice/})).toBeVisible();
    await expect(hub).not.toContainText('Synthetic Colleague');
    await expect(hub.locator('[data-prestige-claim]')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await expect(hub.getByRole('heading',{name:'Linux Command Line'})).toBeVisible();
    await expect(hub.locator('.cov-key')).toContainText('20 of 50 seen');
    await hub.getByRole('link',{name:'Linux command line'}).click();
    await expect(page.getByRole('heading',{name:'Quick Reference',exact:true})).toBeVisible();
    await expect(page.locator('#ref-category')).toHaveValue('linux-cli');
    await expect(page.locator('[data-ref-id=find-files]')).toBeVisible();
    await expect(page.locator('[data-ref-id=syntax-check]')).toHaveCount(0);
    await page.getByRole('link',{name:'‹ Topic hub'}).click();
    await expect(hub.getByRole('heading',{name:'Linux Command Line'})).toBeVisible();
    await hub.getByRole('link',{name:'‹ All topics'}).click();
    await expect(page.locator('.topic-browser')).toBeVisible();
    expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);
    expect(unexpected).toEqual([]);
  });
}
test('hub feature gates, unavailable direct links and reference authorization',async({page})=>{
  const {unexpected,requests}=await open(page,r=>{
    const flags={...r['/api/categories'].features,quiz:false,practice:true,lessons:false,reference:false};
    r['/api/categories'].features=flags;r['/api/auth/me'].features=flags;
    r['/api/categories'].categories=[...r['/api/categories'].categories,{id:'future-topic',name:'Future Topic',count:0}];
  });
  await page.goto('/#/topic/ssh-troubleshooting');
  const hub=page.locator('.topic-hub');
  await expect(hub.getByRole('heading',{name:'SSH Troubleshooting'})).toBeVisible();
  await expect(hub.locator('[data-m=practice]')).toBeVisible();
  await expect(hub.locator('[data-m=play],.lesson-entry,.hub-reference-list')).toHaveCount(0);
  for(const id of ['future-topic','does-not-exist','constructor']){
    await page.goto('/#/topic/'+id);
    await expect(page.getByRole('heading',{name:'Topic not available'})).toBeVisible();
    await expect(page.locator('.topic-hub')).toHaveCount(0);
  }
  await page.goto('/#/reference/ssh/ssh-troubleshooting');
  await expect(page.getByRole('heading',{name:'Not available'})).toBeVisible();
  expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);
  expect(unexpected).toEqual([]);
});
test('lesson navigation returns to hub; 320px through desktop fit, with current Prestige',async({page})=>{
  const {unexpected,requests}=await open(page,r=>{
    Object.assign(r['/api/me'].prestige.categories['linux-cli'],{rank:11,seen:50,right:50,ready:true});
    r['/api/me'].prestige.total=11;
  });
  await page.goto('/#/topic/ssh-troubleshooting');
  await expect(page.locator('.topic-hub .lesson-entry')).toBeVisible();
  await page.locator('.topic-hub .lesson-entry').click();
  await expect(page.locator('.lesson-list')).toBeVisible();
  await page.getByRole('link',{name:'‹ Topic hub'}).click();
  await expect(page.locator('.topic-hub .lesson-entry')).toBeVisible();
  await page.goto('/#/topic/linux-cli');
  const hub=page.locator('.topic-hub');
  await expect(hub.locator('.prestige-panel')).toContainText('Prestige 11');
  await expect(hub.getByRole('button',{name:'Enter Prestige 12'})).toBeVisible();
  for(const width of [320,360,390,412,768,1024,1280]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    const fit=await hub.locator('a,button,select').evaluateAll(els=>els.every(el=>{const b=el.getBoundingClientRect();return b.width>=44&&b.height>=44&&el.scrollWidth<=el.clientWidth+1;}));
    expect(fit).toBe(true);
  }
  expect(requests.filter(x=>x.startsWith('POST '))).toEqual([]);
  expect(unexpected).toEqual([]);
});
test('delayed topic load cannot overwrite a newer reference route',async({page})=>{
  const {unexpected}=await open(page);
  let release, mark;
  const pending=new Promise(r=>release=r), started=new Promise(r=>mark=r);
  await page.route('**/api/me',async route=>{mark();await pending;await route.fallback();},{times:1});
  await page.locator('[data-topic=linux-cli]').click();
  await started;
  try {
    await page.evaluate(()=>location.hash='#/reference');
    await expect(page.getByRole('heading',{name:'Quick Reference',exact:true})).toBeVisible();
  } finally {release();}
  await expect(page.locator('#ref-category')).toHaveValue('all');
  await expect(page.locator('.topic-hub')).toHaveCount(0);
  expect(unexpected).toEqual([]);
});
