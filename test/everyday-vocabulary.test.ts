// @vitest-environment jsdom
import {describe,it,expect,beforeEach} from 'vitest';
import {readFileSync} from 'node:fs';
import {everydayVocabularyDecks,everydayMeaningChoices} from '../src/content/everydayVocabularyDecks';
import {coursesFor,workVocabulary} from '../src/content/courseCatalog';
import {courseSnapshot,courseProgressKey,dailyQuestionCount,recordCourseAnswer,recordDailyAnswer,readCourseProgress,vocabularyReviewDue} from '../src/services/learningProgress';
const owner='alice',pair={native:'ja',target:'en'} as const,other={native:'en',target:'ja'} as const;
beforeEach(()=>{localStorage.clear();localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));});
describe('ready-made everyday vocabulary decks',()=>{
 it('has 18 original themed decks and 216 distinct entries, separate from existing work English',()=>{
  const words=everydayVocabularyDecks.flatMap(d=>d.items);
  expect(everydayVocabularyDecks).toHaveLength(18);expect(everydayVocabularyDecks.every(d=>d.items.length===12)).toBe(true);
  expect(words).toHaveLength(216);expect(new Set(words.map(w=>w.id)).size).toBe(216);expect(new Set(words.map(w=>w.word)).size).toBe(216);
  const old=new Set(workVocabulary.flatMap(d=>d.items.map(w=>w.word.toLowerCase())));
  for(const w of words){expect(old.has(w.word.toLowerCase())).toBe(false);expect(w.example).toMatch(/[A-Za-z]/);expect(w.exampleJa).toMatch(/[ぁ-んァ-ン一-龯]/);expect(w.tip).toMatch(/[ぁ-んァ-ン一-龯]/);expect(w.meaning).toMatch(/[ぁ-んァ-ン一-龯]/);}
  const manifest=JSON.parse(readFileSync('docs/everyday-vocabulary-utterances.json','utf8'));expect(manifest.en).toEqual(words.map(w=>w.word));
  for(const native of ['ja','en','es'] as const)for(const target of ['ja','en','es'] as const)if(native!==target){
   expect(coursesFor({native,target}).some(c=>c.id==='everyday-vocabulary')).toBe(native==='ja'&&target==='en');
   expect(coursesFor({native,target}).some(c=>c.id==='japanese-foundations')).toBe(native==='en'&&target==='ja');
  }
  expect(coursesFor(pair).find(c=>c.id==='everyday-vocabulary')?.total).toBe(216);
 });
 it('has distinct contextual alternatives for every entry and never offers known near-equivalents as wrong choices',()=>{
  for(const d of everydayVocabularyDecks){
   expect(new Set(d.items.map(w=>w.meaning)).size).toBe(12);
   for(const w of d.items){
    for(const random of [()=>0,()=>.5,()=>.99999]){
     const choices=everydayMeaningChoices(d,w,random);
     expect(new Set(choices).size).toBe(4);expect(choices).toContain(w.meaning);
    }
   }
  }
  const planning=everydayVocabularyDecks.find(d=>d.id==='planning')!;
  const a=planning.items.find(w=>w.word==='in advance')!,b=planning.items.find(w=>w.word==='ahead of time')!;
  for(const random of [()=>0,()=>.2,()=>.5,()=>.99999])expect(everydayMeaningChoices(planning,a,random)).not.toContain(b.meaning);
 });
 it('stores only explicit practice evidence, schedules due reviews, and scopes it by pair/account',()=>{
  const id=everydayVocabularyDecks[0].items[0].id,now=Date.now();
  expect(courseSnapshot(owner,pair,'everyday-vocabulary')).toMatchObject({completed:0,total:216,due:0,attempted:0});
  recordCourseAnswer(owner,'everyday-vocabulary',id,false,now);recordDailyAnswer(owner,pair,`everyday-vocabulary:${id}`,now);
  expect(courseSnapshot(owner,pair,'everyday-vocabulary')).toMatchObject({completed:0,weak:1,due:1,attempted:1,recommendedReview:true});
  recordCourseAnswer(owner,'everyday-vocabulary',id,true,now);recordDailyAnswer(owner,pair,`everyday-vocabulary:${id}`,now);
  expect(courseSnapshot(owner,pair,'everyday-vocabulary')).toMatchObject({completed:1,weak:0,due:0,attempted:1});
  expect(dailyQuestionCount(owner,pair,now)).toBe(1);expect(dailyQuestionCount(owner,other,now)).toBe(0);
  expect(vocabularyReviewDue(readCourseProgress(owner,'everyday-vocabulary'),id,now+86400000)).toBe(true);
  expect(readCourseProgress(owner,'work-vocabulary')).toEqual({});expect(readCourseProgress('other','everyday-vocabulary')).toEqual({});
  expect(courseSnapshot(owner,other,'everyday-vocabulary').total).toBe(0);
  expect(()=>recordCourseAnswer('other','everyday-vocabulary',id,true)).toThrow();
  expect(()=>recordCourseAnswer(owner,'everyday-vocabulary','not-our-word',true)).toThrow();
  localStorage.setItem(courseProgressKey(owner,'everyday-vocabulary'),'{invalid}');expect(readCourseProgress(owner,'everyday-vocabulary')).toEqual({});
 });
});
