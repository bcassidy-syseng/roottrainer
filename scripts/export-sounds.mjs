// Optional QA export of the exact PCM used in the app. No runtime dependency.
import '../public/sounds.js';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]||'sound-preview');await mkdir(dir,{recursive:true});
const bank=globalThis.RootTrainerAudio;
for(const name of bank.names)for(let variant=0;variant<bank.variationCount(name);variant++){
 const {rate,samples}=bank.render(name,variant),bytes=Buffer.alloc(44+samples.length*2);
 bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(samples.length*2,40);
 for(let i=0;i<samples.length;i++)bytes.writeInt16LE(Math.round(samples[i]*32767),44+i*2);
 await writeFile(resolve(dir,name+(variant?'-'+(variant+1):'')+'.wav'),bytes);
}
console.log('Exported original RootTrainer cues to '+dir);
