import type { Rating } from '../types';
import type { StudyLanguage, StudyState } from '../types/study';
export const DAY_MS=86_400_000;
export const studyId=(cardId:string,prompt:StudyLanguage,answer:StudyLanguage)=>JSON.stringify([cardId,prompt,answer]);
export function studyDay(at=Date.now()):string {const d=new Date(at);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function newStudyState(cardId:string,promptLang:StudyLanguage,answerLang:StudyLanguage,now=Date.now()):StudyState {return {id:studyId(cardId,promptLang,answerLang),cardId,promptLang,answerLang,nextReviewAt:now,intervalDays:0,updatedAt:0,easeFactor:2.5};}
// Keep optimistic calculation identical to the SQL canonical scheduler; no random drift between devices.
export function scheduleRating(state:StudyState,rating:Rating,reviewedAt:number):StudyState {
  const quality=rating==='again'?0:rating==='good'?3:5;
  const easeFactor=Math.max(1.3,Math.min(10,state.easeFactor+0.1-(5-quality)*(0.08+(5-quality)*0.02)));
  const intervalDays=rating==='again'?0:Math.min(36500,state.intervalDays===0?(rating==='easy'?3:1):state.intervalDays===1?(rating==='easy'?8:6):Math.max(1,Math.round(state.intervalDays*easeFactor)));
  const updatedAt=Math.max(state.updatedAt,reviewedAt);
  return {...state,easeFactor,intervalDays,updatedAt,nextReviewAt:updatedAt+(rating==='again'?600_000:intervalDays*DAY_MS)};
}
export function currentStreak(days:string[],today=studyDay()):number {
  const set=new Set(days);let cursor=Date.parse(today+'T00:00:00Z');if(!set.has(today))cursor-=DAY_MS;let count=0;
  for(;set.has(new Date(cursor).toISOString().slice(0,10));cursor-=DAY_MS)count++;
  return count;
}
