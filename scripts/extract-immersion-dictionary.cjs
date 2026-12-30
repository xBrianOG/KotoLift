// Static dictionary assets are archived in the repository to keep Git transfers compact.
// Extraction is local; no network, API calls or credentials are required.
const fs=require('node:fs/promises');
const path=require('node:path');
const JSZip=require('jszip');
const base=path.join(__dirname,'..','public','assets','immersion','dictionary');
(async()=>{
 for(const lang of ['en','ja'])for(let n=0;n<8;n++){
  const zip=await JSZip.loadAsync(await fs.readFile(path.join(base,`${lang}-pack-${n}.zip`)),{checkCRC32:true});
  const names=Array.from({length:8},(_,i)=>`${lang}-${n*8+i}.json`);
  if(Object.keys(zip.files).length!==names.length||names.some(name=>!zip.file(name)))throw Error(`Invalid dictionary archive ${lang}-${n}`);
  for(const name of names){const bytes=await zip.file(name).async('nodebuffer');const data=JSON.parse(bytes.toString('utf8'));if(typeof data!=='object'||!data||Array.isArray(data))throw Error(`Invalid dictionary shard ${name}`);await fs.writeFile(path.join(base,name),bytes);}
 }
 console.log('Immersion dictionaries extracted (128 shards)');
})().catch(err=>{console.error(err.message);process.exit(1);});
