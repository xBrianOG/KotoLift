import {db} from '../db';
import {requireStudyOwner,currentStudyOwner,notifyStudyChange,scheduleStudySync} from './studySync';
import {studyDay} from './studyScheduling';
import {v4 as uuidv4} from 'uuid';
import type {StudyPreferenceKey} from '../types/study';
const keys:StudyPreferenceKey[]=['nativeLang','learningMode','quizSize','secondaryLang','preferredTTSLang'];
function oldNumber(value:unknown,limit:number){const n=Number(value);return Number.isFinite(n)?Math.min(limit,Math.max(0,Math.floor(n))):0;}
export async function legacyDeviceAvailable():Promise<boolean>{return !(await db.studyLegacyClaims.get('device'))&&Boolean(await db.userStats.get('singleton')||await db.userSettings.get('singleton')||localStorage.getItem('userStats.streak')||localStorage.getItem('settings.nativeLang'));}
// Caller must explicitly tell the current account that these old, unscoped values are theirs.
export async function restoreLegacyDeviceProgress():Promise<void>{const ownerId=requireStudyOwner();const oldStats=await db.userStats.get('singleton');const oldSettings=await db.userSettings.get('singleton');const stars=oldNumber(oldStats?.stars??localStorage.getItem('userStats.stars'),1000000);const streak=oldNumber(oldStats?.streak??localStorage.getItem('userStats.streak'),3650);const last=new Date(oldStats?.streakDate||localStorage.getItem('userStats.streakDate')||'');const days:string[]=[];if(Number.isFinite(last.getTime())&&last.getTime()<=Date.now()+86400000)for(let i=0;i<streak;i++)days.push(studyDay(new Date(last.getFullYear(),last.getMonth(),last.getDate()-i).getTime()));const progress={id:uuidv4(),stars,days};
  if(currentStudyOwner()!==ownerId)throw Error('Account changed');await db.transaction('rw',db.studyLegacyClaims,db.studyMeta,db.studyPreferences,db.userSettings,async()=>{
    if(await db.studyLegacyClaims.get('device'))throw Error('This device archive has already been claimed.');
    await db.studyLegacyClaims.put({id:'device',ownerId,progress});const meta=await db.studyMeta.get(ownerId);await db.studyMeta.put({...meta,ownerId,legacyProgress:progress});
    // Do not overwrite any newer account preferences. Old media/custom backgrounds remain archived.
    for(const key of keys){const raw=oldSettings?.[key]??localStorage.getItem(`settings.${key}`);const value=key==='quizSize'?Number(raw):raw;const valid=key==='quizSize'?[5,10,15].includes(value as number):key==='learningMode'?['passive','active','mixed'].includes(String(value)):key==='preferredTTSLang'?['auto','ja','en','es'].includes(String(value)):['ja','en','es'].includes(String(value));if(valid&&!(await db.studyPreferences.get([ownerId,key])))await db.studyPreferences.put({ownerId,key,value:value!,updatedAt:0,pending:true});}
  });notifyStudyChange();scheduleStudySync(ownerId);
}
