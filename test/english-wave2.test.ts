// @vitest-environment jsdom
import {describe,it,expect,beforeEach} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import JSZip from 'jszip';
import {workVocabulary,coursesFor} from '../src/content/courseCatalog';
import {secondWaveWorkVocabulary} from '../src/content/englishCurriculumWave2';
import {englishListeningLessons} from '../src/content/englishListeningWave2';
import manifest from '../src/content/englishWave2AudioPacks.json';
import entries from '../src/content/englishWave2AudioEntries.json';
import {courseSnapshot,courseProgressKey,dailyQuestionCount,readCourseProgress} from '../src/services/learningProgress';
import {recordListeningAnswer} from '../src/services/englishListeningProgress';
const owner='alice',pair={native:'ja',target:'en'} as const,other={native:'en',target:'ja'} as const;
beforeEach(()=>{localStorage.clear();localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));});
describe('second wave: original workplace English',()=>{
 it('exposes 20 unique vocabulary sets and 10 listening lessons only for Japanese learners of English',()=>{
  const all=workVocabulary.flatMap(l=>l.items),newWords=secondWaveWorkVocabulary.flatMap(l=>l.items);
  expect(workVocabulary).toHaveLength(20);expect(all).toHaveLength(200);expect(newWords).toHaveLength(120);
  expect(new Set(all.map(w=>w.word)).size).toBe(200);expect(new Set(all.map(w=>w.id)).size).toBe(200);
  expect(secondWaveWorkVocabulary.every(l=>l.items.length===10)).toBe(true);
  for(const w of newWords){
   expect(w.pronunciation).toMatch(/^\/.+\/$/);expect(w.example.toLowerCase()).toContain(w.word.toLowerCase());
   expect(new Set(w.options).size).toBe(4);expect(w.options).toContain(w.meaning);expect(w.exampleJa).toMatch(/[ぁ-んァ-ン一-龯]/);
  }
  expect(englishListeningLessons).toHaveLength(10);
  const qs=englishListeningLessons.flatMap(l=>l.questions);
  expect(qs).toHaveLength(25);expect(new Set(qs.map(q=>q.id)).size).toBe(25);
  for(const l of englishListeningLessons){expect(l.audioText.split(' ').length).toBeGreaterThan(20);expect(l.translationJa).toMatch(/[ぁ-んァ-ン一-龯]/);}
  for(const q of qs){expect(new Set(q.options).size).toBe(4);expect(q.options).toContain(q.answer);expect(q.explanationJa).toMatch(/[ぁ-んァ-ン一-龯]/);}
  for(const native of ['ja','en','es'] as const)for(const target of ['ja','en','es'] as const)if(native!==target){
   expect(coursesFor({native,target}).some(c=>c.id==='listening')).toBe(native==='ja'&&target==='en');
   expect(coursesFor({native,target}).some(c=>c.id==='japanese-foundations')).toBe(native==='en'&&target==='ja');
  }
 });
 it('binds exact authored text to all 130 packed static MP3s and disallows unexpected clips',async()=>{
   const words=secondWaveWorkVocabulary.flatMap(l=>l.items);
   const expected=[...words.map(w=>({file:w.id+'.mp3',text:w.word})),...englishListeningLessons.map(l=>({file:l.id+'.mp3',text:l.audioText}))];
   expect(entries).toEqual(expected);
   const files=new Set<string>();
   for(const [pack,rows] of Object.entries(manifest)){
    const bytes=readFileSync('public/assets/'+pack);expect(bytes.length).toBeLessThanOrEqual(750*1024);
    const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});expect(Object.keys(zip.files)).toEqual(Object.keys(rows));
    for(const [file,digest] of Object.entries(rows)){expect(files.has(file)).toBe(false);files.add(file);const audio=await zip.file(file)!.async('nodebuffer');expect(audio.subarray(0,3).toString()).toBe('ID3');expect(audio.length).toBeGreaterThan(2000);expect(createHash('sha256').update(audio).digest('hex')).toBe(digest);}
   }
   expect([...files].sort()).toEqual(entries.map(row=>row.file).sort());
 });
 it('preserves actual listening mastery only for played-mode answers, with account/pair isolation and unique daily activity',()=>{
  const lesson=englishListeningLessons[0], [a,b]=lesson.questions,now=Date.now();
  recordListeningAnswer(owner,a.id,true,'reading',now);
  expect(readCourseProgress(owner,'listening')).toEqual({});expect(dailyQuestionCount(owner,pair,now)).toBe(1);
  recordListeningAnswer(owner,a.id,false,'audio',now);
  expect(readCourseProgress(owner,'listening')[a.id].correct).toBe(false);
  recordListeningAnswer(owner,a.id,true,'reading',now);
  expect(readCourseProgress(owner,'listening')[a.id].correct).toBe(false);
  expect(courseSnapshot(owner,pair,'listening')).toMatchObject({completed:0,attempted:1,weak:1,recommendedReview:true});
  recordListeningAnswer(owner,a.id,true,'audio',now);recordListeningAnswer(owner,b.id,true,'audio',now);
  expect(courseSnapshot(owner,pair,'listening')).toMatchObject({completed:1,total:10,attempted:2,weak:0});
  expect(dailyQuestionCount(owner,pair,now)).toBe(2);expect(dailyQuestionCount(owner,other,now)).toBe(0);
  expect(courseSnapshot(owner,other,'listening').total).toBe(0);expect(readCourseProgress('other','listening')).toEqual({});
  expect(()=>recordListeningAnswer('other',a.id,true,'audio',now)).toThrow();
  expect(()=>recordListeningAnswer(owner,'fake',true,'audio',now)).toThrow();
  localStorage.setItem(courseProgressKey(owner,'listening'),'{bad}');expect(readCourseProgress(owner,'listening')).toEqual({});
 });
});
