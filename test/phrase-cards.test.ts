import {describe,it,expect,vi,beforeEach} from 'vitest';
const m=vi.hoisted(()=>({getStoredUser:vi.fn(()=>({id:'learner-a'})),getAllCards:vi.fn(),createCard:vi.fn(),ensureReviewStates:vi.fn()}));
vi.mock('../src/services/auth',()=>({getStoredUser:m.getStoredUser}));vi.mock('../src/services/cards',()=>({getAllCards:m.getAllCards,createCard:m.createCard}));vi.mock('../src/services/review',()=>({ensureReviewStates:m.ensureReviewStates}));
import {saveDailyPhraseCard,savePhraseCard} from '../src/services/phraseCards';import {englishPacks} from '../src/content/englishPhrases';
import {dailyPacks} from '../src/content/dailyPhrases';
const daily=dailyPacks[0].phrases[0];
const phrase=englishPacks[0].phrases[0];
beforeEach(()=>{vi.clearAllMocks();m.getStoredUser.mockReturnValue({id:'learner-a'});m.getAllCards.mockResolvedValue([]);m.createCard.mockResolvedValue({id:'new-card'});m.ensureReviewStates.mockResolvedValue(undefined);});
describe('save original lesson phrase in personal review cards',()=>{
 it('saves English/Japanese without requiring Spanish',async()=>{expect(await savePhraseCard(phrase)).toBe('saved');expect(m.createCard).toHaveBeenCalledWith(phrase.en,phrase.en,'',['daily-english'],`${phrase.tip}\n${phrase.example}\n${phrase.exampleJa}`,'en',undefined,undefined,undefined,phrase.ja);});
 it('avoids creating exact duplicate pairs',async()=>{m.getAllCards.mockResolvedValue([{id:'stored',sourceLang:'en',sourceText:phrase.en,translations:{ja:phrase.ja}}]);expect(await savePhraseCard(phrase)).toBe('existing');expect(m.createCard).not.toHaveBeenCalled();});
 it('deduplicates concurrent presses and never recreates after local seeding error',async()=>{m.ensureReviewStates.mockRejectedValue(new Error('local'));const a=savePhraseCard(phrase),b=savePhraseCard(phrase);expect(await Promise.all([a,b])).toEqual(['saved','saved']);expect(m.createCard).toHaveBeenCalledOnce();});
 it('aborts if the account changes before saving',async()=>{m.getAllCards.mockImplementation(async()=>{m.getStoredUser.mockReturnValue({id:'learner-b'});return [];});await expect(savePhraseCard(phrase)).rejects.toThrow('Account changed');expect(m.createCard).not.toHaveBeenCalled();});
});

describe('daily cards follow selected pair',()=>{
 it('saves Japanese as source when English is native, without Spanish',async()=>{expect(await saveDailyPhraseCard(daily,{native:'en',target:'ja'})).toBe('saved');expect(m.createCard).toHaveBeenCalledWith(daily.ja,daily.en,'',['daily-japanese'],expect.stringContaining(daily.reading),'ja',undefined,undefined,undefined,daily.ja);});
 it('saves Spanish as source when English is native, without Japanese',async()=>{expect(await saveDailyPhraseCard(daily,{native:'en',target:'es'})).toBe('saved');expect(m.createCard).toHaveBeenCalledWith(daily.es,daily.en,daily.es,['daily-spanish'],expect.any(String),'es',undefined,undefined,undefined,'');});
 it('avoids a duplicate pair regardless of source direction',async()=>{m.getAllCards.mockResolvedValue([{id:'stored',sourceLang:'en',sourceText:daily.en,translations:{ja:daily.ja}}]);expect(await saveDailyPhraseCard(daily,{native:'en',target:'ja'})).toBe('existing');expect(m.createCard).not.toHaveBeenCalled();});
});
