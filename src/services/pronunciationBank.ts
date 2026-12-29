import index from '../content/pronunciationBankIndex.json';

const manifest:Record<string,Record<string,string>>=index;
const archives=new Map<string,Promise<import('jszip')>>();
const clips=new Map<string,Promise<Blob>>();
const normalize=(text:string)=>text.normalize('NFKC').trim().toLowerCase().replace(/’/g,"'").replace(/[。.!?！？]+$/u,'').trim();
const specialJapanese=new Set(['もったいない','勿体ない','勿体無い']);

// Exact lookup in an authored public catalogue; never send a learner's text to an API.
export function pronunciationSource(text:string,lang:string){
  const key=normalize(text);
  if(lang==='ja'&&specialJapanese.has(key))return {url:'/assets/pronunciation-mottainai-v2.mp3'};
  const entries=manifest[lang];
  if(entries&&Object.prototype.hasOwnProperty.call(entries,key))return {archive:lang,file:entries[key]};
  return undefined;
}
function archiveFor(lang:string){
  let pending=archives.get(lang);
  if(!pending){
    pending=(async()=>{
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),15000);
      try{
        const response=await fetch(`/assets/pronunciation-${lang}-v2.zip`,{signal:controller.signal});
        if(!response.ok)throw Error('Missing audio pack');
        const bytes=await response.arrayBuffer();
        if(bytes.byteLength>6_000_000)throw Error('Invalid audio pack');
        const {default:JSZip}=await import('jszip');
        return await JSZip.loadAsync(bytes);
      }finally{clearTimeout(timer);}
    })();
    archives.set(lang,pending);
    void pending.catch(()=>{if(archives.get(lang)===pending)archives.delete(lang);});
  }
  return pending;
}
export function preparePronunciation(text:string,lang:string):Promise<Blob>|undefined{
  const source=pronunciationSource(text,lang);
  if(!source?.archive||!source.file)return undefined;
  const {archive,file}=source,key=archive+':'+file;
  let pending=clips.get(key);
  if(!pending){
    pending=archiveFor(archive).then(async zip=>{
      const entry=zip.file(file);
      if(!entry)throw Error('Missing pronunciation');
      const bytes=await entry.async('arraybuffer');
      if(!bytes.byteLength||bytes.byteLength>250_000)throw Error('Invalid pronunciation');
      return new Blob([bytes],{type:'audio/mpeg'});
    });
    clips.set(key,pending);
    void pending.catch(()=>{if(clips.get(key)===pending)clips.delete(key);});
  }
  return pending;
}
