// Expand deterministic, public, first-party pronunciation packs at build time.
// Every filename and digest must match the authored vocabulary manifest.
const fs=require('node:fs/promises');
const path=require('node:path');
const JSZip=require('jszip');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'public/assets/course-pronunciation-v1');
const assetDir=path.join(root,'public/assets');
(async()=>{
 const authored=await fs.readFile(path.join(root,'src/content/englishCurriculumExpansion.ts'),'utf8');
 const expected=new Set([...authored.matchAll(/^\s*\['([a-z-]+)','([^']+)','\/[^']+\/',/gm)].map(x=>'work-'+x[1]+'.mp3'));
 const manifest=JSON.parse(await fs.readFile(path.join(root,'src/content/coursePronunciationPacks.json'),'utf8'));
 if(expected.size!==60||Object.keys(manifest).length!==2)throw Error('Course pronunciation manifest mismatch');
 const clips=new Map();
 for(const [pack,entries] of Object.entries(manifest)){
  if(!/^course-en-expansion-[12]\.zip$/.test(pack))throw Error('Invalid pack name');
  const bytes=await fs.readFile(path.join(assetDir,pack));
  if(bytes.length>750*1024)throw Error('Course pack too large');
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
  if(Object.keys(entries).length!==Object.keys(zip.files).length)throw Error('Unexpected zip entry');
  for(const [file,digest] of Object.entries(entries)){
   if(!/^work-[a-z-]+\.mp3$/.test(file)||!expected.has(file)||clips.has(file)||!/^[a-f0-9]{64}$/.test(digest))throw Error('Unknown or duplicate audio file '+file);
   const item=zip.file(file);
   if(!item||item.dir||item.unsafeOriginalName!==file)throw Error('Unsafe or missing zip entry '+file);
   const audio=await item.async('nodebuffer');
   if(audio.length<=2000||audio.length>100000||audio.subarray(0,3).toString()!=='ID3'||createHash('sha256').update(audio).digest('hex')!==digest)throw Error('Invalid MP3 '+file);
   clips.set(file,audio);
  }
 }
 if(clips.size!==expected.size)throw Error('Missing course clips');
 // Validate both packs before writing any file; never remove existing original clips.
 await fs.mkdir(output,{recursive:true});
 for(const [file,audio] of clips)await fs.writeFile(path.join(output,file),audio);
 console.log('Prepared '+clips.size+' expanded English course MP3s (Bella)');
})().catch(err=>{console.error(err);process.exit(1)});
