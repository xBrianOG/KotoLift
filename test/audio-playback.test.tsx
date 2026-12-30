// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
vi.mock('../src/services/auth',()=>({getStoredUser:()=>({id:'audio-fixture'}),getAuthHeaders:()=>({})}));
vi.mock('../src/services/settings',()=>({getLearningSettings:()=>({preferredTTSLang:'auto'})}));
import {AudioControls} from '../src/components/AudioControls';
class Utterance {
  lang='';voice?:{lang:string;localService:boolean};rate=1;volume=1;
  onstart:(()=>void)|null=null;onend:(()=>void)|null=null;onerror:(()=>void)|null=null;
  constructor(public text:string){}
}
let root:Root,container:HTMLDivElement,spoken:Utterance[],voices:{lang:string;localService:boolean}[],cancel:ReturnType<typeof vi.fn>;
const btn=(label:string)=>container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
const tap=(label:string)=>act(async()=>{expect(btn(label)).toBeTruthy();btn(label).click();});
const fire=(f:()=>void)=>act(async()=>f());
beforeEach(()=>{
  localStorage.clear();vi.useFakeTimers();vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.stubGlobal('fetch',vi.fn());
  spoken=[];voices=[{lang:'ja-JP',localService:true},{lang:'en-US',localService:true}];cancel=vi.fn();
  vi.stubGlobal('SpeechSynthesisUtterance',Utterance);
  vi.stubGlobal('speechSynthesis',{getVoices:()=>voices,speak:(u:Utterance)=>spoken.push(u),cancel,resume:vi.fn()});
  container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);
});
afterEach(()=>{act(()=>root.unmount());container.remove();vi.useRealTimers();vi.unstubAllGlobals();});
describe('audio recovery',()=>{
  it('does not use device or cloud audio when an authored natural-only lesson recording is missing',async()=>{
    await act(async()=>root.render(<AudioControls text="Unknown authored supplemental test phrase" lang="en" publicText={true} naturalOnly={true} allowCloud={false}/>));
    expect(btn('Listen').disabled).toBe(true);expect(container.textContent).toContain('Lesson pronunciation is unavailable');
    await tap('Listen');expect(spoken).toHaveLength(0);expect(btn('Try device voice')).toBeNull();expect(btn('Try browser voice')).toBeNull();expect(fetch).not.toHaveBeenCalled();
  });
  it('keeps strict natural lesson playback retryable after a recorded clip error without alternative voices',async()=>{
    class FailedPlayer {currentTime=0;onended:(()=>void)|null=null;onerror:(()=>void)|null=null;onplaying:(()=>void)|null=null;play=vi.fn().mockRejectedValue(new Error('unavailable'));pause=vi.fn();removeAttribute=vi.fn();constructor(public src:string){}}
    vi.stubGlobal('Audio',FailedPlayer);
    await act(async()=>root.render(<AudioControls text="もったいない" lang="ja" publicText={true} naturalOnly={true} allowCloud={false}/>));
    await tap('Listen');expect(container.textContent).toContain('Selected voice could not play. Tap Listen to retry.');expect(btn('Try device voice')).toBeNull();expect(spoken).toHaveLength(0);expect(btn('Listen').disabled).toBe(false);expect(fetch).not.toHaveBeenCalled();
  });
  it('lets the browser choose the proper language in a public lesson with an empty voice list',async()=>{
    voices=[];const done=vi.fn();await act(async()=>root.render(<AudioControls text="架空テスト用日本語" lang="ja" allowCloud={false} publicText={true} onPlaybackComplete={done}/>));
    await tap('Listen');expect(spoken[0].lang).toBe('ja-JP');expect(spoken[0].voice).toBeUndefined();expect(spoken[0].volume).toBe(1);
    await fire(()=>spoken[0].onend?.());expect(done).toHaveBeenCalledOnce();expect(btn('Listen')).toBeTruthy();expect(fetch).not.toHaveBeenCalled();
  });
  it('prefers a matching offline voice and requires explicit browser fallback for private text',async()=>{
    voices=[{lang:'ja-JP',localService:true},{lang:'en-US',localService:false}];
    await act(async()=>root.render(<AudioControls text="Private card" lang="en"/>));await tap('Listen');
    expect(spoken).toHaveLength(0);expect(btn('Try browser voice')).toBeTruthy();expect(container.textContent).toContain('may process this text online');
    await tap('Try browser voice');expect(spoken[0].voice).toEqual(voices[1]);expect(spoken[0].lang).toBe('en-US');expect(fetch).not.toHaveBeenCalled();
  });
  it('unsticks missing start/end events, ignores stale events, and allows real retry',async()=>{
    const done=vi.fn();await act(async()=>root.render(<AudioControls text="Hello" onPlaybackComplete={done}/>));
    await tap('Listen');const stale=spoken[0].onend;
    await fire(()=>vi.advanceTimersByTime(8000));expect(cancel).toHaveBeenCalledOnce();expect(btn('Listen')).toBeTruthy();expect(done).not.toHaveBeenCalled();
    await tap('Listen');await fire(()=>{stale?.();spoken[1].onstart?.();});
    expect(btn('Stop audio')).toBeTruthy();await fire(()=>vi.advanceTimersByTime(15000));expect(btn('Listen')).toBeTruthy();
    await tap('Listen');await fire(()=>spoken[2].onend?.());expect(done).toHaveBeenCalledOnce();
  });
  it('can stop, replay, and switch phrases without accepting a canceled playback',async()=>{
    const done=vi.fn();await act(async()=>root.render(<AudioControls text="First" onPlaybackComplete={done}/>));await tap('Listen');const old=spoken[0].onend;
    await tap('Stop audio');expect(btn('Listen')).toBeTruthy();await tap('Listen');const old2=spoken[1].onend;
    await act(async()=>root.render(<AudioControls text="Second" onPlaybackComplete={done}/>));await fire(()=>{old?.();old2?.();});expect(done).not.toHaveBeenCalled();
    await tap('Listen');expect(spoken[2].text).toBe('Second');await fire(()=>spoken[2].onend?.());expect(done).toHaveBeenCalledOnce();
  });
  it('never plays two controls simultaneously and an old event cannot stop the new one',async()=>{
    const done=vi.fn(),other=vi.fn();
    await act(async()=>root.render(<><AudioControls text="One" onPlaybackComplete={done}/><AudioControls text="Two" onPlaybackComplete={other}/></>));
    await tap('Listen');const stale=spoken[0].onend;await tap('Listen');expect(cancel).toHaveBeenCalledOnce();
    await fire(()=>stale?.());expect(done).not.toHaveBeenCalled();expect(btn('Stop audio')).toBeTruthy();
    await fire(()=>spoken[1].onend?.());expect(other).toHaveBeenCalledOnce();
  });
  it('tries the platform-default voice after a listed voice fails without calling paid audio',async()=>{
    await act(async()=>root.render(<AudioControls text="Hello" allowCloud={false} publicText={true}/>));await tap('Listen');expect(spoken[0].voice).toEqual(voices[1]);
    await fire(()=>spoken[0].onerror?.());await tap('Try browser voice');
    expect(spoken[1].voice).toBeUndefined();expect(spoken[1].lang).toBe('en-US');expect(fetch).not.toHaveBeenCalled();
  });
  it('does not silently use a browser-network voice for private text even when paid cloud is disabled',async()=>{
    voices=[];await act(async()=>root.render(<AudioControls text="Private card" allowCloud={false}/>));await tap('Listen');
    expect(spoken).toHaveLength(0);expect(btn('Try browser voice')).toBeTruthy();expect(btn('Try cloud audio')).toBeNull();
  });
  it('replays prepared cloud audio on a new tap without a second request if autoplay was blocked',async()=>{
    voices=[];const done=vi.fn(),players:FakePlayer[]=[];
    class FakePlayer {
      currentTime=0;onended:(()=>void)|null=null;onerror:(()=>void)|null=null;onplaying:(()=>void)|null=null;
      play=vi.fn().mockRejectedValueOnce(new Error('NotAllowedError')).mockResolvedValue(undefined);
      pause=vi.fn();constructor(public src:string){players.push(this);}
    }
    const originalCreate=URL.createObjectURL,originalRevoke=URL.revokeObjectURL;
    URL.createObjectURL=vi.fn(()=> 'blob:test-only');URL.revokeObjectURL=vi.fn();
    vi.stubGlobal('Audio',FakePlayer);
    vi.mocked(fetch).mockResolvedValue({ok:true,blob:async()=>new Blob(['audio'],{type:'audio/wav'})} as Response);
    try{
      await act(async()=>root.render(<AudioControls text="Hello" onPlaybackComplete={done}/>));
      await tap('Listen');await tap('Try cloud audio');
      expect(container.textContent).toContain('Tap again to retry');expect(fetch).toHaveBeenCalledOnce();expect(done).not.toHaveBeenCalled();
      await tap('Try cloud audio');await fire(()=>players[0].onplaying?.());await fire(()=>players[0].onended?.());
      expect(fetch).toHaveBeenCalledOnce();expect(players).toHaveLength(1);expect(done).toHaveBeenCalledOnce();
      await act(async()=>root.render(null));
    }finally{URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;}
  });
  it('uses the real recorded MP3 for もったいない rather than the silent browser voice',async()=>{
    const done=vi.fn(),players:FakePlayer[]=[];
    const route={type:'auto'};
    Object.defineProperty(navigator,'audioSession',{configurable:true,value:route});
    class FakePlayer {
      src:string;volume=0;preload='';onended:(()=>void)|null=null;onerror:(()=>void)|null=null;onplaying:(()=>void)|null=null;
      play=vi.fn().mockResolvedValue(undefined);pause=vi.fn();constructor(url:string){this.src=url;players.push(this);}
    }
    vi.stubGlobal('Audio',FakePlayer);
    try{
      await act(async()=>root.render(<AudioControls text="もったいない" lang="ja" onPlaybackComplete={done}/>));
      expect(container.querySelector('a[href="/assets/pronunciation-credits-v3.txt"]')?.textContent).toContain('VOICEVOX Nemo');
      await tap('Listen');expect(players[0].src).toBe('/assets/pronunciation-mottainai-v3.mp3');expect(players[0].play).toHaveBeenCalledOnce();
      expect(route.type).toBe('playback');expect(spoken).toHaveLength(0);expect(fetch).not.toHaveBeenCalled();
      await fire(()=>players[0].onended?.());expect(done).toHaveBeenCalledOnce();expect(route.type).toBe('auto');
    }finally{Reflect.deleteProperty(navigator,'audioSession');}
  });
  it('uses the selected direct recording for a longer Japanese phrase and never silently falls back',async()=>{
    const done=vi.fn(),players:FakePlayer[]=[];
    class FakePlayer {
      src:string;volume=0;preload='';onended:(()=>void)|null=null;onerror:(()=>void)|null=null;onplaying:(()=>void)|null=null;
      play=vi.fn().mockResolvedValue(undefined);pause=vi.fn();constructor(url:string){this.src=url;players.push(this);}
    }
    vi.stubGlobal('Audio',FakePlayer);
    await act(async()=>root.render(<AudioControls text="別の言い方で説明していただけますか？" lang="ja" onPlaybackComplete={done}/>));
    await tap('Listen');expect(players[0].src).toMatch(/^\/assets\/pronunciation-v3\/ja\/[a-f0-9]{20}\.mp3$/);
    expect(spoken).toHaveLength(0);expect(fetch).not.toHaveBeenCalled();
    await fire(()=>players[0].onerror?.());expect(btn('Try device voice')).toBeTruthy();
    await tap('Listen');expect(players).toHaveLength(2);expect(players[1].src).toBe(players[0].src);expect(spoken).toHaveLength(0);
    await fire(()=>players[1].onended?.());expect(done).toHaveBeenCalledOnce();
  });
  it('identifies device audio for an uncatalogued custom phrase',async()=>{
    await act(async()=>root.render(<AudioControls text="架空の個人カードの文章" lang="ja"/>));
    expect(container.textContent).toContain('Device voice (no selected voice recording for this phrase)');
    await tap('Listen');expect(spoken[0].lang).toBe('ja-JP');expect(fetch).not.toHaveBeenCalled();
  });
  it('lets learners slow playback and retains their choice on a later card',async()=>{
    voices=[{lang:'en-US',localService:true}];
    await act(async()=>root.render(<AudioControls text="An unfamiliar local phrase"/>));
    await tap('Slow playback');expect(btn('Slow playback').getAttribute('aria-pressed')).toBe('true');
    await tap('Listen');expect(spoken[0].rate).toBe(0.7);
    await fire(()=>spoken[0].onend?.());
    await act(async()=>root.render(null));
    await act(async()=>root.render(<AudioControls text="Another unfamiliar local phrase"/>));
    expect(btn('Slow playback').getAttribute('aria-pressed')).toBe('true');
    await tap('Slow playback');await tap('Listen');expect(spoken[1].rate).toBe(0.85);
  });

});
