import type {Card,ReviewDirection,ReviewState} from '../types';
const standard=[['ja','en'],['ja','es'],['en','ja'],['es','ja']] as const;
const available=(card:Card,lang:string)=>!!(card.translations?.[lang]||(lang==='ja'?card.jaText:lang==='en'?card.enText:card.esText)||(card.sourceLang===lang?card.sourceText:undefined))?.trim();
/** A snapshot of the same selected direction(s) as ReviewScreen. New cards are due; only owned available translations count. */
export function countDueReviewPrompts(cards:readonly Card[],states:readonly ReviewState[],direction:ReviewDirection,now=Date.now()):number{
  const dirs=direction==='mixed'?standard:standard.filter(([from,to])=>`${from}-${to}`===direction);
  const recent=new Map<string,ReviewState>();
  for(const state of states){
    const key=JSON.stringify([state.cardId,state.promptLang,state.answerLang]);
    if(!recent.has(key)||recent.get(key)!.updatedAt<state.updatedAt)recent.set(key,state);
  }
  let due=0;
  for(const card of cards)for(const [from,to] of dirs){
    if(!available(card,from)||!available(card,to))continue;
    const state=recent.get(JSON.stringify([card.id,from,to]));
    if(!state||state.nextReviewAt<=now)due++;
  }
  return due;
}
