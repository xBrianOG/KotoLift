import type {DailyLanguage} from '../content/dailyPhrases';
export type Cue={id:string;startMs:number;endMs:number;text:string};
export const MAX_SUBTITLE_BYTES=2_000_000;
export const MAX_CUES=10_000;
const timestamp=(value:string):number=>{
 const m=/^(?:(\d{1,3}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(value);
 return m?Number(m[1]||0)*3600000+Number(m[2])*60000+Number(m[3])*1000+Number(m[4]):-1;
};
function plainText(value:string){
 // Strip standard SRT/VTT formatting, including inline VTT timestamps. React renders the result as text.
 return value.replace(/<\/?(?:[\w:.]+)(?:\s+[^>]*)?>|<\d{2}:\d{2}(?::\d{2})?\.\d{3}>/gu,'').replace(/&(amp|lt|gt|nbsp|lrm|rlm|quot|apos);/g,(_,name:string)=>({amp:'&',lt:'<',gt:'>',nbsp:' ',lrm:'',rlm:'',quot:'"',apos:"'"}[name]??'')).replace(/\s+/gu,' ').trim();
}
export function parseSubtitles(raw:string):Cue[]{
 if(new TextEncoder().encode(raw).byteLength>MAX_SUBTITLE_BYTES)throw Error('Subtitle file is too large.');
 const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 const result:Cue[]=[];
 for(const block of text.split(/\n\s*\n/)){
  const lines=block.trim().split('\n');
  if(/^(WEBVTT|NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(lines[0]))continue;
  const i=lines.findIndex(line=>line.includes('-->'));if(i<0||i>1)continue;
  const match=/^\s*(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/.exec(lines[i]);if(!match)continue;
  const startMs=timestamp(match[1]),endMs=timestamp(match[2]);
  const content=plainText(lines.slice(i+1).join(' '));
  if(startMs<0||endMs<=startMs||!content||content.length>2000)continue;
  result.push({id:`cue-${result.length}`,startMs,endMs,text:content});
  if(result.length>MAX_CUES)throw Error('Subtitle file has too many lines.');
 }
 if(!result.length)throw Error('No valid timed subtitles found. Use an SRT or WebVTT file.');
 return result.sort((a,b)=>a.startMs-b.startMs||a.endMs-b.endMs);
}
export function findCueAt(cues:readonly Cue[],ms:number):Cue|undefined{
 // Find the latest starting cue, then handle overlapping captions correctly.
 let lo=0,hi=cues.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(cues[mid].startMs<=ms)lo=mid+1;else hi=mid;}
 for(let i=lo-1;i>=0;i--)if(ms<cues[i].endMs)return cues[i];
 return undefined;
}
export function alignedTranslation(cue:Cue,translations:readonly Cue[]):string{
 return translations.filter(row=>Math.min(row.endMs,cue.endMs)-Math.max(row.startMs,cue.startMs)>0).map(row=>row.text).join(' ');
}
export function formatTime(ms:number){const s=Math.max(0,Math.floor(ms/1000));const h=Math.floor(s/3600),m=Math.floor(s/60)%60;return `${h?`${h}:`:''}${String(m).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
export function youtubeId(input:string):string|null{
 try{
  const u=new URL(input.trim());if(u.protocol!=='https:'||u.port||u.username||u.password)return null;
  const host=u.hostname.toLowerCase();let id='';
  if(host==='youtu.be')id=u.pathname.slice(1);
  else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host)){
   if(u.pathname==='/watch')id=u.searchParams.get('v')||'';
   else id=/^\/(?:shorts|embed|live)\/([\w-]+)\/?$/.exec(u.pathname)?.[1]||'';
  }
  return /^[\w-]{11}$/.test(id)?id:null;
 }catch{return null;}
}
export function youtubeTimestampLink(id:string,ms:number){if(!/^[\w-]{11}$/.test(id))throw Error('Invalid video');return `https://www.youtube.com/watch?v=${id}&t=${Math.max(0,Math.floor(ms/1000))}s`;}
export type WordToken={text:string;word:boolean;index:number};
export function splitSubtitle(text:string,language:DailyLanguage):WordToken[]{
 const Segmenter=(Intl as unknown as {Segmenter?:new (lang:string, options:{granularity:'word'})=>{segment(text:string):Iterable<{segment:string;index:number;isWordLike?:boolean}>}}).Segmenter;
 if(Segmenter){
  return Array.from(new Segmenter(language,{granularity:'word'}).segment(text),part=>({text:part.segment,word:!!part.isWordLike,index:part.index}));
 }
 // An older device without the segmenter still offers selectable words/characters.
 return Array.from(text.matchAll(language==='ja'?/[\p{L}\p{N}]|[^\p{L}\p{N}]+/gu:/[\p{L}\p{N}]+(?:['’][\p{L}]+)*|[^\p{L}\p{N}]+/gu),m=>({text:m[0],word:/[\p{L}\p{N}]/u.test(m[0]),index:m.index!}));
}
export type DictionaryEntry={form:string;reading:string;meaning:string};
export const normalizeWord=(word:string)=>word.normalize('NFKC').toLowerCase().replace(/’/g,"'").trim();
export function dictionaryShard(key:string){let n=2166136261;for(let i=0;i<key.length;i++)n=Math.imul(n^key.charCodeAt(i),16777619)>>>0;return n%64;}
const cache=new Map<string,Promise<Record<string,[string,string,string][]>>>();
async function lookupExact(lang:'en'|'ja',word:string):Promise<DictionaryEntry[]>{
 const key=normalizeWord(word);if(!key||key.length>100)return [];
 const path=`/assets/immersion/dictionary/${lang}-${dictionaryShard(key)}.json`;
 let load=cache.get(path);if(!load){load=fetch(path).then(r=>{if(!r.ok)throw Error('Dictionary unavailable');return r.json();});cache.set(path,load);load.catch(()=>cache.delete(path));}
 const data=await load;const rows=Object.prototype.hasOwnProperty.call(data,key)?data[key]:[];return rows.map(([form,reading,meaning])=>({form,reading,meaning}));
}
// Conservative suggestions are explicitly labelled dictionary forms, not contextual translations.
export async function lookupWord(lang:DailyLanguage,text:string):Promise<DictionaryEntry[]>{
 if(lang==='es')return [];
 const word=normalizeWord(text);const exact=await lookupExact(lang,word);if(exact.length)return exact;
 const suggestions:string[]=[];
 if(lang==='en'){
  if(word.endsWith('ies'))suggestions.push(word.slice(0,-3)+'y');
  for(const ending of ['ing','ed','es','s'])if(word.endsWith(ending)&&word.length>ending.length+2){const root=word.slice(0,-ending.length);suggestions.push(root,root+'e');if(root[root.length-1]===root[root.length-2])suggestions.push(root.slice(0,-1));}
 }else{
  const suffixes:[string,string[]][]=[['しました',['する']],['している',['する']],['します',['する']],['ません',['る','う','く','ぐ','す','つ','ぬ','ぶ','む']],['ました',['る','う','く','ぐ','す','つ','ぬ','ぶ','む']],['ます',['る']],['かった',['い']],['ちゃった',['る']],['て',['る']],['た',['る']]];
  for(const [suffix,ends] of suffixes)if(word.endsWith(suffix)&&word.length>suffix.length)for(const e of ends)suggestions.push(word.slice(0,-suffix.length)+e);
 }
 const results=await Promise.all([...new Set(suggestions)].slice(0,12).map(w=>lookupExact(lang,w)));
 return results.flat().slice(0,15);
}

/** Keep raw scholarly dictionary annotations visible, but do not send phonetic metadata to pronunciation. */
export function cardMeaningCandidates(meaning:string,lang:DailyLanguage):string[]{
 return (lang==='en'?meaning.replace(/《[^》]*》|【[^】]*】/gu,'').split(/\s+\/\s+/u):meaning.replace(/\s*\[[^\]]+\]$/u,'').split('; ')).map(m=>m.trim()).filter(m=>m.length>0&&m.length<=500);
}
