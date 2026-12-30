import { englishLearningPath, type PathLevel, type PathLesson, type PathPhrase } from '../content/englishLearningPath';

type PhraseEvidence = {
  listened: number; listeningCorrect: number;
  read: number; readingCorrect: number;
  recalled: number; recallCorrect: number; lastRecallCorrect: boolean | null;
};
type LessonEvidence = { sessions: number; lastCompleted: number };
export type PathProgress = {
  level: PathLevel;
  phrases: Record<string, PhraseEvidence>;
  lessons: Record<string, LessonEvidence>;
};
export type PathSkill = 'listening' | 'reading' | 'recall';
export const pathProgressKey = (owner: string) => `english-learning-path:v1:${owner}`;
const emptyPhrase = (): PhraseEvidence => ({ listened: 0, listeningCorrect: 0, read: 0, readingCorrect: 0, recalled: 0, recallCorrect: 0, lastRecallCorrect: null });
const validCount = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0 ? Number(n) : 0;
export const emptyPathProgress = (): PathProgress => ({ level: 'A1', phrases: {}, lessons: {} });

export function readPathProgress(owner: string): PathProgress {
  try {
    const raw = JSON.parse(localStorage.getItem(pathProgressKey(owner)) || 'null');
    if (!raw || typeof raw !== 'object') return emptyPathProgress();
    const result = emptyPathProgress();
    result.level = raw.level === 'A2' || raw.level === 'B1' ? raw.level : 'A1';
    for (const lesson of englishLearningPath) {
      const completed = raw.lessons?.[lesson.id];
      if (completed) result.lessons[lesson.id] = { sessions: validCount(completed.sessions), lastCompleted: validCount(completed.lastCompleted) };
      for (const p of lesson.phrases) {
        const value = raw.phrases?.[p.id];
        if (!value) continue;
        const listened = validCount(value.listened), read = validCount(value.read), recalled = validCount(value.recalled);
        result.phrases[p.id] = {
          listened, listeningCorrect: Math.min(listened, validCount(value.listeningCorrect)),
          read, readingCorrect: Math.min(read, validCount(value.readingCorrect)),
          recalled, recallCorrect: Math.min(recalled, validCount(value.recallCorrect)),
          lastRecallCorrect: recalled && typeof value.lastRecallCorrect === 'boolean' ? value.lastRecallCorrect : null,
        };
      }
    }
    return result;
  } catch { return emptyPathProgress(); }
}

export function recordPathAnswer(progress: PathProgress, phraseId: string, skill: PathSkill, correct: boolean): PathProgress {
  const prior = progress.phrases[phraseId] || emptyPhrase();
  const next = { ...prior };
  if (skill === 'listening') { next.listened++; if (correct) next.listeningCorrect++; }
  if (skill === 'reading') { next.read++; if (correct) next.readingCorrect++; }
  if (skill === 'recall') { next.recalled++; if (correct) next.recallCorrect++; next.lastRecallCorrect = correct; }
  return { ...progress, phrases: { ...progress.phrases, [phraseId]: next } };
}

export function completePathSession(progress: PathProgress, lessonId: string, now = Date.now()): PathProgress {
  const prev = progress.lessons[lessonId];
  return { ...progress, lessons: { ...progress.lessons, [lessonId]: { sessions: (prev?.sessions || 0) + 1, lastCompleted: now } } };
}

export const recalled = (progress: PathProgress, phrase: PathPhrase) => progress.phrases[phrase.id]?.lastRecallCorrect === true;
export const weakPhrases = (progress: PathProgress, lesson: PathLesson) => lesson.phrases.filter(p => progress.phrases[p.id]?.lastRecallCorrect === false || ((progress.phrases[p.id]?.recalled ?? 0) === 0 && ((progress.phrases[p.id]?.listened ?? 0) + (progress.phrases[p.id]?.read ?? 0) > 0)));
export const recalledCount = (progress: PathProgress, lesson: PathLesson) => lesson.phrases.filter(p => recalled(progress, p)).length;

export function recommendPathLesson(progress: PathProgress, level: PathLevel) {
  const lessons = englishLearningPath.filter(l => l.level === level);
  // Finish weak or interrupted practice before suggesting unstudied material. Never lock a lesson.
  const weak = lessons.find(l => weakPhrases(progress, l).length > 0);
  if (weak) return { lesson: weak, review: true };
  const next = lessons.find(l => recalledCount(progress, l) < l.phrases.length);
  if (next) return { lesson: next, review: false };
  return null;
}

/** A forgiving spelling/case/punctuation comparison, not semantic translation or a pronunciation grade. */
export function normalizeRecall(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'")
    // Expand only unambiguous forms. "he's" and "I'd" can be ambiguous, so use authored aliases instead.
    .replace(/\b(i'm)\b/g, 'i am').replace(/\b(you're)\b/g, 'you are')
    .replace(/\b(we're)\b/g, 'we are').replace(/\b(they're)\b/g, 'they are')
    .replace(/\b(i'll)\b/g, 'i will').replace(/\b(we'll)\b/g, 'we will')
    .replace(/\b(i've)\b/g, 'i have').replace(/\b(you've)\b/g, 'you have')
    .replace(/\b(haven't)\b/g, 'have not').replace(/\b(hasn't)\b/g, 'has not')
    .replace(/\b(don't)\b/g, 'do not').replace(/\b(doesn't)\b/g, 'does not')
    .replace(/\b(didn't)\b/g, 'did not').replace(/\b(can't)\b/g, 'cannot')
    .replace(/\b(can not)\b/g, 'cannot').replace(/\b(let's)\b/g, 'let us')
    .replace(/\b(where's)\b/g, 'where is').replace(/\b(what's)\b/g, 'what is')
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ').trim().replace(/\s+/g, ' ');
}
export function matchesRecall(answer: string, phrase: PathPhrase): boolean {
  const normalized = normalizeRecall(answer);
  return Boolean(normalized) && [phrase.en, ...phrase.accepted].some(expected => normalizeRecall(expected) === normalized);
}
