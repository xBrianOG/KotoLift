import {beforeEach,describe,it,expect,vi} from 'vitest';
const mock=vi.hoisted(()=>({owner:'a',logged:true,get:vi.fn(),create:vi.fn(),review:vi.fn()}));
vi.mock('../src/services/auth',()=>({getStoredUser:()=>({id:mock.owner}),isLoggedIn:()=>mock.logged}));
vi.mock('../src/services/cards',()=>({getAllCards:mock.get,createCard:mock.create}));
vi.mock('../src/services/review',()=>({ensureReviewStates:mock.review}));
import {saveImmersionCard} from '../src/services/immersionCards';
beforeEach(()=>{mock.owner='a';mock.logged=true;mock.get.mockReset().mockResolvedValue([]);mock.create.mockReset().mockResolvedValue({id:'created'});mock.review.mockReset().mockResolvedValue(undefined);});
describe('account-scoped immersion card saving',()=>{
 it('uses the target language and authentic source context, coalescing rapid duplicate saves',async()=>{
  const notes='Immersion clip: ja-meeting-intro @ 69380\nTime: 01:09';const p=saveImmersionCard('a','ja','en','会議','meeting',notes);const q=saveImmersionCard('a','ja','en','会議','meeting',notes);expect(await p).toBe('saved');expect(await q).toBe('saved');expect(mock.create).toHaveBeenCalledOnce();expect(mock.create).toHaveBeenCalledWith('会議','meeting','',['immersion'],notes,'ja',undefined,undefined,undefined,'会議');expect(mock.review).toHaveBeenCalledOnce();
 });
 it('recognizes existing bilingual cards and avoids overwrites or duplicate pronunciation requests',async()=>{mock.get.mockResolvedValue([{jaText:'会議',enText:'Meeting',tags:[]}]);expect(await saveImmersionCard('a','ja','en','会議','meeting','context')).toBe('existing');expect(mock.create).not.toHaveBeenCalled();});
 it('rejects invalid session, missing translation and excessive fields before writing',()=>{expect(()=>saveImmersionCard('b','ja','en','会議','meeting','context')).toThrow();expect(()=>saveImmersionCard('a','ja','en','会議','','context')).toThrow();expect(()=>saveImmersionCard('a','ja','en','会議','x'.repeat(501),'context')).toThrow();expect(mock.create).not.toHaveBeenCalled();});
 it('does not save into a switched account when card list finishes',async()=>{let resolve!:(x:unknown[])=>void;mock.get.mockReturnValue(new Promise(r=>resolve=r));const result=saveImmersionCard('a','ja','en','会議','meeting','context');mock.owner='b';resolve([]);await expect(result).rejects.toThrow('Account changed');expect(mock.create).not.toHaveBeenCalled();});
 it('treats a confirmed card as saved if review state cannot be prepared immediately',async()=>{mock.review.mockRejectedValue(Error('offline'));expect(await saveImmersionCard('a','en','ja','apple','りんご','source')).toBe('saved');expect(mock.create).toHaveBeenCalledOnce();});
});
