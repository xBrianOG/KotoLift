import { db } from '../db';
import { getStoredUser, getStoredToken } from './auth';
import type { StudyPreference, StudySyncResponse, StoredStudyState } from '../types/study';
import { scheduleRating, studyId } from './studyScheduling';
const API_BASE=import.meta.env.VITE_API_BASE||'https://kotolift.onrender.com';
const active=new Map<string,Promise<boolean>>();const dirty=new Set<string>();
export function currentStudyOwner():string|null {return getStoredUser()?.id||null;}
export function requireStudyOwner():string {const id=currentStudyOwner();if(!id)throw new Error('Please sign in again');return id;}
export function notifyStudyChange(){if(typeof window!=='undefined')window.dispatchEvent(new Event('study-sync-changed'));}
async function recordSyncError(ownerId:string,message:string){await db.transaction('rw',db.studyMeta,async()=>{const old=await db.studyMeta.get(ownerId);await db.studyMeta.put({...old,ownerId,lastError:message});});notifyStudyChange();}
async function syncOnce(ownerId:string):Promise<boolean>{
  const token=getStoredToken();if(!token||currentStudyOwner()!==ownerId)return false;
  if(typeof navigator!=='undefined'&&navigator.onLine===false){await recordSyncError(ownerId,'Offline: changes saved on this device.');return false;}
  const imports=(await db.studyReviews.where('ownerId').equals(ownerId).toArray()).filter(s=>s.needsImport).slice(0,1000);
  const pending=(await db.studyEvents.where('ownerId').equals(ownerId).toArray()).filter(e=>!e.discarded).sort((a,b)=>a.reviewedAt-b.reviewedAt||a.id.localeCompare(b.id)).slice(0,200);
  const legacyProgress=(await db.studyMeta.get(ownerId))?.legacyProgress;
  const preferences=(await db.studyPreferences.where('ownerId').equals(ownerId).toArray()).filter(p=>p.pending);
  if(currentStudyOwner()!==ownerId||getStoredToken()!==token)return false;
  const controller=new AbortController();const timeout=globalThis.setTimeout(()=>controller.abort(),30000);
  try{
    const response=await fetch(`${API_BASE}/api/study/sync`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},cache:'no-store',signal:controller.signal,body:JSON.stringify({legacyProgress,imports:imports.map(row=>row.legacyImport||row).map(({cardId,promptLang,answerLang,nextReviewAt,intervalDays,easeFactor,updatedAt})=>({cardId,promptLang,answerLang,nextReviewAt,intervalDays,easeFactor,updatedAt})),events:pending.map(({ownerId:_,discarded:__,...event})=>event),preferences:preferences.map(({key,value,updatedAt})=>({key,value,updatedAt}))})});
    if(!response.ok)throw new Error(response.status===401?'Session expired; sign in again to sync.':'Study sync temporarily unavailable.');
    const data=await response.json() as StudySyncResponse;
    if(data.userId!==ownerId||!Array.isArray(data.states)||!Array.isArray(data.accepted)||!Array.isArray(data.discarded)||!Array.isArray(data.preferences)||!Array.isArray(data.stats?.days)||!Number.isFinite(data.stats.points))throw new Error('Invalid study sync response');
    if(currentStudyOwner()!==ownerId||getStoredToken()!==token)return false;
    await db.transaction('rw',db.studyReviews,db.studyEvents,db.studyPreferences,db.studyMeta,async()=>{
      const completed=new Set(data.accepted);
      // Do not delete events created while the request was in flight, or unacknowledged events.
      await db.studyEvents.bulkDelete(pending.filter(e=>completed.has(e.id)).map(e=>[ownerId,e.id]));
      await db.studyEvents.bulkPut(pending.filter(e=>data.discarded.includes(e.id)).map(e=>({...e,discarded:true})));
      for(const row of imports){const existing=await db.studyReviews.get([ownerId,row.cardId,row.promptLang,row.answerLang]);if(existing?.needsImport)await db.studyReviews.put({...existing,needsImport:false,legacyImport:undefined});}
      const remaining=(await db.studyEvents.where('ownerId').equals(ownerId).toArray()).filter(e=>!e.discarded).sort((a,b)=>a.reviewedAt-b.reviewedAt||a.id.localeCompare(b.id));
      const grouped=new Map<string,typeof remaining>();for(const e of remaining){const id=studyId(e.cardId,e.promptLang,e.answerLang);grouped.set(id,[...(grouped.get(id)||[]),e]);}
      const merged:StoredStudyState[]=data.states.map(s=>{const id=studyId(s.cardId,s.promptLang,s.answerLang);let state={...s,id};for(const e of grouped.get(id)||[])state=scheduleRating(state,e.rating,e.reviewedAt);return {...state,ownerId,needsImport:false};});
      await db.studyReviews.bulkPut(merged);
      for(const pref of data.preferences){const local=await db.studyPreferences.get([ownerId,pref.key]);const sent=preferences.find(x=>x.key===pref.key);if(local?.pending&&(!sent||local.updatedAt!==sent.updatedAt))continue;await db.studyPreferences.put({...pref,ownerId,pending:false});}
      const meta=await db.studyMeta.get(ownerId);const handledLegacy=legacyProgress && meta?.legacyProgress?.id===legacyProgress.id && data.legacyStatus && data.legacyStatus!=='none';await db.studyMeta.put({...meta,ownerId,syncAt:Date.now(),serverDays:data.stats.days,serverPoints:data.stats.points,lastError:undefined,discardedEvents:(meta?.discardedEvents||0)+data.discarded.length,...(handledLegacy?{legacyProgress:undefined,legacyNotice:data.legacyStatus==='accepted'?'Legacy progress restored.':'Legacy progress was already restored; the original local archive was kept.'}:{})});
    });
    notifyStudyChange();
    if(imports.length===1000||pending.length===200)dirty.add(ownerId);
    return true;
  }catch(e){if(currentStudyOwner()===ownerId)await recordSyncError(ownerId,e instanceof Error?e.message:'Study sync temporarily unavailable.');return false;}
  finally{clearTimeout(timeout);}
}
// Serialized per user. Re-request during a flight queues another sync rather than losing a rating.
export function syncStudy(ownerId=currentStudyOwner()):Promise<boolean>{if(!ownerId||ownerId!==currentStudyOwner())return Promise.resolve(false);dirty.add(ownerId);const old=active.get(ownerId);if(old)return old;
  const job=(async()=>{let ok=false;do{dirty.delete(ownerId);ok=await syncOnce(ownerId);}while(dirty.has(ownerId)&&currentStudyOwner()===ownerId&&(ok||typeof navigator==='undefined'||navigator.onLine!==false));return ok;})().finally(()=>active.delete(ownerId));active.set(ownerId,job);return job;}
export function scheduleStudySync(ownerId=currentStudyOwner()){if(ownerId)void syncStudy(ownerId).catch(()=>undefined);}
export async function saveStudyPreference(preference:StudyPreference,ownerId=requireStudyOwner()){if(currentStudyOwner()!==ownerId)return;await db.studyPreferences.put({...preference,ownerId,pending:true});notifyStudyChange();scheduleStudySync(ownerId);}
