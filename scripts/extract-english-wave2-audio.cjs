// Safely expand CRC/digest-verified authored word/practice speech recordings.
const fs=require('node:fs/promises');
const path=require('node:path');
const JSZip=require('jszip');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'public/assets/course-pronunciation-v1');
(async()=>{
 const authored=JSON.parse(await fs.readFile(path.join(root,'src/content/englishWave2AudioEntries.json'),'utf8'));
 const expected=new Map(authored.map(row=>[row.file,row.text]));
 const packs=JSON.parse(await fs.readFile(path.join(root,'src/content/englishWave2AudioPacks.json'),'utf8'));
 if(expected.size!==130||Object.keys(packs).length!==5)throw Error('Wave 2 audio manifest mismatch');
 const clips=new Map();
 for(const [pack,entries] of Object.entries(packs)){
  if(!/^course-en-wave2-[1-5]\.zip$/.test(pack))throw Error('Invalid pack');
  const bytes=await fs.readFile(path.join(root,'public/assets',pack));
  if(bytes.length>750*1024)throw Error('Pack too large');
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
  if(Object.keys(entries).length!==Object.keys(zip.files).length)throw Error('Unexpected zip entry');
  for(const [file,digest] of Object.entries(entries)){
   if(!/^(?:work|listen)-[a-z-]+\.mp3$/.test(file)||!expected.has(file)||clips.has(file)||!/^[a-f0-9]{64}$/.test(digest))throw Error('Unexpected clip '+file);
   const item=zip.file(file);
   if(!item||item.dir||item.unsafeOriginalName!==file)throw Error('Unsafe or missing zip entry '+file);
   const audio=await item.async('nodebuffer');
   const max=file.startsWith('listen-')?250000:100000;
   if(audio.length<=2000||audio.length>max||audio.subarray(0,3).toString()!=='ID3'||createHash('sha256').update(audio).digest('hex')!==digest)throw Error('Invalid MP3 '+file);
   clips.set(file,audio);
  }
 }
 if(clips.size!==expected.size)throw Error('Missing course clips');
 await fs.mkdir(output,{recursive:true});
 for(const [file,audio] of clips)await fs.writeFile(path.join(output,file),audio);
 console.log('Prepared '+clips.size+' second-wave English course MP3s (Bella)');
})().catch(err=>{console.error(err);process.exit(1)});
