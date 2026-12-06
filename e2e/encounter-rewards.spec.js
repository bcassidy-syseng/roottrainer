import {test,expect} from '@playwright/test';
import {installTeamFixture,teamResponses} from './fixtures/team-modes.js';
test.use({serviceWorkers:'block'});
test('evolved monster returns, victory drops a collectible, Chronicle preserves previous defeat',async({page})=>{
 const unexpected=await installTeamFixture(page,'collaborative');
 let won=false;
 const item={id:'kernel-crown',name:'Crown of the Corrupted Kernel',rarity:'Legendary',kind:'Relic',icon:'crown',lore:'Stone and light reforged.',count:1};
 await page.route('**/api/boards',route=>route.fulfill({json:{...teamResponses('collaborative')['/api/boards'],encounter:{enabled:true,week:'2026-12-14',nextWeek:'2026-12-21',monster:'kernel-golem',generation:1,maxHp:1000,hp:won?0:1000,yourDamage:won?300:0,status:won?'defeated':'active',history:[{week:'2026-12-07',monster:'kernel-golem',generation:0,maxHp:1000,hp:200,status:'survived'}],rewards:{streak:won?1:0,bestStreak:won?1:0,wins:won?1:0,redemptions:won?1:0,perfectMonths:0,loot:won?[item]:[],...(won?{drop:item,redemption:true}: {})}}}}));
 await page.goto('/#/leaderboard');
 const card=page.locator('.encounter-card');
 await expect(card.locator('.encounter-dialog').first()).toContainText('The Corrupted Kernel Golem');
 await expect(card.locator('.encounter-sprite')).toHaveClass(/encounter-evolved/);
 await expect(card.locator('.relic-drop')).toHaveCount(0);
 await card.locator('.encounter-history summary').click();await expect(card.locator('.encounter-history')).toContainText('Survived');
 won=true;await page.reload();
 await expect(card.locator('.encounter-dialog').first()).toContainText(item.name);
 await expect(card.locator('.relic-drop')).toContainText('MAGIC ITEM ACQUIRED');await expect(card.locator('.relic-drop')).toContainText('Legendary');await expect(card).toContainText('Redemption trophy earned');
 await expect(card.locator('.encounter-loot summary')).toHaveText('Magic item collection');await card.locator('.encounter-loot summary').click();await expect(card.locator('.encounter-loot')).toContainText(item.name);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}
 expect(unexpected).toEqual([]);
});
