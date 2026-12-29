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

import {exampleFor,noteFor,type DailyPair,type DailyPhrase,type DailyLanguage} from '../content/dailyPhrases';
export function saveDailyPhraseCard(phrase:DailyPhrase,pair:DailyPair):Promise<'saved'|'existing'>{
 if(pair.native==='ja'&&pair.target==='en')return savePhraseCard(phrase);
 const owner=getStoredUser()?.id;if(!owner)return Promise.reject(new Error('Please sign in'));
 const key=owner+':'+pair.native+'-'+pair.target+':'+phrase.id;const current=inFlight.get(key);if(current)return current;
 const get=(card:Card,lang:DailyLanguage)=>lang==='es'?card.esText||card.translations?.es||(card.sourceLang==='es'?card.sourceText:undefined):field(card,lang);
 const run=(async()=>{const cards=await getAllCards();if(getStoredUser()?.id!==owner)throw new Error('Account changed');if(cards.some(card=>normalize(get(card,pair.native))===normalize(phrase[pair.native])&&normalize(get(card,pair.target))===normalize(phrase[pair.target])))return 'existing' as const;
 const texts={ja:'',en:'',es:''};texts[pair.native]=phrase[pair.native];texts[pair.target]=phrase[pair.target];const notes=[noteFor(phrase,pair),pair.target==='ja'?phrase.reading:undefined,exampleFor(phrase,pair.target),exampleFor(phrase,pair.native)].filter(Boolean).join('\n');
 const card=await createCard(phrase[pair.target],texts.en,texts.es,[`daily-${pair.target==='ja'?'japanese':pair.target==='es'?'spanish':'english'}`],notes,pair.target,undefined,undefined,undefined,texts.ja);if(getStoredUser()?.id!==owner)throw new Error('Account changed');try{await ensureReviewStates(card);}catch{/* do not retry an already acknowledged create */}return 'saved' as const;})();
 inFlight.set(key,run);return run.finally(()=>inFlight.delete(key));
}
