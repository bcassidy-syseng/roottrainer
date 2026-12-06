import {readFileSync,readdirSync} from 'node:fs';
import {join,relative} from 'node:path';
const root=new URL('../',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('docs/content-provenance.json',root),'utf8'));
const read=p=>readFileSync(new URL(p,root),'utf8');
const errors=[],pending=[];
const banks=readdirSync(new URL('questions/curated/',root)).filter(f=>f.endsWith('.json'));
for(const file of banks){
 const id=file.slice(0,-5),entry=manifest.banks[id],data=JSON.parse(read('questions/curated/'+file)),rows=Array.isArray(data)?data:data.questions;
 if(!entry){errors.push('Unregistered question bank: '+id);continue;}
 if(!Array.isArray(rows)){errors.push('Invalid bank: '+id);continue;}
 if(rows.length!==entry.count)errors.push('Update provenance count and review for '+id);
 for(const q of rows)if(typeof q.source!=='string'||!/^https:\/\/[^/?#]+(?:[/?#]|$)/i.test(q.source))errors.push('Missing HTTPS source: '+q.id);
 if(entry.rightsReview!=='approved')pending.push('Bank: '+id);
}
for(const id of Object.keys(manifest.banks))if(!banks.includes(id+'.json'))errors.push('Missing registered bank: '+id);
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);}
const publicDir=new URL('public/',root);
for(const file of walk(publicDir.pathname)){
 const p='public/'+relative(publicDir.pathname,file).replaceAll('\\','/');
 if(!/\.(png|jpe?g|webp|gif|svg|wav|mp3|ogg|flac|woff2?|ttf|otf|avif|ico|mp4|webm)$/i.test(p))continue;
 const entry=manifest.publicMedia[p]||manifest.pendingMedia[p];
 if(!entry)errors.push('Unregistered public media: '+p);
 else if(entry.rightsReview!=='approved')pending.push('Media: '+p);
}
for(const file of walk(publicDir.pathname)){
 const p='public/'+relative(publicDir.pathname,file).replaceAll('\\','/');
 const entry=manifest.pendingCode?.[p];
 if(entry&&entry.rightsReview!=='approved')pending.push('Code: '+p);
}
const lock=JSON.parse(read('package-lock.json')),entries=Object.entries(lock.packages).filter(([p])=>p);
const licenses={};
for(const [p,v] of entries){if(!v.license)errors.push('Missing dependency license metadata: '+p);else licenses[v.license]=(licenses[v.license]||0)+1;}
if(entries.length!==manifest.dependencies.entries||lock.lockfileVersion!==manifest.dependencies.lockfileVersion||JSON.stringify(Object.entries(licenses).sort())!==JSON.stringify(Object.entries(manifest.dependencies.licenses).sort()))errors.push('Dependency inventory changed; review manifest');
if(manifest.dependencies.rightsReview!=='approved')pending.push('Dependency distribution review');
if(!read('public/third-party-notices.txt').includes('Project Nayuki'))errors.push('Missing QR notice');
for(const item of errors)console.error(item);
console.log('Provenance inventory:',banks.length,'banks;',entries.length,'dependency entries;',pending.length,'pending rights checks');
if(process.argv.includes('--release')){
 for(const item of pending)console.error('Pending: '+item);
 if(pending.length)errors.push('Rights approval incomplete');
}
if(errors.length)process.exitCode=1;
