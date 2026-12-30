// Expand verified public packs to ordinary MP3s at build time. The browser
// never downloads a ZIP or constructs a blob URL to play a known phrase.
const fs=require('node:fs/promises');
const path=require('node:path');
const JSZip=require('jszip');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'public/assets/pronunciation-v3');
(async()=>{
 const index=JSON.parse(await fs.readFile(path.join(root,'src/content/pronunciationBankIndex.json'),'utf8'));
 for(const [lang,entries] of Object.entries(index)){
  if(!['en','ja'].includes(lang))throw Error('Unexpected language '+lang);
  const bytes=await fs.readFile(path.join(root,'public/assets',`pronunciation-${lang}-v3.zip`));
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
  const names=new Set(Object.values(entries));
  if(names.size!==Object.keys(zip.files).length)throw Error('Pack does not match manifest '+lang);
  const dir=path.join(output,lang);
  await fs.mkdir(dir,{recursive:true});
  for(const name of names){
   if(!/^[a-f0-9]{20}\.mp3$/.test(name))throw Error('Malformed audio filename');
   const entry=zip.file(name);
   if(!entry)throw Error('Missing audio '+name);
   const audio=await entry.async('nodebuffer');
   if(audio.length<=2000||audio.length>250000||audio.subarray(0,3).toString()!=='ID3')throw Error('Invalid MP3 '+name);
   await fs.writeFile(path.join(dir,name),audio);
  }
  console.log(`Prepared ${names.size} direct ${lang} pronunciation clips`);
 }
})().catch(err=>{console.error(err);process.exit(1);});
