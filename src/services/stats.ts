import { db } from '../db';
import type { StoredUserStats } from '../db';
import { loadStudyLibrary } from './studyLibrary';
import { currentStudyOwner, scheduleStudySync } from './studySync';
import { currentStreak } from './studyScheduling';
export type { StoredUserStats as UserStats } from '../db';
export async function getStats():Promise<StoredUserStats&{totalCards:number|null;syncPending:number;offline:boolean;discardedEvents?:number}> {
  const ownerId=currentStudyOwner();if(!ownerId)return {id:'singleton',streak:0,stars:0,streakDate:null,lastSessionDate:null,totalCards:null,syncPending:0,offline:false};
  let totalCards:number|null=null,offline=false;try{const library=await loadStudyLibrary(ownerId);totalCards=library.cards.length;offline=library.offline;}catch{/* Unavailable must not masquerade as zero. */}
  const meta=await db.studyMeta.get(ownerId);const allEvents=await db.studyEvents.where('ownerId').equals(ownerId).toArray();const events=allEvents.filter(e=>!e.discarded);const days=[...new Set([...(meta?.serverDays||[]),...(meta?.legacyProgress?.days||[]),...events.map(e=>e.studyDay)])].sort();const points=(meta?.serverPoints||0)+(meta?.legacyProgress?.stars||0)*2+events.reduce((sum,e)=>sum+(e.rating==='easy'?2:e.rating==='good'?1:0),0);const last=days[days.length-1]||null;scheduleStudySync(ownerId);
  return {id:'singleton',streak:currentStreak(days),stars:Math.floor(points/2),streakDate:last,lastSessionDate:last,totalCards,syncPending:events.length,offline:offline||!!meta?.lastError,discardedEvents:allEvents.filter(e=>e.discarded).length};
}
