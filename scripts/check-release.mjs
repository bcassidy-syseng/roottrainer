import {TERMS_REGISTRY,currentTerms} from '../src/terms.js';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {releaseDigest,validateRelease} from './release-gates.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const approvalPath='docs/release-approval.json';
const git=(args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024});
const files=git(['ls-files','-z','--cached']).split('\0').filter(Boolean);
if(new Set(files).size!==files.length)throw Error('Unmerged index; cannot fingerprint release');
const digest=releaseDigest(files.filter(p=>p!==approvalPath).map(p=>[p,readFileSync(new URL('../'+p.split('/').map(encodeURIComponent).join('/'),import.meta.url))]));
if(process.argv.includes('--digest')){console.log(digest);process.exit(0);}
const review=JSON.parse(readFileSync(new URL('../'+approvalPath,import.meta.url),'utf8'));
const head=git(['rev-parse','HEAD']).trim();
const errors=validateRelease({review,digest,head,approvedSha:process.env.ROOTTRAINER_APPROVED_RELEASE_SHA});
const terms=currentTerms();
if(!terms||review.policyVersion!==terms.version)errors.push('Approved active Terms version must match release policyVersion');
for(const [version,doc] of Object.entries(TERMS_REGISTRY.documents)){
 if(!currentTerms({active:version,documents:TERMS_REGISTRY.documents})||createHash('sha256').update(doc.text,'utf8').digest('hex')!==doc.digest)errors.push('Terms document digest mismatch: '+version);
}
if(git(['status','--porcelain','--untracked-files=no']).trim())errors.push('Tracked working tree is not clean');
// Include ignored files in shipped directories, so a generated or hidden
// asset cannot be deployed without review. .dev.vars is removed separately.
const untracked=git(['ls-files','--others','-z','--','public','src','questions']).split('\0').filter(Boolean);
if(untracked.length)errors.push('Untracked files in shipped directories');
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_SHA!==head)errors.push('Production release must use the reviewed main checkout in GitHub Actions');
const rights=spawnSync(process.execPath,['scripts/check-provenance.mjs','--release'],{cwd:root,stdio:'inherit'});
if(rights.status!==0)errors.push('Strict provenance check failed');
if(errors.length){
 for(const error of errors)console.error(error);
 process.exitCode=1;
}else console.log('Release approval and provenance checks passed for exact checkout. This is not a compliance certification.');
