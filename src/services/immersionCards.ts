import {getStoredUser,isLoggedIn} from './auth';
import {createCard,getAllCards} from './cards';
import {ensureReviewStates} from './review';
import {validateChatCardFields} from './chatCardImport';
import type {DailyLanguage} from '../content/dailyPhrases';
import {normalizeWord} from './immersion';
import type {Card} from '../types';
const inFlight=new Map<string,Promise<'saved'|'existing'>>();
export function saveImmersionCard(owner:string,front:DailyLanguage,back:DailyLanguage,phrase:string,meaning:string,notes:string):Promise<'saved'|'existing'>{
 const assertOwner=()=>{if(!owner||!isLoggedIn()||getStoredUser()?.id!==owner)throw Error('Account changed. Sign in again before saving.');};
 assertOwner();if(phrase.trim().length>240||meaning.trim().length>240)throw Error('Use up to 240 characters per language for pronunciation.');if(front===back)throw Error('Choose two different languages.');
 const texts={ja:'',en:'',es:''};texts[front]=phrase; texts[back]=meaning;
 const result=validateChatCardFields({front,...texts,notes,tags:'immersion'});if(!result.ok)throw Error('Enter both languages and keep each phrase under 500 characters.');
 const draft=result.draft;
 const cardField=(card:Card,lang:DailyLanguage)=>card[lang==='ja'?'jaText':lang==='en'?'enText':'esText']||card.translations?.[lang]||(card.sourceLang===lang?card.sourceText:undefined)||'';
 const key=JSON.stringify([owner,front,back,normalizeWord(draft[front]),normalizeWord(draft[back])]);
 const current=inFlight.get(key);if(current)return current;
 const run=(async()=>{
  const existing=await getAllCards();assertOwner();
  if(existing.some(card=>normalizeWord(cardField(card,front))===normalizeWord(draft[front])&&normalizeWord(cardField(card,back))===normalizeWord(draft[back])))return 'existing' as const;
  const card=await createCard(draft[front],draft.en,draft.es,draft.tags,draft.notes,front,undefined,undefined,undefined,draft.ja);
  assertOwner();try{await ensureReviewStates(card);}catch{/* confirmed save; never recreate */}
  assertOwner();return 'saved' as const;
 })();inFlight.set(key,run);return run.finally(()=>inFlight.delete(key));
}
