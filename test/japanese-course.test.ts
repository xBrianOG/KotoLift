import {describe,it,expect} from 'vitest';
import {japaneseLessons,japaneseKana,japaneseKanaIds,japaneseLessonIds,japaneseCourseUtterances,normalizeJapaneseRecall} from '../src/content/japaneseCurriculum';
import {coursesFor} from '../src/content/courseCatalog';
import {courseProgressKey} from '../src/services/learningProgress';
describe('Japanese foundations',()=>{
 it('has all original modules, stable audio and unique progress ids',()=>{
  expect(japaneseLessons.filter(x=>x.level==='N5')).toHaveLength(12);expect(japaneseLessons.filter(x=>x.level==='N4')).toHaveLength(11);
  const ids=[...japaneseLessons.flatMap(japaneseLessonIds),...japaneseKana.flatMap(k=>japaneseKanaIds(k.id))];expect(ids).toHaveLength(322);expect(new Set(ids).size).toBe(ids.length);
  expect(japaneseCourseUtterances).toHaveLength(69);expect(japaneseKana.map(k=>japaneseKanaIds(k.id).length)).toEqual([46,46]);
  for(const l of japaneseLessons){expect(l.words).toHaveLength(5);expect(l.wrong).not.toContain(l.answer);expect(l.example.every(Boolean)).toBe(true);}
 });
 it('only adds this course to English to Japanese and preserves previous modes',()=>{
  for(const native of ['en','ja','es'] as const)for(const target of ['en','ja','es'] as const){if(native===target)continue;const courses=coursesFor({native,target});expect(courses.some(c=>c.id==='daily')).toBe(true);expect(courses.some(c=>c.id==='japanese-foundations')).toBe(native==='en'&&target==='ja');}
  expect(courseProgressKey('owner','japanese-foundations')).toContain('owner:en-ja:');expect(courseProgressKey('owner','reading')).toContain('owner:ja-en:');
 });
 it('accepts kana variants and sentence punctuation without conflating spellings',()=>{
  expect(normalizeJapaneseRecall('ワタシは 学生です。')).toBe('わたしは学生です');expect(normalizeJapaneseRecall('しちじ')).not.toBe(normalizeJapaneseRecall('しじ'));
 });
});
