import index from '../content/pronunciationBankIndex.json';
import extra from '../content/englishCoursePronunciationExtraIndex.json';

const manifest:Record<string,Record<string,string>>=index;
const normalize=(text:string)=>text.normalize('NFKC').trim().toLowerCase().replace(/’/g,"'").replace(/[。.!?！？]+$/u,'').trim();
const specialJapanese=new Set(['もったいない','勿体ない','勿体無い']);

// Exact lookup in an authored public catalogue; never send a learner's text to an API.
export function pronunciationSource(text:string,lang:string){
  if(lang==='en'){
    const exact=text.normalize('NFC').trim();
    const entries:Record<string,string>=extra.en;
    if(Object.prototype.hasOwnProperty.call(entries,exact))return {url:`/assets/course-pronunciation-v3-extra/en/${entries[exact]}`};
  }
  const key=normalize(text);
  if(lang==='ja'&&specialJapanese.has(key))return {url:'/assets/pronunciation-mottainai-v3.mp3'};
  const entries=manifest[lang];
  if(entries&&Object.prototype.hasOwnProperty.call(entries,key))return {url:`/assets/pronunciation-v3/${lang}/${entries[key]}`};
  return undefined;
}
