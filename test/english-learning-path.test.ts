// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { englishLearningPath } from '../src/content/englishLearningPath';
import { japaneseMessages } from '../src/services/japaneseMessages';
import { dailyPacks } from '../src/content/dailyPhrases';
import { choices, progressKey } from '../src/services/phrasePractice';
import { completePathSession, emptyPathProgress, matchesRecall, normalizeRecall, pathProgressKey, readPathProgress, recalledCount, recommendPathLesson, recordPathAnswer, weakPhrases } from '../src/services/englishPathProgress';

const [intro, travel, plans, clarification] = englishLearningPath;
beforeEach(() => localStorage.clear());

describe('authored guided learning path', () => {
  it('has 42 lessons, 210 distinct authored phrases and bilingual contextual explanations', () => {
    expect(englishLearningPath.slice(0,8).map(l => l.id)).toEqual(['introductions','travel','arrangements','clarification','daily-routine','food-and-shopping','feelings-opinions','messages-and-calls']);
    expect(englishLearningPath.filter(l=>l.level==='A1')).toHaveLength(17);
    expect(englishLearningPath.filter(l=>l.level==='A2')).toHaveLength(19);
    expect(englishLearningPath.filter(l=>l.level==='B1')).toHaveLength(6);
    expect(new Set(englishLearningPath.map(l=>l.id)).size).toBe(42);
    const all = englishLearningPath.flatMap(l => l.phrases);
    expect(all.length).toBe(210);
    expect(new Set(all.map(p=>normalizeRecall(p.en))).size).toBe(210);
    const ids = [...all, ...dailyPacks.flatMap(l => l.phrases)].map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const lesson of englishLearningPath) {
      expect(lesson.phrases).toHaveLength(5);
      expect(japaneseMessages[lesson.title]).toMatch(/[ぁ-んァ-ン一-龯]/);
      expect(japaneseMessages[lesson.subtitle]).toMatch(/[ぁ-んァ-ン一-龯]/);
      expect(new Set(lesson.phrases.map(p => p.ja)).size).toBe(5);
      for (const phrase of lesson.phrases) {
        expect([phrase.en, phrase.ja, phrase.example, phrase.exampleJa, phrase.tip].every(v => v.trim())).toBe(true);
        expect(matchesRecall(phrase.en,phrase)).toBe(true);
        for (const equivalent of phrase.accepted) expect(matchesRecall(equivalent,phrase)).toBe(true);
        expect(choices(phrase, lesson.phrases, 'recognize', () => .5)).toContain(phrase.ja);
        expect(new Set(choices(phrase, lesson.phrases, 'recognize', () => .5)).size).toBe(4);
      }
    }
  });
  it('preserves new B1 selection, old IDs and progresses from the first B1 lesson',()=>{
    const first=englishLearningPath.find(l=>l.level==='B1')!;
    let progress={...emptyPathProgress(),level:'B1' as const};
    expect(recommendPathLesson(progress,'B1')?.lesson.id).toBe(first.id);
    for(const phrase of first.phrases)progress={...recordPathAnswer(progress,phrase.id,'recall',true),level:'B1'};
    localStorage.setItem(pathProgressKey('b1-owner'),JSON.stringify(progress));
    expect(readPathProgress('b1-owner')).toEqual(progress);
    expect(recommendPathLesson(progress,'B1')?.lesson.id).toBe('extra-opinions-evidence');
  });
  it('accepts Unicode case, sentence punctuation, unambiguous contractions and authored equivalent phrases', () => {
    expect(matchesRecall('ＮＩＣＥ to meet you!!!', intro.phrases[0])).toBe(true);
    expect(matchesRecall('I am from Japan', intro.phrases[1])).toBe(true);
    expect(matchesRecall('I come from Japan.', intro.phrases[1])).toBe(true);
    expect(matchesRecall('I would like a cup of tea, please.', travel.phrases[0])).toBe(true);
    expect(matchesRecall("I haven't heard that word before", clarification.phrases[2])).toBe(true);
    expect(matchesRecall('I have never heard that word before.', clarification.phrases[2])).toBe(true);
    expect(normalizeRecall('  I’ll     check.  ')).toBe('i will check');
  });
  it('rejects empty or wrong meaning, negation, spelling, and unrelated alternatives', () => {
    expect(matchesRecall('', intro.phrases[1])).toBe(false);
    expect(matchesRecall('I am not from Japan.', intro.phrases[1])).toBe(false);
    expect(matchesRecall('Im from Japan.', intro.phrases[1])).toBe(false);
    expect(matchesRecall('I am from Germany.', intro.phrases[1])).toBe(false);
    expect(matchesRecall('Can I pay by cash?', travel.phrases[3])).toBe(false);
    expect(matchesRecall('I have heard that word before.', clarification.phrases[2])).toBe(false);
  });
  it('counts listening and reading fallback separately instead of mistaking recognition for recall', () => {
    let progress = recordPathAnswer(emptyPathProgress(), intro.phrases[0].id, 'listening', true);
    progress = recordPathAnswer(progress, intro.phrases[1].id, 'reading', true);
    expect(recalledCount(progress, intro)).toBe(0);
    expect(progress.phrases[intro.phrases[0].id].listeningCorrect).toBe(1);
    expect(progress.phrases[intro.phrases[1].id].readingCorrect).toBe(1);
    expect(progress.phrases[intro.phrases[1].id].listened).toBe(0);
    expect(weakPhrases(progress, intro).map(p => p.id)).toEqual(intro.phrases.slice(0, 2).map(p => p.id));
    expect(recommendPathLesson(progress, 'A1')).toEqual({ lesson: intro, review: true });
  });
  it('suggests the next lesson only after all current phrases match on the latest typed recall', () => {
    let progress = emptyPathProgress();
    expect(recommendPathLesson(progress, 'A1')).toEqual({ lesson: intro, review: false });
    expect(recommendPathLesson(progress, 'A2')).toEqual({ lesson: plans, review: false });
    for (const phrase of intro.phrases) progress = recordPathAnswer(progress, phrase.id, 'recall', true);
    expect(recommendPathLesson(progress, 'A1')).toEqual({ lesson: travel, review: false });
    progress = recordPathAnswer(progress, intro.phrases[0].id, 'recall', false);
    expect(recommendPathLesson(progress, 'A1')).toEqual({ lesson: intro, review: true });
    expect(recalledCount(progress, intro)).toBe(4);
    progress = recordPathAnswer(progress, intro.phrases[0].id, 'recall', true);
    for (const phrase of travel.phrases) progress = recordPathAnswer(progress, phrase.id, 'recall', true);
    expect(recommendPathLesson(progress, 'A1')?.lesson.id).toBe('daily-routine');
    for (const lesson of englishLearningPath.filter(l=>l.level==='A1'&&l!==intro&&l!==travel)) for(const phrase of lesson.phrases) progress=recordPathAnswer(progress,phrase.id,'recall',true);
    expect(recommendPathLesson(progress, 'A1')).toBeNull();
    expect(recommendPathLesson(progress, 'A2')).toEqual({ lesson: plans, review: false });
  });
  it('preserves previously completed lessons and recommends the new curriculum without resetting progress', () => {
    const owner='existing-learner';
    for (const level of ['A1', 'A2'] as const) {
      let progress=emptyPathProgress();
      for (const lesson of englishLearningPath.slice(0,8).filter(l=>l.level===level)){
        for (const phrase of lesson.phrases) progress=recordPathAnswer(progress,phrase.id,'recall',true);
        progress=completePathSession(progress,lesson.id,1000);
      }
      progress.level=level;localStorage.setItem(pathProgressKey(owner),JSON.stringify(progress));
      const loaded=readPathProgress(owner);
      expect(loaded).toEqual(progress);
      expect(recommendPathLesson(loaded,level)?.lesson.id).toBe(level==='A1'?'at-home':'staying-in-touch');
      expect(recommendPathLesson(loaded,level)?.review).toBe(false);
      expect(englishLearningPath.filter(l=>l.level===level).reduce((n,l)=>n+recalledCount(loaded,l),0)).toBe(20);
    }
  });
  it('distinguishes natural equivalents from changed meaning in the new lessons',()=>{
    const [either,neither]=englishLearningPath.find(l=>l.id==='making-choices')!.phrases.slice(-2);
    expect(matchesRecall('Either one is fine with me',either)).toBe(true);
    expect(matchesRecall('Neither option is fine with me',either)).toBe(false);
    expect(matchesRecall('Neither one is what I am looking for',neither)).toBe(true);
    expect(matchesRecall('Either one is what I am looking for',neither)).toBe(false);
    const first=englishLearningPath.find(l=>l.id==='travel-problems')!.phrases[0];
    expect(matchesRecall('My flight is delayed',first)).toBe(true);
    expect(matchesRecall('My flight has been cancelled',first)).toBe(false);
  });
  it('records completed sessions separately and keeps existing daily practice data and accounts isolated', () => {
    const owner = 'learnerA';
    const legacy = progressKey(owner, 'recognize', { native: 'ja', target: 'en' });
    localStorage.setItem(legacy, '{"daily-1":{"attempts":7}}');
    let progress = recordPathAnswer(emptyPathProgress(), intro.phrases[0].id, 'recall', true);
    progress = completePathSession(completePathSession(progress, intro.id, 1000), intro.id, 2000);
    progress.level = 'A2';
    localStorage.setItem(pathProgressKey(owner), JSON.stringify(progress));
    expect(readPathProgress(owner)).toEqual(progress);
    expect(readPathProgress('learnerB')).toEqual(emptyPathProgress());
    expect(localStorage.getItem(legacy)).toBe('{"daily-1":{"attempts":7}}');
    expect(progress.lessons[intro.id]).toEqual({ sessions: 2, lastCompleted: 2000 });
  });
  it('rejects corrupt progress and impossible counts safely', () => {
    localStorage.setItem(pathProgressKey('x'), '{bad');
    expect(readPathProgress('x')).toEqual(emptyPathProgress());
    localStorage.setItem(pathProgressKey('x'), JSON.stringify({ level: 'unknown', phrases: { [intro.phrases[0].id]: { listened: 2, listeningCorrect: 9, recalled: -1, lastRecallCorrect: true } } }));
    const value = readPathProgress('x');
    expect(value.level).toBe('A1');
    expect(value.phrases[intro.phrases[0].id]).toEqual({ listened: 2, listeningCorrect: 2, read: 0, readingCorrect: 0, recalled: 0, recallCorrect: 0, lastRecallCorrect: null });
    expect(recalledCount(value, intro)).toBe(0);
  });
});
