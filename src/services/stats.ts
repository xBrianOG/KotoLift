import { db } from '../db';
import type { StoredUserStats } from '../db';
import { loadStudyLibrary } from './studyLibrary';
import { currentStudyOwner, scheduleStudySync } from './studySync';
import { currentStreak } from './studyScheduling';
import {countDueReviewPrompts} from './dashboardReview';
import type {Card,ReviewDirection} from '../types';
export type { StoredUserStats as UserStats } from '../db';
export async function getStats(includeDue=false):Promise<StoredUserStats&{totalCards:number|null;syncPending:number;offline:boolean;discardedEvents?:number;dueReviewPrompts?:number|null}> {
  const ownerId=currentStudyOwner();if(!ownerId)return {id:'singleton',streak:0,stars:0,streakDate:null,lastSessionDate:null,totalCards:null,syncPending:0,offline:false};
  let totalCards:number|null=null,offline=false,cards:Card[]|null=null;try{const library=await loadStudyLibrary(ownerId);cards=library.cards;totalCards=cards.length;offline=library.offline;}catch{/* Unavailable must not masquerade as zero. */}
  const meta=await db.studyMeta.get(ownerId);const allEvents=await db.studyEvents.where('ownerId').equals(ownerId).toArray();const events=allEvents.filter(e=>!e.discarded);const days=[...new Set([...(meta?.serverDays||[]),...(meta?.legacyProgress?.days||[]),...events.map(e=>e.studyDay)])].sort();const points=(meta?.serverPoints||0)+(meta?.legacyProgress?.stars||0)*2+events.reduce((sum,e)=>sum+(e.rating==='easy'?2:e.rating==='good'?1:0),0);const last=days[days.length-1]||null;scheduleStudySync(ownerId);
  const dueReviewPrompts=includeDue?await readHomeDueCount(ownerId,cards):null;
  return {id:'singleton',streak:currentStreak(days),stars:Math.floor(points/2),streakDate:last,lastSessionDate:last,totalCards,syncPending:events.length,offline:offline||!!meta?.lastError,discardedEvents:allEvents.filter(e=>e.discarded).length,...(includeDue?{dueReviewPrompts}:{})};
}

export async function readHomeDueCount(ownerId:string,loadedCards:Card[]|null=null):Promise<number|null>{
  if(currentStudyOwner()!==ownerId)return null;
  try {const meta=await db.studyMeta.get(ownerId);if(!meta?.syncAt||!meta.cardsLoadedAt)return null;
    const cards=loadedCards??(await db.studyCards.where('ownerId').equals(ownerId).toArray()).map(x=>x.card);
    const stored=localStorage.getItem(`review.direction:${ownerId}`),direction=(['ja-en','ja-es','en-ja','es-ja','mixed'].includes(stored||'')?stored:'ja-en') as ReviewDirection;
    const states=await db.studyReviews.where('ownerId').equals(ownerId).toArray();
    const owned=new Set(cards.map(c=>c.id)),known=new Set(states.map(s=>JSON.stringify([s.cardId,s.promptLang,s.answerLang])));
    const hasUnreconciled=(await db.reviewStates.toArray()).some(s=>owned.has(s.cardId)&&!known.has(JSON.stringify([s.cardId,s.promptLang,s.answerLang])));
    if(!hasUnreconciled&&currentStudyOwner()===ownerId)return countDueReviewPrompts(cards,states,direction);
  }catch{/* No snapshot available. */}
  return null;
}
