import {everydayVocabularyDecks} from '../content/everydayVocabularyDecks';
import {englishListeningLessons} from '../content/englishListeningWave2';
import {japaneseLessons,japaneseKana,japaneseLessonIds,japaneseKanaIds} from '../content/japaneseCurriculum';
import { coursesFor, readingLessons, workVocabulary, supportsEnglishCourses, type CourseId, type ExtraCourseId } from '../content/courseCatalog';
import { dailyPacks, type DailyPair } from '../content/dailyPhrases';
import { englishLearningPath } from '../content/englishLearningPath';
import { getStoredUser } from './auth';
import { readPathProgress, recalledCount, recommendPathLesson } from './englishPathProgress';
import { mastery, readProgress } from './phrasePractice';
import { studyDay } from './studyScheduling';

type ItemEvidence = { attempts: number; correct: boolean; last: number; streak: number };
export type CourseProgress = Record<string, ItemEvidence>;
const validCount = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0 ? Math.min(Number(n), 100000) : 0;
const idsByCourse: Record<ExtraCourseId,Set<string>> = {
  'work-vocabulary': new Set(workVocabulary.flatMap(l=>l.items.map(q=>q.id))),
  'everyday-vocabulary':new Set(everydayVocabularyDecks.flatMap(d=>d.items.map(w=>w.id))),
  'japanese-foundations':new Set([...japaneseLessons.flatMap(japaneseLessonIds),...japaneseKana.flatMap(k=>japaneseKanaIds(k.id))]),
  reading: new Set(readingLessons.flatMap(l=>l.questions.map(q=>q.id))),
  listening:new Set(englishListeningLessons.flatMap(l=>l.questions.map(q=>q.id))),
};
export const courseProgressKey=(owner:string,course:ExtraCourseId)=>`sumitomo-course-progress:v1:${owner}:${course==='japanese-foundations'?'en-ja':'ja-en'}:${course}`;
const activityKey=(owner:string,pair:DailyPair)=>`sumitomo-daily-activity:v1:${owner}:${pair.native}-${pair.target}`;
export function readCourseProgress(owner:string,course:ExtraCourseId):CourseProgress {
  try {
    const raw=JSON.parse(localStorage.getItem(courseProgressKey(owner,course))||'{}');
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
    const result:CourseProgress={};
    for(const id of idsByCourse[course]){
      const row=raw[id];if(!row||typeof row.correct!=='boolean'||!Number.isFinite(row.last)||row.last<0||!validCount(row.attempts))continue;
      result[id]={attempts:validCount(row.attempts),correct:row.correct,last:Math.min(row.last,Date.now()),streak:row.correct?Math.min(validCount(row.attempts),validCount(row.streak)):0};
    }
    return result;
  }catch{return {};}
}
export function updateCourseProgress(progress:CourseProgress,id:string,correct:boolean,now=Date.now()):CourseProgress {
  const prior=progress[id];
  return {...progress,[id]:{attempts:(prior?.attempts||0)+1,correct,last:now,streak:correct?(prior?.correct&&studyDay(prior.last)===studyDay(now)?prior.streak:(prior?.streak||0)+1):0}};
}
export function recordCourseAnswer(owner:string,course:ExtraCourseId,id:string,correct:boolean,now=Date.now()):CourseProgress {
  if(getStoredUser()?.id!==owner||!idsByCourse[course].has(id))throw new Error('Account changed or question unavailable');
  const next=updateCourseProgress(readCourseProgress(owner,course),id,correct,now);
  localStorage.setItem(courseProgressKey(owner,course),JSON.stringify(next));return next;
}

