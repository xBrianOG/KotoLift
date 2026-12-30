import {describe,expect,it} from 'vitest';
import { englishGrammarExplainers } from '../src/content/englishGrammarExplainers';
import { readingLessons } from '../src/content/courseCatalog';

describe('Original grammar explanations for Japanese-speaking learners',()=>{
 it('adds fourteen distinct accessible teaching units with 42 independently written exercises',()=>{
  expect(englishGrammarExplainers).toHaveLength(14);
  expect(new Set(englishGrammarExplainers.map(l=>l.id)).size).toBe(14);
  const questions=englishGrammarExplainers.flatMap(l=>l.questions);
  expect(questions).toHaveLength(42);
  expect(new Set(questions.map(q=>q.id)).size).toBe(42);
  for(const l of englishGrammarExplainers){
   expect(l.skill).toBe('grammar');expect(l.titleJa).toMatch(/[ぁ-んァ-ン一-龯]/);expect(l.passageJa?.length).toBeGreaterThan(45);expect(l.passage).toContain('.');
   expect(readingLessons.some(r=>r.id===l.id)).toBe(true);
   for(const q of l.questions){expect(q.options).toHaveLength(4);expect(new Set(q.options).size).toBe(4);expect(q.options.filter(x=>x===q.answer)).toHaveLength(1);expect(q.explanationJa).toMatch(/[ぁ-んァ-ン一-龯]/);}
  }
 });
 it('includes both two-choice distinctions and the common used-to constructions',()=>{
  expect(englishGrammarExplainers.find(l=>l.id==='explain-both-either-neither')?.questions.map(q=>q.answer)).toEqual(['Either','Neither','Me neither']);
  expect(englishGrammarExplainers.find(l=>l.id==='explain-used-to')?.questions.map(q=>q.answer)).toEqual(['used to','getting','getting used to']);
 });
});
