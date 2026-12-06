import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawnSync} from 'node:child_process';
// Recheck just before invoking Wrangler, even if the workflow preflight passed.
const gate=spawnSync(process.execPath,['scripts/check-release.mjs'],{stdio:'inherit',env:process.env});
if(gate.status!==0)throw Error('Release approval check failed; deployment not attempted.');
for(const k of ['CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID','ROOTTRAINER_INVITES','TRIVIA_ADMIN_KEY'])if(!process.env[k])throw Error('Missing production secret '+k);
// Never let a parse error echo the secret (JSON.parse quotes the input in its message).
let invites;try{invites=JSON.parse(process.env.ROOTTRAINER_INVITES);}catch{throw Error('ROOTTRAINER_INVITES must be a JSON object such as {"my-team":"<24+ random chars>"}. (Value not shown.)');}if(!invites||Array.isArray(invites)||typeof invites!=='object'||!Object.keys(invites).length||Object.entries(invites).some(([k,v])=>!/^[a-z0-9-]{1,40}$/.test(k)||typeof v!=='string'||v.length<24)||new Set(Object.values(invites)).size!==Object.keys(invites).length)throw Error('Configure unique high-entropy invite codes (minimum 24 characters).');
if(process.env.TRIVIA_ADMIN_KEY.length<32)throw Error('Admin key too short.');
const dir=mkdtempSync(join(tmpdir(),'roottrainer-'));try{const file=join(dir,'secrets.json');writeFileSync(file,JSON.stringify({ROOTTRAINER_INVITES:process.env.ROOTTRAINER_INVITES,TRIVIA_ADMIN_KEY:process.env.TRIVIA_ADMIN_KEY}),{mode:0o600});const out=spawnSync('npx',['wrangler','deploy','--secrets-file',file],{stdio:'inherit',env:process.env});if(out.status!==0)process.exitCode=1;}finally{rmSync(dir,{recursive:true,force:true});}