export const DAILY_QUESTION_GOAL=10;
/** Each distinct answered question counts once per day per account/language pair, not clicks or replays. */
export function dailyAnswered(owner:string,pair:DailyPair,now=Date.now()):string[] {
  try {
    const raw=JSON.parse(localStorage.getItem(activityKey(owner,pair))||'null');
    if(raw?.day!==studyDay(now)||!Array.isArray(raw.ids))return [];
    return [...new Set<string>(raw.ids.filter((id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=180))].slice(0,1000);
  }catch{return [];}
}
export function recordDailyAnswer(owner:string,pair:DailyPair,questionId:string,now=Date.now()):boolean {
  if(getStoredUser()?.id!==owner||!questionId||questionId.length>180)return false;
  try {const ids=dailyAnswered(owner,pair,now);if(!ids.includes(questionId)&&ids.length<1000)ids.push(questionId);localStorage.setItem(activityKey(owner,pair),JSON.stringify({day:studyDay(now),ids}));return true;}catch{return false;}
}
export function dailyQuestionCount(owner:string,pair:DailyPair,now=Date.now()):number {
  return dailyAnswered(owner,pair,now).length;
}

export type CourseSnapshot = { completed:number; total:number; attempted:number; weak:number; due?:number; nextTitle:string|null; nextTitleJa?:string; recommendedReview?:boolean };
export function courseSnapshot(owner:string,pair:DailyPair,course:CourseId):CourseSnapshot {
  if(course==='daily'){
    if(supportsEnglishCourses(pair)){
      const progress=readPathProgress(owner), recommended=recommendPathLesson(progress,progress.level);
      const completed=englishLearningPath.filter(l=>recalledCount(progress,l)===l.phrases.length).length;
      const weak=Object.values(progress.phrases).filter(p=>p.lastRecallCorrect===false).length;
      return {completed,total:englishLearningPath.length,attempted:Object.keys(progress.phrases).length,weak,nextTitle:recommended?.lesson.title??null,recommendedReview:recommended?.review};
    }
    const progress=readProgress(owner,'recognize',pair);
    const completed=dailyPacks.filter(l=>l.phrases.every(p=>mastery(progress,p.id)===3)).length;
    const weak=dailyPacks.flatMap(l=>l.phrases).filter(p=>mastery(progress,p.id)===1).length;
    const next=dailyPacks.find(l=>l.phrases.some(p=>mastery(progress,p.id)===1))||dailyPacks.find(l=>l.phrases.some(p=>mastery(progress,p.id)!==3));
    return {completed,total:dailyPacks.length,attempted:Object.keys(progress).length,weak,nextTitle:next?.title??null,recommendedReview:!!next?.phrases.some(p=>mastery(progress,p.id)===1)};
  }
  if(course==='japanese-foundations'){
    if(pair.native!=='en'||pair.target!=='ja')return {completed:0,total:0,attempted:0,weak:0,nextTitle:null};
    const p=readCourseProgress(owner,course);
    const groups=[...japaneseKana.map(k=>({title:k.title,ids:japaneseKanaIds(k.id)})),...japaneseLessons.map(l=>({title:l.title,ids:japaneseLessonIds(l)}))];
    const ids=groups.flatMap(g=>g.ids), next=groups.find(g=>g.ids.some(id=>p[id]?.correct===false))||groups.find(g=>g.ids.some(id=>!p[id]?.correct));
    return {completed:groups.filter(g=>g.ids.every(id=>p[id]?.correct)).length,total:groups.length,attempted:ids.filter(id=>p[id]).length,weak:ids.filter(id=>p[id]?.correct===false).length,nextTitle:next?.title??null,recommendedReview:!!next?.ids.some(id=>p[id]?.correct===false)};
  }
  if(!supportsEnglishCourses(pair))return {completed:0,total:0,attempted:0,weak:0,nextTitle:null};
  const progress=readCourseProgress(owner,course);
  const comprehension=course==='listening'?englishListeningLessons:readingLessons;
  const isVocabulary=course==='work-vocabulary'||course==='everyday-vocabulary';
  const vocabulary:readonly {title:string;titleJa:string;items:readonly {id:string}[]}[]=course==='everyday-vocabulary'?everydayVocabularyDecks:workVocabulary;
  const items=isVocabulary?vocabulary.flatMap(l=>l.items.map(q=>q.id)):comprehension.flatMap(l=>l.questions.map(q=>q.id));
  const completed=isVocabulary?items.filter(id=>progress[id]?.correct).length:comprehension.filter(l=>l.questions.every(q=>progress[q.id]?.correct)).length;
  const weak=items.filter(id=>progress[id]&&!progress[id].correct).length;
  const lessons=isVocabulary?vocabulary.map(l=>({title:l.title,titleJa:l.titleJa,ids:l.items.map(q=>q.id)})):comprehension.map(l=>({title:l.title,titleJa:l.titleJa,ids:l.questions.map(q=>q.id)}));
  const next=lessons.find(l=>l.ids.some(id=>progress[id]&&!progress[id].correct))||lessons.find(l=>l.ids.some(id=>!progress[id]?.correct));
  return {completed,total:coursesFor(pair).find(c=>c.id===course)!.total,attempted:items.filter(id=>!!progress[id]).length,weak,...(isVocabulary?{due:items.filter(id=>vocabularyReviewDue(progress,id)).length}:{}),nextTitle:next?.title??null,nextTitleJa:next?.titleJa,recommendedReview:!!next?.ids.some(id=>progress[id]&&!progress[id].correct)};
}
export function orderedCourseQuestions<T extends {id:string}>(items:readonly T[],progress:CourseProgress,weakOnly=false):T[] {
  return [...items].filter(q=>!weakOnly||progress[q.id]?.correct===false).sort((a,b)=>{
    const rank=(id:string)=>!progress[id]?1:progress[id].correct?2:0;
    return rank(a.id)-rank(b.id);
  });
}
export function shuffleAnswers<T>(options: readonly T[],random=Math.random):T[] {
  const result=[...options];
  for(let i=result.length-1;i>0;i--){const j=Math.min(i,Math.floor(random()*(i+1)));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}

// Learned course words are scheduled on this device independently of My Cards.
export function vocabularyReviewDue(progress:CourseProgress,id:string,now=Date.now()):boolean {
  const row=progress[id];if(!row)return false;if(!row.correct)return true;
  const days=[1,3,7,14,30][Math.max(0,Math.min(4,row.streak-1))];
  const due=new Date(row.last);due.setDate(due.getDate()+days);
  return studyDay(now)>=studyDay(due.getTime());
}
