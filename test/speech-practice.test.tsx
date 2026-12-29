// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks=vi.hoisted(()=>({getStoredUser:vi.fn(()=>({id:'fixture'})),getLearningSettings:vi.fn<[],{preferredTTSLang:string;secondaryLang?:string}>(()=>({preferredTTSLang:'auto'}))}));
vi.mock('../src/services/settings',()=>({getLearningSettings:mocks.getLearningSettings}));
vi.mock('../src/services/auth',()=>({getStoredUser:mocks.getStoredUser,getAuthHeaders:()=>({})}));
import { AudioControls } from '../src/components/AudioControls';

class FakeRecognition {
  static sessions:FakeRecognition[]=[];
  lang='';
  continuous=true;
  interimResults=true;
  onstart:(()=>void)|null=null;
  onend:(()=>void)|null=null;
  onerror:((event:{error:string})=>void)|null=null;
  onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null=null;
  start=vi.fn();
  stop=vi.fn();
  abort=vi.fn();
  constructor(){FakeRecognition.sessions.push(this);}
}
let root:Root;let container:HTMLDivElement;
const button=(label:string)=>container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
const tap=(label:string)=>act(async()=>{expect(button(label)).toBeTruthy();button(label)!.click();});
const session=()=>FakeRecognition.sessions.at(-1)!;
const fire=(fn:()=>void)=>act(async()=>fn());
beforeEach(()=>{
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('SpeechRecognition',FakeRecognition);
  vi.stubGlobal('webkitSpeechRecognition',undefined);
  vi.stubGlobal('fetch',vi.fn());
  FakeRecognition.sessions=[];
  mocks.getLearningSettings.mockReturnValue({preferredTTSLang:'auto'});
  container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
});
afterEach(()=>{
  act(()=>root.unmount());container.remove();vi.useRealTimers();vi.unstubAllGlobals();
});
describe('speech practice lifecycle',()=>{
  it('handles unsupported browsers without starting a microphone or calling an API',async()=>{
    vi.stubGlobal('SpeechRecognition',undefined);
    await act(async()=>root.render(<AudioControls text="Hello"/>));
    await tap('Practise speaking');
    expect(container.textContent).toContain('not available on this device');
    expect(button('Listen')?.disabled).toBe(false);
    expect(FakeRecognition.sessions).toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('handles permission denial, retries, and ignores stale result and error events from the first session',async()=>{
    const done=vi.fn();
    await act(async()=>root.render(<AudioControls text="Hello" onPracticeComplete={done}/>));
    await tap('Practise speaking');
    expect(container.textContent).toContain('Waiting for microphone access');
    const first=session(),stale=first.onresult,oldError=first.onerror;
    expect(button('Listen')?.disabled).toBe(true);
    await fire(()=>first.onerror?.({error:'not-allowed'}));
    expect(container.textContent).toContain('permission was denied');
    expect(first.abort).toHaveBeenCalledOnce();
    expect(button('Practise speaking')?.disabled).toBe(false);
    await tap('Practise speaking');
    const second=session();
    await fire(()=>{stale?.({results:[[{transcript:'Hello'}]]});oldError?.({error:'network'});second.onstart?.();});
    expect(container.textContent).toContain('Listening');
    expect(container.textContent).not.toContain('needs a connection');
    expect(done).not.toHaveBeenCalled();
    await fire(()=>second.onresult?.({results:[[{transcript:'Hello'}]]}));
    expect(container.textContent).toContain('100% text match');
    expect(container.textContent).toContain('not an accent grade');
    expect(done).toHaveBeenCalledOnce();
    expect(button('Listen')?.disabled).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('uses the Safari-compatible constructor and grades the revealed language rather than the playback preference',async()=>{
    vi.stubGlobal('SpeechRecognition',undefined);
    vi.stubGlobal('webkitSpeechRecognition',FakeRecognition);
    mocks.getLearningSettings.mockReturnValue({preferredTTSLang:'en'});
    await act(async()=>root.render(<AudioControls text="がっこう" lang="ja" jaContent="がっこう" enContent="School"/>));
    await tap('Practise speaking');
    expect(session().lang).toBe('ja-JP');
    expect(container.textContent).toContain('Say: がっこう');
    await fire(()=>session().onstart?.());
    await tap('Stop speaking practice');
    expect(session().stop).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('Checking what you said');
    await fire(()=>session().onresult?.({results:[[{transcript:'ガッコウ'}]]}));
    expect(container.textContent).toContain('100% text match');
    expect(container.textContent).toContain('Expected: がっこう');
    expect(container.textContent).toContain('Heard: ガッコウ');
  });
  it('times out a hung permission request and a hung stop without leaving the microphone active',async()=>{
    await act(async()=>root.render(<AudioControls text="Hello"/>));
    await tap('Practise speaking');
    const first=session();
    await fire(()=>vi.advanceTimersByTime(12000));
    expect(first.abort).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('Microphone did not start');
    await tap('Practise speaking');
    const second=session();
    await fire(()=>second.onstart?.());
    await fire(()=>vi.advanceTimersByTime(20000));
    expect(second.stop).toHaveBeenCalledOnce();
    await fire(()=>vi.advanceTimersByTime(5000));
    expect(second.abort).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('No speech was recognised');
    expect(button('Practise speaking')).toBeTruthy();
  });
  it('cancels while requesting access and stops on card change, discarding late events',async()=>{
    const done=vi.fn();
    await act(async()=>root.render(<AudioControls text="Hello" onPracticeComplete={done}/>));
    await tap('Practise speaking');
    const first=session();
    await tap('Cancel speaking practice');
    expect(first.abort).toHaveBeenCalledOnce();
    await tap('Practise speaking');
    const second=session(), stale=second.onresult;
    await fire(()=>second.onstart?.());
    await act(async()=>root.render(<AudioControls text="Goodbye" onPracticeComplete={done}/>));
    expect(second.abort).toHaveBeenCalledOnce();
    await fire(()=>stale?.({results:[[{transcript:'Hello'}]]}));
    expect(container.textContent).not.toContain('text match');
    expect(done).not.toHaveBeenCalled();
    expect(button('Practise speaking')).toBeTruthy();
  });
  it('reports a silent browser end and allows a new attempt',async()=>{
    await act(async()=>root.render(<AudioControls text="Hello"/>));
    await tap('Practise speaking');
    await fire(()=>session().onend?.());
    expect(container.textContent).toContain('No speech was recognised');
    await tap('Practise speaking');
    expect(FakeRecognition.sessions).toHaveLength(2);
  });
  it('does not score empty recognition output as a pronunciation failure',async()=>{
    const done=vi.fn();
    await act(async()=>root.render(<AudioControls text="Hello" onPracticeComplete={done}/>));
    await tap('Practise speaking');
    await fire(()=>session().onresult?.({results:[[{transcript:'  '}]]}));
    expect(container.textContent).toContain('No speech was recognised');
    expect(container.textContent).not.toContain('0% text match');
    expect(done).not.toHaveBeenCalled();
  });
  it('recovers from a constructor/start error without an unhandled exception',async()=>{
    vi.stubGlobal('SpeechRecognition',class {constructor(){throw new Error('InvalidStateError');}});
    await act(async()=>root.render(<AudioControls text="Hello"/>));
    await tap('Practise speaking');
    expect(container.textContent).toContain('could not start');
    vi.stubGlobal('SpeechRecognition',class extends FakeRecognition {start=vi.fn(()=>{throw new Error('InvalidStateError');});});
    await tap('Practise speaking');
    expect(container.textContent).toContain('could not start');
    expect(session().abort).toHaveBeenCalledOnce();
    expect(button('Practise speaking')).toBeTruthy();
  });
  it('defaults to the learning target, not the revealed English translation, and never grades Athena as Japanese',async()=>{
    mocks.getLearningSettings.mockReturnValue({preferredTTSLang:'auto',secondaryLang:'ja'});
    const done=vi.fn();const route={type:'auto'};
    Object.defineProperty(navigator,'audioSession',{configurable:true,value:route});
    try{
      await act(async()=>root.render(<AudioControls text="What a waste" lang="en" jaContent="もったいない" enContent="What a waste" onPracticeComplete={done}/>));
      expect((container.querySelector('[aria-label="Speaking language"]') as HTMLSelectElement).value).toBe('ja');
      await tap('Practise speaking');
      expect(session().lang).toBe('ja-JP');expect(route.type).toBe('play-and-record');expect(container.textContent).toContain('Say: もったいない');
      await fire(()=>session().onresult?.({results:[[{transcript:'Athena'}]]}));
      expect(container.textContent).toContain('not recognised reliably');expect(container.textContent).toContain('Athena');
      expect(container.textContent).not.toContain('0% text match');expect(done).not.toHaveBeenCalled();expect(route.type).toBe('auto');
      await tap('Practise speaking');
      await fire(()=>session().onresult?.({results:[[{transcript:'Athena'},{transcript:'勿体ない'}]]}));
      expect(container.textContent).toContain('100% text match');expect(done).toHaveBeenCalledWith(100,'勿体ない');
    }finally{Reflect.deleteProperty(navigator,'audioSession');}
  });
  it('lets a learner select the actual language before speaking',async()=>{
    mocks.getLearningSettings.mockReturnValue({preferredTTSLang:'auto',secondaryLang:'ja'});
    await act(async()=>root.render(<AudioControls text="Hello" lang="en" jaContent="こんにちは" enContent="Hello"/>));
    const select=container.querySelector<HTMLSelectElement>('[aria-label="Speaking language"]')!;
    await act(async()=>{select.value='en';select.dispatchEvent(new Event('change',{bubbles:true}));});
    await tap('Practise speaking');expect(session().lang).toBe('en-US');expect(container.textContent).toContain('Say: Hello');
  });

});
