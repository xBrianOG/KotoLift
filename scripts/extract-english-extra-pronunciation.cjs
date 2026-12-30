// Expand verified public course archives to direct audio files at build time.
// No learner data, remote inference, browser ZIP fetch or device voice fallback.
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const JSZip=require('jszip');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'public/assets/course-pronunciation-v3-extra');
const languages=['en'];
const maxPack=750*1024;
const hash=(bytes)=>crypto.createHash('sha256').update(bytes).digest('hex');
const filename=/^[a-f0-9]{20}\.mp3$/;
(async()=>{
  const index=JSON.parse(await fs.readFile(path.join(root,'src/content/englishCoursePronunciationExtraIndex.json'),'utf8'));
  const packManifest=JSON.parse(await fs.readFile(path.join(root,'public/assets/course-pronunciation-v3-extra-packs.json'),'utf8'));
  if(!index||Array.isArray(index)||Object.keys(index).sort().join(',')!=='en'||packManifest.version!==3||!Array.isArray(packManifest.packs)) {
    throw Error('Invalid public course pronunciation manifest');
  }
  const expected={en:new Set(),ja:new Set()};
  for(const lang of languages){
    if(!index[lang]||typeof index[lang]!=='object'||Array.isArray(index[lang]))throw Error('Invalid course language index');
    for(const [text,clip] of Object.entries(index[lang])){
      if(!text||text!==text.normalize('NFC').trim()||!filename.test(clip)||clip!==hash(Buffer.from(text,'utf8')).slice(0,20)+'.mp3'||expected[lang].has(clip)) {
        throw Error('Invalid or conflicting exact course phrase key '+lang);
      }
      expected[lang].add(clip);
    }
  }
  const seen={en:new Set(),ja:new Set()};
  const seenPacks=new Set();
  const staging=output+'.partial-'+process.pid;
  await fs.rm(staging,{recursive:true,force:true});
  try {
    await Promise.all(languages.map(lang=>fs.mkdir(path.join(staging,lang),{recursive:true})));
    for(const pack of packManifest.packs){
      if(!pack||!languages.includes(pack.language)||typeof pack.file!=='string'||
         !new RegExp('^course-pronunciation-v3-extra-'+pack.language+'-[0-9]{3}\\.zip$').test(pack.file)||
         seenPacks.has(pack.file)||!Number.isInteger(pack.bytes)||pack.bytes<=0||pack.bytes>maxPack||
         !/^[a-f0-9]{64}$/.test(pack.sha256)||!Array.isArray(pack.clips)||!pack.clips.length) {
        throw Error('Malformed public course archive metadata');
      }
      seenPacks.add(pack.file);
      const bytes=await fs.readFile(path.join(root,'public/assets',pack.file));
      if(bytes.length!==pack.bytes||hash(bytes)!==pack.sha256)throw Error('Course archive integrity mismatch '+pack.file);
      const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
      const names=new Set(pack.clips);
      if(names.size!==pack.clips.length||names.size!==Object.keys(zip.files).length)throw Error('Archive does not match clip list '+pack.file);
      for(const name of names){
        if(!filename.test(name)||!expected[pack.language].has(name)||seen[pack.language].has(name))throw Error('Unexpected public clip '+name);
        const entry=zip.file(name);
        if(!entry)throw Error('Missing course clip '+name);
        const audio=await entry.async('nodebuffer');
        if(audio.length<=1000||audio.length>350000||audio.subarray(0,3).toString()!=='ID3')throw Error('Invalid course MP3 '+name);
        seen[pack.language].add(name);
        await fs.writeFile(path.join(staging,pack.language,name),audio);
      }
    }
    for(const lang of languages){
      if(seen[lang].size!==expected[lang].size)throw Error('Incomplete pronunciation bank '+lang);
    }
    // This dedicated generated folder contains no hand-authored or learner data.
    await fs.rm(output,{recursive:true,force:true});
    await fs.rename(staging,output);
    console.log(`Prepared ${seen.en.size} supplemental English direct course clips`);
  }catch(error){
    await fs.rm(staging,{recursive:true,force:true});
    throw error;
  }
})().catch(err=>{console.error(err);process.exit(1);});
