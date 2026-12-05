import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawnSync} from 'node:child_process';import {combineInvites} from './invites.mjs';
for(const k of ['CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID','ROOTTRAINER_INVITES','TRIVIA_ADMIN_KEY'])if(!process.env[k])throw Error('Missing production secret '+k);
const invites=combineInvites(process.env.ROOTTRAINER_INVITES,process.env.ROOTTRAINER_INVITES_EXTRA);
if(process.env.TRIVIA_ADMIN_KEY.length<32)throw Error('Admin key too short.');
const dir=mkdtempSync(join(tmpdir(),'roottrainer-'));try{const file=join(dir,'secrets.json');writeFileSync(file,JSON.stringify({ROOTTRAINER_INVITES:invites,TRIVIA_ADMIN_KEY:process.env.TRIVIA_ADMIN_KEY}),{mode:0o600});const out=spawnSync('npx',['wrangler','deploy','--secrets-file',file],{stdio:'inherit',env:process.env});if(out.status!==0)process.exitCode=1;}finally{rmSync(dir,{recursive:true,force:true});}
