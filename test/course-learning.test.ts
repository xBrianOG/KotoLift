// @vitest-environment jsdom
import {beforeEach,describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import JSZip from 'jszip';
import packManifest from '../src/content/coursePronunciationPacks.json';
import wave2Manifest from '../src/content/englishWave2AudioPacks.json';
import {courseSnapshot,courseProgressKey,dailyQuestionCount,recordCourseAnswer,recordDailyAnswer,readCourseProgress,orderedCourseQuestions,shuffleAnswers,vocabularyReviewDue,updateCourseProgress} from '../src/services/learningProgress';
import {coursesFor,readingLessons,workVocabulary} from '../src/content/courseCatalog';
import { countDueReviewPrompts } from '../src/services/dashboardReview';
import { englishLearningPath } from '../src/content/englishLearningPath';
import {emptyPathProgress,pathProgressKey,recordPathAnswer} from '../src/services/englishPathProgress';

const owner='alice',pair={native:'ja',target:'en'} as const,otherPair={native:'en',target:'ja'} as const;
beforeEach(()=>{localStorage.clear();localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));});
describe('original scoped curriculum',()=>{
  it('only offers relevant Japanese-to-English pilots, with honest material counts',()=>{
    expect(coursesFor(pair).map(c=>[c.id,c.total])).toEqual([['daily',42],['everyday-vocabulary',216],['work-vocabulary',200],['reading',36],['listening',10]]);
    for(const native of ['ja','en','es'] as const)for(const target of ['ja','en','es'] as const)if(native!==target&&!(native==='ja'&&target==='en'))expect(coursesFor({native,target}).map(c=>c.id)).toEqual(native==='en'&&target==='ja'?['daily','japanese-foundations']:['daily']);
    for(const lesson of workVocabulary)for(const q of lesson.items){
      expect(new Set(q.options).size).toBe(4);expect(q.options).toContain(q.meaning);expect(q.exampleJa).toMatch(/[ぁ-んァ-ン一-龯]/);expect(q.example.toLowerCase()).toContain(q.word.toLowerCase());
    }
    for(const lesson of readingLessons){
      expect(lesson.questions).toHaveLength(lesson.skill==='grammar'&&!lesson.passageJa?4:3);
      for(const q of lesson.questions){expect(new Set(q.options).size).toBe(4);expect(q.options).toContain(q.answer);expect(q.explanationJa).toMatch(/[ぁ-んァ-ン一-龯]/);}
    }
  });
  it('has unique stable IDs, sixty newly recorded workplace words, and meaningful grammar/reading sets',async()=>{
    const words=workVocabulary.flatMap(l=>l.items),questions=readingLessons.flatMap(l=>l.questions);
    expect(words).toHaveLength(200);
    expect(new Set(words.map(q=>q.id)).size).toBe(200);
    expect(new Set(words.map(q=>q.word)).size).toBe(200);
    expect(new Set(questions.map(q=>q.id)).size).toBe(questions.length);
    expect(readingLessons.filter(l=>l.skill==='grammar')).toHaveLength(22);
    expect(readingLessons.filter(l=>l.skill!=='grammar')).toHaveLength(14);
    const packed=new Set<string>();
    for(const [pack,entries] of Object.entries(packManifest)){
      const zip=await JSZip.loadAsync(readFileSync('public/assets/'+pack),{checkCRC32:true});
      expect(Object.keys(zip.files)).toEqual(Object.keys(entries));
      for(const [file,digest] of Object.entries(entries)){const bytes=await zip.file(file)!.async('nodebuffer');expect(bytes.subarray(0,3).toString()).toBe('ID3');expect(bytes.length).toBeGreaterThan(2000);expect(createHash('sha256').update(bytes).digest('hex')).toBe(digest);packed.add(file);}
    }
    expect(packed.size).toBe(60);
    const wave2=new Set(Object.values(wave2Manifest).flatMap(entries=>Object.keys(entries)));
    for(const word of words){const file=word.id+'.mp3'; if(!packed.has(file)&&!wave2.has(file)){const bytes=readFileSync('public/assets/course-pronunciation-v1/'+file);expect(bytes.subarray(0,3).toString()).toBe('ID3');expect(bytes.length).toBeGreaterThan(2000);}}

  });
  it('uses the existing 20-lesson guided history and latest recall evidence unchanged',()=>{
    let p=emptyPathProgress();for(const phrase of englishLearningPath[0].phrases)p=recordPathAnswer(p,phrase.id,'recall',true);
    localStorage.setItem(pathProgressKey(owner),JSON.stringify(p));
    const result=courseSnapshot(owner,pair,'daily');
    expect(result.completed).toBe(1);expect(result.total).toBe(42);expect(result.nextTitle).toBe('Out and about');
    expect(courseSnapshot('other-user',pair,'daily').completed).toBe(0);
    expect(courseSnapshot(owner,otherPair,'daily').total).toBe(3);
  });
  it('counts unique real answered prompts only for the current account/pair/day',()=>{
    const now=new Date('2026-12-30T12:00:00').getTime();
    expect(dailyQuestionCount(owner,pair,now)).toBe(0);
    expect(recordDailyAnswer(owner,pair,'vocab:appointment',now)).toBe(true);
    expect(recordDailyAnswer(owner,pair,'vocab:appointment',now)).toBe(true);
    expect(recordDailyAnswer(owner,pair,'reading:library',now)).toBe(true);
    expect(recordDailyAnswer('other-user',pair,'vocab:appointment',now)).toBe(false);
    expect(dailyQuestionCount(owner,pair,now)).toBe(2);
    expect(dailyQuestionCount(owner,otherPair,now)).toBe(0);
    expect(dailyQuestionCount(owner,pair,now+86400000)).toBe(0);
  });
  it('persists latest success and prioritizes actual misses without treating attempts as mastery',()=>{
    const items=workVocabulary[0].items;
    recordCourseAnswer(owner,'work-vocabulary',items[1].id,false);
    recordCourseAnswer(owner,'work-vocabulary',items[0].id,true);
    const p=readCourseProgress(owner,'work-vocabulary');
    expect(orderedCourseQuestions(items,p,true).map(x=>x.id)).toEqual([items[1].id]);
    expect(orderedCourseQuestions(items,p)[0].id).toBe(items[1].id);
    expect(courseSnapshot(owner,pair,'work-vocabulary')).toMatchObject({completed:1,total:200,weak:1,attempted:2});
    recordCourseAnswer(owner,'work-vocabulary',items[1].id,true);
    expect(courseSnapshot(owner,pair,'work-vocabulary')).toMatchObject({completed:2,weak:0});
    expect(readCourseProgress('other-user','work-vocabulary')).toEqual({});
    expect(()=>recordCourseAnswer('other-user','work-vocabulary',items[0].id,true)).toThrow();
    expect(()=>recordCourseAnswer(owner,'work-vocabulary','not-a-course-word',true)).toThrow();
    expect(shuffleAnswers(items[0].options,()=>0.5).sort()).toEqual([...items[0].options].sort());
  });
  it('schedules vocabulary review on device, with no same-day interval inflation',()=>{
    const id=workVocabulary[0].items[0].id,now=new Date('2026-12-30T12:00:00').getTime();
    let p=updateCourseProgress({},id,true,now);expect(vocabularyReviewDue(p,id,now)).toBe(false);
    p=updateCourseProgress(p,id,true,now+1000);expect(p[id].streak).toBe(1);expect(vocabularyReviewDue(p,id,now+86400000)).toBe(true);
    p=updateCourseProgress(p,id,true,now+86400000);expect(p[id].streak).toBe(2);expect(vocabularyReviewDue(p,id,now+2*86400000)).toBe(false);
    p=updateCourseProgress(p,id,false,now+2*86400000);expect(vocabularyReviewDue(p,id,now+2*86400000)).toBe(true);
  });
  it('counts a reading passage only when all its questions were answered correctly',()=>{
    const qs=readingLessons[0].questions;
    for(const q of qs.slice(0,2))recordCourseAnswer(owner,'reading',q.id,true);
    recordCourseAnswer(owner,'reading',qs[2].id,false);
    expect(courseSnapshot(owner,pair,'reading')).toMatchObject({completed:0,total:36,weak:1});
    recordCourseAnswer(owner,'reading',qs[2].id,true);
    expect(courseSnapshot(owner,pair,'reading')).toMatchObject({completed:1,total:36,weak:0});
    localStorage.setItem(courseProgressKey(owner,'reading'),'{broken}');
    expect(readCourseProgress(owner,'reading')).toEqual({});
  });
  it('shows due prompts only for available translations and the selected direction, not old card IDs',()=>{
    const cards=[{id:'one',sourceLang:'ja',sourceText:'猫',enText:'cat',tags:[],createdAt:0},{id:'two',sourceLang:'ja',sourceText:'犬',enText:'dog',esText:'perro',tags:[],createdAt:0}];
    const states=[{id:'r',cardId:'two',promptLang:'ja' as const,answerLang:'en' as const,nextReviewAt:1000,intervalDays:1,updatedAt:2},{id:'dead',cardId:'deleted',promptLang:'ja' as const,answerLang:'en' as const,nextReviewAt:0,intervalDays:0,updatedAt:2}];
    expect(countDueReviewPrompts(cards,states,'ja-en',500)).toBe(1);
    expect(countDueReviewPrompts(cards,states,'ja-es',500)).toBe(1);
    expect(countDueReviewPrompts(cards,states,'mixed',500)).toBe(5);
    expect(countDueReviewPrompts(cards,states,'ja-en',1001)).toBe(2);
  });
});
