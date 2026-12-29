import { db } from '../db';
import type { Card, ReviewState, Rating, Language } from '../types';
import type { StudyLanguage, StoredStudyState } from '../types/study';
import { v4 as uuidv4 } from 'uuid';
import { loadStudyLibrary } from './studyLibrary';
import { currentStudyOwner, requireStudyOwner, scheduleStudySync, syncStudy, notifyStudyChange } from './studySync';
import { newStudyState, scheduleRating, studyDay, studyId } from './studyScheduling';
const supported:StudyLanguage[]=['ja','en','es'];
const isSupported=(lang:string):lang is StudyLanguage=>supported.includes(lang as StudyLanguage);
function available(card:Card,lang:StudyLanguage){return Boolean((card.translations?.[lang]||(lang==='ja'?card.jaText:lang==='en'?card.enText:card.esText)||(card.sourceLang===lang?card.sourceText:undefined))?.trim());}
export function cardDirections(card:Card){const langs=supported.filter(l=>available(card,l));return langs.flatMap(promptLang=>langs.filter(answerLang=>answerLang!==promptLang).map(answerLang=>({promptLang,answerLang})));}
async function reconcile(ownerId:string,cards:Card[]){
  if(currentStudyOwner()!==ownerId)throw new Error('Account changed');
  const owned=new Set(cards.map(c=>c.id));
  await db.transaction('rw',db.studyReviews,db.reviewStates,async()=>{
    const existing=await db.studyReviews.where('ownerId').equals(ownerId).toArray();const byId=new Map(existing.map(s=>[s.id,s]));
    // Legacy state IDs are global; only import rows whose card IDs the authenticated library confirms it owns.
    const legacy=(await db.reviewStates.toArray()).filter(s=>owned.has(s.cardId)&&isSupported(s.promptLang)&&isSupported(s.answerLang));
    const oldById=new Map<string,ReviewState>();for(const row of legacy){const key=studyId(row.cardId,row.promptLang as StudyLanguage,row.answerLang as StudyLanguage);const prior=oldById.get(key);if(!prior||prior.updatedAt<row.updatedAt)oldById.set(key,row);}
    const additions:StoredStudyState[]=[];
    for(const card of cards)for(const d of cardDirections(card)){const seed=newStudyState(card.id,d.promptLang,d.answerLang);if(byId.has(seed.id))continue;const old=oldById.get(seed.id);const reviewed=old&&Number.isFinite(old.nextReviewAt)&&old.nextReviewAt>=0&&Number.isInteger(old.intervalDays)&&old.intervalDays>=0&&old.intervalDays<=36500&&Number.isFinite(old.updatedAt)&&old.updatedAt>=0&&(old.intervalDays>0||old.nextReviewAt>old.updatedAt+1000);
      if(reviewed&&old){const ef=(old as ReviewState & {easeFactor?:number}).easeFactor;const imported={...seed,nextReviewAt:old.nextReviewAt,intervalDays:old.intervalDays,updatedAt:old.updatedAt,easeFactor:Math.max(1.3,Math.min(10,Number.isFinite(ef)?ef!:2.5))};additions.push({...imported,ownerId,needsImport:true,legacyImport:imported});}
      else additions.push({...seed,ownerId});}
    await db.studyReviews.bulkPut(additions);
  });
}
export async function ensureReviewStates(card:Card):Promise<void>{const ownerId=requireStudyOwner();await reconcile(ownerId,[card]);}
export async function createReviewState(cardId:string,promptLang:Language,answerLang:Language):Promise<ReviewState>{const ownerId=requireStudyOwner();if(!isSupported(promptLang)||!isSupported(answerLang)||promptLang===answerLang)throw new Error('Invalid review direction');const state={...newStudyState(cardId,promptLang,answerLang),ownerId};const existing=await db.studyReviews.get([ownerId,cardId,promptLang,answerLang]);if(existing)return existing;await db.studyReviews.put(state);return state;}
async function getQueue(directions:Array<{promptLang:Language;answerLang:Language}>,limit:number,practice:boolean):Promise<Array<StoredStudyState&{card:Card}>>{
  const ownerId=requireStudyOwner();const library=await loadStudyLibrary(ownerId);await reconcile(ownerId,library.cards);
  // Allow the learner to start from verified cache if the server is slow; eventual sync is durable.
  if(!library.offline){let timer:ReturnType<typeof setTimeout>|undefined;try{await Promise.race([syncStudy(ownerId),new Promise(r=>{timer=setTimeout(r,4500);})]);}finally{if(timer)clearTimeout(timer);}}
  if(currentStudyOwner()!==ownerId)throw new Error('Account changed');
  const cardMap=new Map(library.cards.map(c=>[c.id,c]));const eligible=(await db.studyReviews.where('ownerId').equals(ownerId).toArray()).filter(s=>(practice||s.nextReviewAt<=Date.now())&&directions.some(d=>d.promptLang===s.promptLang&&d.answerLang===s.answerLang)&&cardMap.has(s.cardId)&&available(cardMap.get(s.cardId)!,s.promptLang)&&available(cardMap.get(s.cardId)!,s.answerLang));
  if(practice){for(let i=eligible.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[eligible[i],eligible[j]]=[eligible[j],eligible[i]];}}
  else eligible.sort((a,b)=>a.nextReviewAt-b.nextReviewAt||a.cardId.localeCompare(b.cardId));
  return eligible.slice(0,limit).map(s=>({...s,card:cardMap.get(s.cardId)!}));
}
export function getDueReviewStates(promptLang:Language,answerLang:Language,limit=1000){return getQueue([{promptLang,answerLang}],limit,false);}
export function getMixedReviewStates(directions:Array<{promptLang:Language;answerLang:Language}>,limit=1000){return getQueue(directions,limit,false);}
export function getPracticeReviewStates(promptLang:Language,answerLang:Language,limit=100){return getQueue([{promptLang,answerLang}],limit,true);}
export function getMixedPracticeReviewStates(directions:Array<{promptLang:Language;answerLang:Language}>,limit=100){return getQueue(directions,limit,true);}
export async function rateReview(rating:Rating,reviewState:ReviewState):Promise<void>{
  const ownerId=requireStudyOwner();const scoped=reviewState as Partial<StoredStudyState>;if(scoped.ownerId!==ownerId||!isSupported(reviewState.promptLang)||!isSupported(reviewState.answerLang))throw new Error('Review account or direction changed.');const reviewedAt=Date.now();
  await db.transaction('rw',db.studyReviews,db.studyEvents,async()=>{const current=await db.studyReviews.get([ownerId,reviewState.cardId,reviewState.promptLang,reviewState.answerLang]);if(!current)throw new Error('Review card unavailable');if(currentStudyOwner()!==ownerId)throw new Error('Account changed');const event={ownerId,id:uuidv4(),cardId:current.cardId,promptLang:current.promptLang,answerLang:current.answerLang,rating,reviewedAt,studyDay:studyDay(reviewedAt)};await db.studyEvents.add(event);await db.studyReviews.put({...scheduleRating(current,rating,reviewedAt),ownerId,needsImport:current.needsImport,legacyImport:current.legacyImport});});
  notifyStudyChange();scheduleStudySync(ownerId);
}
