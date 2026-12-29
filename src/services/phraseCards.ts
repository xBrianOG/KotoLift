import {createCard,getAllCards} from './cards';
import {ensureReviewStates} from './review';
import {getStoredUser} from './auth';
import type {Phrase} from '../content/englishPhrases';
import type {Card} from '../types';
const normalize=(value:string|undefined)=>value?.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").trim().replace(/\s+/g,' ')||'';
const inFlight=new Map<string,Promise<'saved'|'existing'>>();
const field=(card:Card,lang:'ja'|'en')=>lang==='ja'?card.jaText||card.translations?.ja||(card.sourceLang==='ja'?card.sourceText:undefined):card.enText||card.translations?.en||(card.sourceLang==='en'?card.sourceText:undefined);
export function savePhraseCard(phrase:Phrase):Promise<'saved'|'existing'>{
 const owner=getStoredUser()?.id;if(!owner)return Promise.reject(new Error('Please sign in'));
 const key=owner+':'+phrase.id;const current=inFlight.get(key);if(current)return current;
 const run=(async()=>{const cards=await getAllCards();if(getStoredUser()?.id!==owner)throw new Error('Account changed');if(cards.some(card=>normalize(field(card,'ja'))===normalize(phrase.ja)&&normalize(field(card,'en'))===normalize(phrase.en)))return 'existing' as const;
 const card=await createCard(phrase.en,phrase.en,'',['daily-english'],`${phrase.tip}\n${phrase.example}\n${phrase.exampleJa}`,'en',undefined,undefined,undefined,phrase.ja);if(getStoredUser()?.id!==owner)throw new Error('Account changed');try{await ensureReviewStates(card);}catch{/* Existing review reconciliation will seed the card. Do not retry its creation. */}return 'saved' as const;})();
 inFlight.set(key,run);return run.finally(()=>inFlight.delete(key));
}
