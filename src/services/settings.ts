import { db } from '../db';
import { currentStudyOwner, notifyStudyChange, saveStudyPreference } from './studySync';
import type { StudyPreferenceKey } from '../types/study';
export type NativeLanguage='en'|'es'|'ja';
export type LearningMode='passive'|'active'|'mixed';
export type SecondaryLanguage='en'|'es'|'ja';
export type TTSLanguage='auto'|'en'|'ja'|'es';
export interface LearningSettings {nativeLang:NativeLanguage;learningMode:LearningMode;preferWhisper:boolean;quizSize:number;dailyReminderEnabled:boolean;dailyReminderTime:string;customBackground:string|null;glassEnabled:boolean;avatar:string|null;secondaryLang:SecondaryLanguage;preferredTTSLang:TTSLanguage;}
const DEFAULTS:LearningSettings={nativeLang:'en',learningMode:'mixed',preferWhisper:false,quizSize:10,dailyReminderEnabled:false,dailyReminderTime:'19:00',customBackground:null,glassEnabled:true,avatar:null,secondaryLang:'ja',preferredTTSLang:'auto'};
const syncKeys:StudyPreferenceKey[]=['nativeLang','learningMode','quizSize','secondaryLang','preferredTTSLang'];
let cache:{ownerId:string;settings:LearningSettings}|null=null;
export function clearSettingsCache(){cache=null;}
async function readSettings(ownerId:string):Promise<LearningSettings>{
  // Old singleton is intentionally not exposed to a new login. Retain it as a recovery archive.
  const device=await db.userSettings.get(`account:${ownerId}`);const learning={...DEFAULTS};
  if(device){learning.preferWhisper=device.preferWhisper;learning.dailyReminderEnabled=device.dailyReminderEnabled;learning.dailyReminderTime=device.dailyReminderTime;learning.customBackground=device.customBackground;learning.glassEnabled=device.glassEnabled;learning.avatar=device.avatar;}
  for(const pref of await db.studyPreferences.where('ownerId').equals(ownerId).toArray())Object.assign(learning,{[pref.key]:pref.value});
  return learning;
}
export function getLearningSettings():LearningSettings {const ownerId=currentStudyOwner();return cache?.ownerId===ownerId&&cache?{...cache.settings}:{...DEFAULTS};}
export async function initSettings():Promise<LearningSettings>{const ownerId=currentStudyOwner();if(!ownerId){clearSettingsCache();return {...DEFAULTS};}const settings=await readSettings(ownerId);if(currentStudyOwner()===ownerId)cache={ownerId,settings};return currentStudyOwner()===ownerId?settings:{...DEFAULTS};}
async function patchSettings(patch:Partial<LearningSettings>){const ownerId=currentStudyOwner();if(!ownerId)return;const current=await readSettings(ownerId);if(currentStudyOwner()!==ownerId)return;const next={...current,...patch};
  if(Object.keys(patch).some(k=>!syncKeys.includes(k as StudyPreferenceKey)))await db.userSettings.put({id:`account:${ownerId}`,...next});
  for(const key of syncKeys){if(patch[key]!==undefined)await saveStudyPreference({key,value:patch[key]!,updatedAt:Date.now()},ownerId);}
  if(currentStudyOwner()===ownerId)cache={ownerId,settings:next};notifyStudyChange();}
export const setNativeLang=(nativeLang:NativeLanguage)=>{const current=getLearningSettings();return patchSettings({nativeLang,...(current.secondaryLang===nativeLang?{secondaryLang:nativeLang==='en'?'ja':'en'}:{})});};
export const setLearningMode=(learningMode:LearningMode)=>patchSettings({learningMode});
export const setPreferWhisper=(preferWhisper:boolean)=>patchSettings({preferWhisper});
export const setQuizSize=(quizSize:number)=>patchSettings({quizSize});
export const setDailyReminder=(dailyReminderEnabled:boolean,dailyReminderTime:string)=>patchSettings({dailyReminderEnabled,dailyReminderTime});
export const setCustomBackground=(customBackground:string|null)=>patchSettings({customBackground});
export const setGlassEnabled=(glassEnabled:boolean)=>patchSettings({glassEnabled});
export const setAvatar=(avatar:string|null)=>patchSettings({avatar});
export const getSecondaryLang=():SecondaryLanguage=>getLearningSettings().secondaryLang;
export const setSecondaryLang=(secondaryLang:SecondaryLanguage)=>patchSettings({secondaryLang});
export const setPreferredTTSLang=(preferredTTSLang:TTSLanguage)=>patchSettings({preferredTTSLang});
