import type { Card, Rating, ReviewState } from './index';
export type StudyLanguage = 'ja'|'en'|'es';
export type StudyPreferenceKey = 'nativeLang'|'learningMode'|'quizSize'|'secondaryLang'|'preferredTTSLang';
export interface StudyState extends Omit<ReviewState,'promptLang'|'answerLang'> { promptLang:StudyLanguage;answerLang:StudyLanguage;easeFactor:number; }
export interface StoredStudyState extends StudyState { ownerId:string; needsImport?:boolean; legacyImport?:StudyState; }
export interface StudyEvent { id:string;cardId:string;promptLang:StudyLanguage;answerLang:StudyLanguage;rating:Rating;reviewedAt:number;studyDay:string; }
export interface StoredStudyEvent extends StudyEvent { ownerId:string; discarded?:boolean; }
export interface StudyPreference {key:StudyPreferenceKey;value:string|number;updatedAt:number;}
export interface StoredStudyPreference extends StudyPreference {ownerId:string;pending:boolean;}
export interface CachedStudyCard {ownerId:string;id:string;card:Card;}
export interface LegacyStudyProgress {id:string;stars:number;days:string[];}
export interface LegacyStudyClaim {id:string;ownerId:string;progress:LegacyStudyProgress;}
export interface StudyMeta {legacyProgress?:LegacyStudyProgress;legacyNotice?:string;ownerId:string; cardsLoadedAt?:number; syncAt?:number; serverDays?:string[];serverPoints?:number; lastError?:string; discardedEvents?:number;}
export interface StudySyncResponse {userId:string;legacyStatus?:"none"|"accepted"|"already_imported"|"already_claimed";states:Omit<StudyState,'id'>[];preferences:StudyPreference[];accepted:string[];discarded:string[];stats:{days:string[];points:number};serverTime:number;}
