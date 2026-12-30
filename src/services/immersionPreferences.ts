import {immersionCategories,immersionCategory,immersionClips,orderImmersionCatalogue,type ImmersionCategory,type ImmersionClip} from '../content/immersionClips';
import type {DailyPair,DailyLanguage} from '../content/dailyPhrases';

export type ImmersionSignal='finish'|'replay'|'save'|'skip';
export type ImmersionPreferences={seenIntro:boolean;interests:ImmersionCategory[];affinity:Partial<Record<ImmersionCategory,number>>};
export const initialImmersionPreferences=():ImmersionPreferences=>({seenIntro:false,interests:[],affinity:{}});
const storageKey=(owner:string,pair:DailyPair)=>owner?'sumitomo.immersion.preferences.v1:'+encodeURIComponent(owner)+':'+pair.native+':'+pair.target:null;
const weightLimit=5;
const clamp=(weight:number)=>Math.max(-weightLimit,Math.min(weightLimit,weight));
export function readImmersionPreferences(owner:string,pair:DailyPair):ImmersionPreferences {
 const key=storageKey(owner,pair);
 if(!key)return initialImmersionPreferences();
 try{
  const raw=JSON.parse(localStorage.getItem(key)??'null');if(!raw||typeof raw!=='object')return initialImmersionPreferences();
  // Old classroom-only topics were retired. A prior hobby-only choice must not
  // strand learners at an empty feed when the replacement catalogue arrives.
  const active=new Set(immersionClips.filter(c=>c.language===pair.target&&!c.archived&&!c.unavailable).map(immersionCategory));
  let interests=Array.isArray(raw.interests)?immersionCategories.filter((category,index)=>raw.interests.includes(category)&&(index<6||active.has(category))):[];
  // Review catalogue replaced the motion comics; reset a stale, empty selection once.
  if(raw.catalogueVersion!==2&&raw.seenIntro===true&&interests.length&&!interests.some(category=>active.has(category)))interests=[];
  const affinity:ImmersionPreferences['affinity']={};
  for(const category of immersionCategories){const value=raw.affinity?.[category];if(typeof value==='number'&&Number.isFinite(value))affinity[category]=clamp(value);}
  return {seenIntro:raw.seenIntro===true,interests,affinity};
 }catch{return initialImmersionPreferences();}
}
export function writeImmersionPreferences(owner:string,pair:DailyPair,preferences:ImmersionPreferences){
 const key=storageKey(owner,pair);if(!key)return;
 try{localStorage.setItem(key,JSON.stringify({...preferences,catalogueVersion:2}));}catch{/* private mode or unavailable storage; this session still works */}
}
export function applyImmersionSignal(preferences:ImmersionPreferences,clip:ImmersionClip,signal:ImmersionSignal):ImmersionPreferences {
 // Do not infer interests from imported, replayed archived, or unavailable clips.
 // Aggregated category scores only: no clip IDs, exact viewing history, or timestamps.
 if(clip.imported||clip.archived||clip.unavailable)return preferences;
 const category=immersionCategory(clip);
 const weight:Record<ImmersionSignal,number>={finish:1,replay:1.5,save:2,skip:-.6};
 return {...preferences,affinity:{...preferences.affinity,[category]:clamp((preferences.affinity[category]??0)+weight[signal])}};
}
// A bounded, tab-memory-only list avoids restarting at the same clip whenever
// the learner changes interests or reopens Immersion. Never written to storage.
const recentSessions=new Map<string,string[]>();
export function recentImmersionClips(owner:string,pair:DailyPair):string[]{return [...(recentSessions.get(storageKey(owner,pair)??'')??[])];}
export function rememberImmersionClip(owner:string,pair:DailyPair,clip:ImmersionClip){
 const key=storageKey(owner,pair);if(!key||clip.imported||clip.archived||clip.unavailable)return;
 const previous=recentSessions.get(key)??[];recentSessions.delete(key);recentSessions.set(key,[...previous.filter(id=>id!==clip.id),clip.id].slice(-128));
 while(recentSessions.size>8)recentSessions.delete(recentSessions.keys().next().value!);
}
const entertainment=new Set<ImmersionCategory>(['Horror games','Gaming','VTubers','Anime','Comedy & TV','Lifestyle']);
function isEntertainment(clip:ImmersionClip){
 // Explicit entertainment topics or classifications supplied by a curator.
 // A daily life lesson or NASA/PCC interview never becomes an entertainment
 // clip merely because it mentions movies, hobbies or people.
 return entertainment.has(immersionCategory(clip));
}
/** Stable for a viewing session. Re-rank on entering/changing the feed, never mid-swipe. */
export function recommendImmersion(clips:ImmersionClip[],target:DailyLanguage,preferences:ImmersionPreferences,mode:'feed'|'explore',recent:readonly string[]=[]):ImmersionClip[]{
 const ordered=orderImmersionCatalogue(clips,target);
 const wanted=mode==='feed'?new Set(preferences.interests):new Set<ImmersionCategory>();
 const matching=ordered.filter(c=>!wanted.size||wanted.has(immersionCategory(c)));
 // An explicitly selected category never silently degrades to unrelated lessons.
 const pool=matching;
 const watched=new Set(recent);
 const fresh=pool.filter(c=>!watched.has(c.id)),seen=pool.filter(c=>watched.has(c.id));
 const presenter=(clip:ImmersionClip)=>clip.credit.split(' / ')[0];
 const results:ImmersionClip[]=[];
 // Entertainment-first for both surfaces: Explore ignores preference score and
 // chosen categories but still surfaces interesting videos before lesson content.
 for(const tier of [fresh.filter(isEntertainment),fresh.filter(c=>!isEntertainment(c)),seen.filter(isEntertainment),seen.filter(c=>!isEntertainment(c))]){
  const groups=new Map<ImmersionCategory,ImmersionClip[]>();
  for(const clip of tier){const category=immersionCategory(clip),group=groups.get(category)??[];group.push(clip);groups.set(category,group);}
  const groupOrder=[...groups.keys()].sort((a,b)=>mode==='feed'?(preferences.affinity[b]??0)-(preferences.affinity[a]??0):0);
  // One clip per category per round. Within each category avoid consecutive
  // videos from the same source recording whenever another source exists.
  while(groupOrder.some(key=>groups.get(key)!.length))for(const key of groupOrder){
   const group=groups.get(key)!;if(!group.length)continue;
   const previous=results.at(-1),source=previous?.sourcePage;
   const distinctPresenter=previous?group.findIndex(c=>c.sourcePage!==source&&presenter(c)!==presenter(previous)):-1;
   const distinctSource=source?group.findIndex(c=>c.sourcePage!==source):-1;
   results.push(group.splice(Math.max(0,distinctPresenter>=0?distinctPresenter:distinctSource),1)[0]);
  }
 }
 return results;
}
/** Count continuous playback only; a seek cannot manufacture a completion. */
export function immersionWatchDelta(lastMs:number,nextMs:number,playing:boolean){const delta=nextMs-lastMs;return playing&&delta>0&&delta<=1500?delta:0;}
