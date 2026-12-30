// @vitest-environment jsdom
import {describe,it,expect,beforeEach} from 'vitest';
import {immersionCategory,immersionClips,legacyImmersionClips,type ImmersionClip} from '../src/content/immersionClips';
import {applyImmersionSignal,immersionWatchDelta,initialImmersionPreferences,readImmersionPreferences,recommendImmersion,recentImmersionClips,rememberImmersionClip,writeImmersionPreferences} from '../src/services/immersionPreferences';
const pair={native:'ja',target:'en'} as const;
const base=legacyImmersionClips.find(c=>c.id==='en-john-intro')!;
const clip=(id:string,topic:string,category?:ImmersionClip['category'],sourcePage=id):ImmersionClip=>({...base,id,topic,category,sourcePage});
const examples=[clip('lecture','Daily life'),clip('gaming-a','Gameplay','Gaming','creator-a'),clip('gaming-b','Gameplay','Gaming','creator-a'),clip('anime-a','Anime','Anime','creator-b'),clip('horror','Horror games','Horror games','creator-c'),clip('gaming-c','Gameplay','Gaming','creator-d'),clip('teacher','Work & daily life'),{...clip('hidden','Anime'),archived:true},{...clip('not-available','Anime'),unavailable:true},{...clip('japanese','Anime'),language:'ja' as const}];
beforeEach(()=>localStorage.clear());
describe('interest-based immersion feed',()=>{
 it('uses explicit entertainment category and conservative topic inference',()=>{
  expect(immersionCategory(clip('a','Horror gaming'))).toBe('Horror games');
  expect(immersionCategory(clip('a','NIJISANJI'))).toBe('VTubers');
  expect(immersionCategory(clip('a','Short sitcom'))).toBe('Comedy & TV');
  expect(immersionCategory(clip('a','Daily life'))).toBe('Daily life');
  expect(immersionCategory(clip('a','Movies & technology'))).toBe('Interests & hobbies');
 });
 it('keeps entertainment ahead of lessons, rotates categories and all valid clips',()=>{
  const result=recommendImmersion(examples,'en',initialImmersionPreferences(),'feed');
  expect(result.map(c=>c.id).slice(0,3)).toEqual(['gaming-a','anime-a','horror']);
  expect(result.map(c=>c.id).slice(0,5).sort()).toEqual(['anime-a','gaming-a','gaming-b','gaming-c','horror']);
  expect(result.map(c=>c.id).sort()).toEqual(['anime-a','gaming-a','gaming-b','gaming-c','horror','lecture','teacher']);
  expect(result[3].sourcePage).not.toBe(result[4].sourcePage);
 });
 it('filters For You by chosen interests without narrowing general Explore',()=>{
  const preferences={...initialImmersionPreferences(),interests:['Gaming' as const],affinity:{Gaming:5}};
  expect(recommendImmersion(examples,'en',preferences,'feed').map(c=>c.id)).toEqual(['gaming-a','gaming-c','gaming-b']);
  expect(recommendImmersion(examples,'en',preferences,'explore')).toEqual(recommendImmersion(examples,'en',initialImmersionPreferences(),'explore'));
 });
 it('learns from bounded category-only signals and ignores imported, unavailable and archived clips',()=>{
  let preferences=initialImmersionPreferences();
  const horror=examples.find(c=>c.id==='horror')!,gaming=examples[1];
  preferences=applyImmersionSignal(preferences,horror,'finish');
  preferences=applyImmersionSignal(preferences,horror,'save');
  preferences=applyImmersionSignal(preferences,gaming,'skip');
  expect(recommendImmersion(examples,'en',preferences,'feed')[0].id).toBe('horror');
  expect(recommendImmersion(examples,'en',preferences,'explore')[0].id).toBe('gaming-a');
  for(let i=0;i<20;i++)preferences=applyImmersionSignal(preferences,horror,'replay');
  expect(preferences.affinity['Horror games']).toBe(5);
  expect(applyImmersionSignal(preferences,{...gaming,imported:true},'save')).toBe(preferences);
  expect(applyImmersionSignal(preferences,{...gaming,archived:true},'save')).toBe(preferences);
  expect(applyImmersionSignal(preferences,{...gaming,unavailable:true},'save')).toBe(preferences);
  expect(Object.keys(preferences.affinity).sort()).toEqual(['Gaming','Horror games']);
 });
 it('puts unseen matching clips first without introducing unrelated videos',()=>{
  const preferences={...initialImmersionPreferences(),interests:['Gaming' as const]};
  expect(recommendImmersion(examples,'en',preferences,'feed',['gaming-a','gaming-c']).map(c=>c.id)).toEqual(['gaming-b','gaming-c','gaming-a']);
  expect(recommendImmersion(examples,'en',preferences,'feed',['gaming-a','gaming-b','gaming-c']).length).toBe(3);
 });
 it('tracks only ephemeral scoped clip recency, not persistent history',()=>{
  const owner='fresh-feed-owner';
  rememberImmersionClip(owner,pair,examples[1]);rememberImmersionClip(owner,pair,examples[2]);rememberImmersionClip(owner,pair,examples[1]);
  expect(recentImmersionClips(owner,pair)).toEqual(['gaming-b','gaming-a']);
  expect(recentImmersionClips(owner,{native:'en',target:'ja'})).toEqual([]);
  expect(recentImmersionClips('other-owner',pair)).toEqual([]);
  expect(localStorage.getItem('sumitomo.immersion.preferences.v1:'+owner+':ja:en')).toBeNull();
 });
 it('filters the real English hobby catalogue without other categories or duplicate ids',()=>{
  const preferences={...initialImmersionPreferences(),interests:['Interests & hobbies' as const]};
  const hobby=recommendImmersion(legacyImmersionClips,'en',preferences,'feed');
  expect(hobby.length).toBe(9);expect(hobby.every(c=>immersionCategory(c)==='Interests & hobbies')).toBe(true);
  expect(new Set(hobby.map(c=>c.id)).size).toBe(hobby.length);
  expect(recommendImmersion(legacyImmersionClips,'en',preferences,'feed',[hobby[0].id])[0].id).not.toBe(hobby[0].id);
 });
 it('keeps every old clip out of discovery after the entertainment reset',()=>{
  const archivedIds=new Set(legacyImmersionClips.map(c=>c.id));
  for(const lang of ['en','ja'] as const)for(const mode of ['feed','explore'] as const)expect(recommendImmersion(immersionClips,lang,initialImmersionPreferences(),mode).every(c=>!archivedIds.has(c.id))).toBe(true);
 });
 it('shows no matches when none of the chosen interests are available',()=>{
  expect(recommendImmersion(examples,'en',{...initialImmersionPreferences(),interests:['VTubers']},'feed')).toHaveLength(0);
 });
 it('persists preferences individually per learner and language direction, and sanitizes invalid storage',()=>{
  const preferences={seenIntro:true,interests:['Anime' as const],affinity:{Anime:4}};
  writeImmersionPreferences('learner-a',pair,preferences);
  expect(readImmersionPreferences('learner-a',pair)).toEqual(preferences);
  expect(readImmersionPreferences('learner-b',pair)).toEqual(initialImmersionPreferences());
  expect(readImmersionPreferences('learner-a',{native:'en',target:'ja'})).toEqual(initialImmersionPreferences());
  writeImmersionPreferences('',pair,preferences);
  expect(readImmersionPreferences('',pair)).toEqual(initialImmersionPreferences());
  const key='sumitomo.immersion.preferences.v1:learner-a:ja:en';
  localStorage.setItem(key,JSON.stringify({seenIntro:'yes',interests:['Anime','bogus'],affinity:{Anime:100,Daily:1,Gaming:'no'}}));
  expect(readImmersionPreferences('learner-a',pair)).toEqual({seenIntro:false,interests:['Anime'],affinity:{Anime:5}});
  localStorage.setItem(key,'broken');
  expect(readImmersionPreferences('learner-a',pair)).toEqual(initialImmersionPreferences());
 });
 it('migrates formerly available but now empty filters once',()=>{
  const key='sumitomo.immersion.preferences.v1:review-owner:ja:en';localStorage.setItem(key,JSON.stringify({seenIntro:true,interests:['Anime'],affinity:{}}));expect(readImmersionPreferences('review-owner',pair).interests).toEqual([]);writeImmersionPreferences('review-owner',pair,{seenIntro:true,interests:['Anime'],affinity:{}});expect(readImmersionPreferences('review-owner',pair).interests).toEqual(['Anime']);
 });
 it('clears retired classroom-only interests on entry but preserves planned entertainment',()=>{
  const owner='legacy-hobby-preference';
  writeImmersionPreferences(owner,pair,{seenIntro:true,interests:['Interests & hobbies'],affinity:{}});
  expect(readImmersionPreferences(owner,pair).interests).toEqual([]);
  writeImmersionPreferences(owner,pair,{seenIntro:true,interests:['Interests & hobbies','Anime','VTubers'],affinity:{}});
  expect(readImmersionPreferences(owner,pair).interests.sort()).toEqual(['Anime','VTubers']);
 });
 it('only accumulates small forward playback increments, never pause or seek jumps',()=>{
  expect(immersionWatchDelta(100,300,true)).toBe(200);
  expect(immersionWatchDelta(300,100,true)).toBe(0);
  expect(immersionWatchDelta(300,5000,true)).toBe(0);
  expect(immersionWatchDelta(300,500,false)).toBe(0);
 });
});
