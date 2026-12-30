// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
let owner='fixture-a';
vi.mock('../src/services/auth',()=>({getStoredUser:()=>({id:owner}),getAuthHeaders:()=>({Authorization:'Bearer fake'})}));
vi.mock('../src/services/settings',()=>({getLearningSettings:()=>({preferredTTSLang:'auto',secondaryLang:'ja'})}));
import {AudioControls} from '../src/components/AudioControls';
class Player{
 play=vi.fn().mockResolvedValue(undefined);pause=vi.fn();preload='';volume=1;onplaying:(()=>void)|null=null;onended:(()=>void)|null=null;onerror:(()=>void)|null=null;
 constructor(public src:string){players.push(this);}
}
let root:Root,container:HTMLDivElement,players:Player[],speech:ReturnType<typeof vi.fn>;
const ja='固有のテストフレーズです。',en='A unique fixture sentence';
const url='https://fixture-storage.invalid/path.mp3?token=fixture-only';
const fresh=(status:string,text=ja,other:Record<string,unknown>={})=>({ok:true,status:200,json:async()=>({status,text,...other})} as Response);
const btn=(label:string)=>container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
const mount=async(card='card-fixture',j=ja,e=en)=>act(async()=>{root.render(<AudioControls cardId={card} text={j} lang="ja" jaContent={j} enContent={e} showPractice={false}/>);});
const tick=(ms:number)=>act(async()=>{await vi.advanceTimersByTimeAsync(ms);});
const tap=(label:string)=>act(async()=>btn(label).click());
const isEnglish=(input:unknown)=>String(input).endsWith('/en');
const select=async(lang:string)=>act(async()=>{const el=container.querySelector<HTMLSelectElement>('select')!;el.value=lang;el.dispatchEvent(new Event('change',{bubbles:true}));});
beforeEach(()=>{
 owner='fixture-a';
 vi.useFakeTimers();vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.stubGlobal('fetch',vi.fn());
 Object.defineProperty(document,'hidden',{configurable:true,value:false});
 Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
 players=[];speech=vi.fn();
 vi.stubGlobal('Audio',Player);vi.stubGlobal('speechSynthesis',{speak:speech,getVoices:()=>[],cancel:vi.fn()});
 container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
});
afterEach(()=>{act(()=>root.unmount());container.remove();vi.useRealTimers();vi.unstubAllGlobals();});
describe('personal cards use only their selected recorded voice',()=>{
 it('shows pending, polls status, plays cached signed audio, and switches to other generated language',async()=>{
   let calls=0;
   vi.mocked(fetch).mockImplementation(async input=>isEnglish(input)?fresh('ready',en,{url:'https://fixture-storage.invalid/en.mp3'}):++calls===1?fresh('pending'):fresh('ready',ja,{url,expiresIn:900}));
   await mount();
   expect(container.textContent).toContain('Preparing pronunciation');expect(btn('Listen').disabled).toBe(true);
   await tap('Listen');expect(players).toHaveLength(0);expect(speech).not.toHaveBeenCalled();
   await tick(4000);expect(btn('Listen').disabled).toBe(false);await tap('Listen');
   expect(players[0].src).toBe(url);expect(players[0].play).toHaveBeenCalledOnce();
   await act(async()=>players[0].onended?.());
   await select('en');expect(vi.mocked(fetch).mock.calls.some(([input])=>String(input).includes('/card-fixture/en'))).toBe(true);expect(btn('Listen').disabled).toBe(false);await tap('Listen');
   expect(players[1].src).toBe('https://fixture-storage.invalid/en.mp3');expect(speech).not.toHaveBeenCalled();
 });
 it('retries failed generation explicitly, while never offering any robotic fallback',async()=>{
   let calls=0;
   vi.mocked(fetch).mockImplementation(async(input,init)=>isEnglish(input)?fresh('ready',en,{url}):init?.method==='POST'?({ok:true,status:202} as Response):++calls===1?fresh('error'):calls===2?fresh('pending'):fresh('ready',ja,{url}));
   await mount();expect(container.textContent).toContain('Could not prepare pronunciation');
   expect(btn('Listen').disabled).toBe(true);expect(btn('Try device voice')).toBeNull();expect(btn('Try browser voice')).toBeNull();expect(btn('Try cloud audio')).toBeNull();
   const retry=Array.from(container.querySelectorAll('button')).find(b=>b.textContent==='Retry pronunciation')!;
   await act(async()=>retry.click());expect(vi.mocked(fetch).mock.calls.some(([input,init])=>String(input).endsWith('/ja/retry')&&init?.method==='POST')).toBe(true);
   expect(container.textContent).toContain('Preparing pronunciation');
   await tick(4000);await tap('Listen');expect(players[0].src).toBe(url);expect(speech).not.toHaveBeenCalled();
 });
 it('does not use a previous card or account response after a switch',async()=>{
   let late:(r:Response)=>void=()=>{};
   vi.mocked(fetch).mockImplementation(input=>isEnglish(input)?Promise.resolve(fresh('ready',en,{url})):String(input).includes('/card-fixture/')?new Promise(r=>{late=r;}):Promise.resolve(fresh('ready','別の文です。',{url:'https://fixture-storage.invalid/new.mp3'})));
   await mount();await mount('new-card','別の文です。');
   await act(async()=>late(fresh('ready',ja,{url})));
   await tap('Listen');expect(players[0].src).toContain('new.mp3');
   await act(async()=>players[0].onended?.());
   owner='fixture-b';
   vi.mocked(fetch).mockImplementation(async input=>fresh('pending',isEnglish(input)?en:'別の文です。'));
   await mount('new-card','別の文です。');expect(btn('Listen').disabled).toBe(true);expect(speech).not.toHaveBeenCalled();
 });
 it('disables playback for stale text, unsupported language and overlong text',async()=>{
   vi.mocked(fetch).mockImplementation(async input=>fresh('ready',isEnglish(input)?en:'old different text',{url}));
   await mount();expect(container.textContent).toContain('This card has changed');expect(btn('Listen').disabled).toBe(true);
   await act(async()=>root.render(<AudioControls cardId="other" text="Frase española" lang="es" esContent="Frase española"/>));
   expect(container.textContent).toContain('Natural pronunciation is not available in this language yet');expect(btn('Listen').disabled).toBe(true);
   await mount('long','日'.repeat(241));expect(container.textContent).toContain('240 characters');expect(btn('Listen').disabled).toBe(true);
   expect(vi.mocked(fetch).mock.calls.filter(([input])=>String(input).endsWith('/ja'))).toHaveLength(1);expect(players).toHaveLength(0);expect(speech).not.toHaveBeenCalled();
 });
 it('reports the generation quota without retrying endlessly or using another voice',async()=>{
   vi.mocked(fetch).mockImplementation(async input=>isEnglish(input)?fresh('ready',en,{url}):fresh('quota'));
   await mount();expect(container.textContent).toContain('New pronunciation limit reached');
   expect(btn('Listen').disabled).toBe(true);expect(container.textContent).toContain('Check pronunciation');
   expect(fetch).toHaveBeenCalledTimes(2);await tick(60_000);expect(fetch).toHaveBeenCalledTimes(2);expect(speech).not.toHaveBeenCalled();
 });
 it('keeps static selected voice immediate even when offline and does not fall back on media failure',async()=>{
   Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
   await mount('known','もったいない');expect(btn('Listen').disabled).toBe(false);expect(fetch).not.toHaveBeenCalled();
   await tap('Listen');expect(players[0].src).toBe('/assets/pronunciation-mottainai-v3.mp3');
   await act(async()=>players[0].onerror?.());expect(container.textContent).toContain('Selected voice could not play. Tap Listen to retry.');
   expect(btn('Try device voice')).toBeNull();expect(speech).not.toHaveBeenCalled();await tap('Listen');expect(players).toHaveLength(2);
 });
});
