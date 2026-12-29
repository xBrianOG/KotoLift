import { db } from '../db';
import type { Card } from '../types';
import { getAllCards, isCardAuthError } from './cards';
import { currentStudyOwner, requireStudyOwner, notifyStudyChange } from './studySync';
export interface StudyLibrary {cards:Card[];offline:boolean;loadedAt:number;}
const requests=new Map<string,Promise<StudyLibrary>>();
const readCache=async(ownerId:string)=>{const meta=await db.studyMeta.get(ownerId);return meta?.cardsLoadedAt?{cards:(await db.studyCards.where('ownerId').equals(ownerId).toArray()).map(x=>x.card),offline:true,loadedAt:meta.cardsLoadedAt}:null;};
async function fetchLibrary(ownerId:string):Promise<StudyLibrary>{
  const cards=await getAllCards();if(currentStudyOwner()!==ownerId)throw new Error('Account changed while loading cards');const loadedAt=Date.now();
  await db.transaction('rw',db.studyCards,db.studyMeta,async()=>{await db.studyCards.where('ownerId').equals(ownerId).delete();await db.studyCards.bulkPut(cards.map(card=>({ownerId,id:card.id,card})));const meta=await db.studyMeta.get(ownerId);await db.studyMeta.put({...meta,ownerId,cardsLoadedAt:loadedAt});});notifyStudyChange();return {cards,offline:false,loadedAt};
}
export async function loadStudyLibrary(ownerId=requireStudyOwner()):Promise<StudyLibrary>{
  if(currentStudyOwner()!==ownerId)throw new Error('Account changed');const cached=await readCache(ownerId);
  if(typeof navigator!=='undefined'&&navigator.onLine===false){if(cached)return cached;throw new Error('Connect once to download your cards for offline study.');}
  let request=requests.get(ownerId);if(!request){request=fetchLibrary(ownerId).finally(()=>requests.delete(ownerId));requests.set(ownerId,request);}
  let timer:ReturnType<typeof setTimeout>|undefined;
  try {const library=cached?await Promise.race([request,new Promise<StudyLibrary>(r=>{timer=setTimeout(()=>r(cached),6000);})]):await request;if(currentStudyOwner()!==ownerId)throw new Error("Account changed");return library;}
  catch(err){if(!isCardAuthError(err)&&cached&&currentStudyOwner()===ownerId)return cached;throw err;}
  finally{if(timer)clearTimeout(timer);}
}
