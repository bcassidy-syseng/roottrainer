import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('production configuration preserves emergency controls and avoids extra infrastructure',()=>{
 const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
 assert.equal(config.keep_vars,true);
 assert.equal(config.workers_dev,false);
 assert.equal(config.preview_urls,false);
 assert.equal(config.observability.enabled,false);
 assert.deepEqual(config.triggers.crons,[]);
 for(const key of ['ROOTTRAINER_INCIDENT_HOLD','ROOTTRAINER_RECOVERY_HOLD','ROOTTRAINER_SECURITY_CONTACT','ROOTTRAINER_SECURITY_CONTACT_VERIFIED','ROOTTRAINER_SECURITY_EXPIRES'])assert.equal(Object.hasOwn(config.vars,key),false,key+' is owner-managed, not reset by repository defaults');
 assert.ok(config.assets.run_worker_first.includes('/.well-known/security.txt'));
});
