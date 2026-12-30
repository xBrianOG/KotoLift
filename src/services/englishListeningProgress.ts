import {englishListeningLessons} from '../content/englishListeningWave2';
import {getStoredUser} from './auth';
import {courseSnapshot,readCourseProgress,recordCourseAnswer,recordDailyAnswer,type CourseProgress} from './learningProgress';
import type {DailyPair} from '../content/dailyPhrases';
export type ListeningProgress=CourseProgress;
const ids=new Set(englishListeningLessons.flatMap(l=>l.questions.map(q=>q.id)));
const pair={native:'ja',target:'en'} as const;
export const supportsEnglishListening=(value?:DailyPair)=>value?.native==='ja'&&value.target==='en';
export const readListeningProgress=(owner:string)=>readCourseProgress(owner,'listening');
export const listeningSnapshot=(owner:string)=>courseSnapshot(owner,pair,'listening');
export function recordListeningAnswer(owner:string,id:string,correct:boolean,mode:'audio'|'reading',now=Date.now()):ListeningProgress {
 if(!owner||getStoredUser()?.id!==owner||!ids.has(id))throw Error('Course/account unavailable');
 // Explicit text support is valid practice, never listening evidence. Both paths
 // use the same activity ID so reading, listening and retries don't inflate the daily goal.
 const next=mode==='audio'?recordCourseAnswer(owner,'listening',id,correct,now):readListeningProgress(owner);
 if(!recordDailyAnswer(owner,pair,`listen:${id}`,now))throw Error('Could not save practice activity');
 return next;
}
