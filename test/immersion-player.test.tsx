// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {ImmersionPlayer,type PlayerControl} from '../src/components/ImmersionPlayer';
import type {YTPlayer} from '../src/services/youtubePlayer';
let root:Root,container:HTMLDivElement;
beforeEach(()=>{(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);});
afterEach(()=>{act(()=>root.unmount());container.remove();delete window.YT;});
describe('official iframe playback lifecycle',()=>{
 it('waits for explicit load, honors the clip range, starts polling after ready and destroys on unmount',async()=>{
  const player={playVideo:vi.fn(),pauseVideo:vi.fn(),seekTo:vi.fn(),getCurrentTime:vi.fn(()=>5),getDuration:vi.fn(()=>40),getPlayerState:vi.fn(()=>1),destroy:vi.fn(),loadVideoById:vi.fn(),setPlaybackRate:vi.fn()};
  let options:any;const Player=vi.fn(function(_el:HTMLElement,opts:any){options=opts;setTimeout(()=>opts.events.onReady({target:player}),0);return player;});
  window.YT={Player:Player as unknown as new (...args:any[])=>YTPlayer,PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5}};
  const time=vi.fn(),error=vi.fn(),controls=vi.fn();
  await act(async()=>root.render(<ImmersionPlayer source={{kind:'youtube',id:'192WARvBmLg'}} startMs={3000} endMs={9000} onTime={time} onError={error} onControl={controls} label="clip"/>));
  expect(Player).not.toHaveBeenCalled();expect(container.textContent).toContain('Load video');
  await act(async()=>container.querySelector('button')!.click());await act(async()=>{await new Promise(r=>setTimeout(r,20));});
  expect(Player).toHaveBeenCalledOnce();expect(options.playerVars.start).toBe(3);expect(options.playerVars.end).toBe(9);expect(options.playerVars.playsinline).toBe(1);expect(options.playerVars.autoplay).toBeUndefined();expect(player.playVideo).not.toHaveBeenCalled();
  const control=controls.mock.calls.find(row=>row[0])![0] as PlayerControl;control.seek(4000,true);expect(player.seekTo).toHaveBeenCalledWith(4,true);expect(player.playVideo).toHaveBeenCalledOnce();control.pause();expect(player.pauseVideo).toHaveBeenCalledOnce();control.rate(.75);expect(player.setPlaybackRate).toHaveBeenCalledWith(.75);
  await act(async()=>{await new Promise(r=>setTimeout(r,220));});expect(time).toHaveBeenCalledWith(5000);expect(error).not.toHaveBeenCalled();
  await act(async()=>root.render(null));expect(player.destroy).toHaveBeenCalledOnce();expect(controls.mock.calls.at(-1)?.[0]).toBeNull();
 });
 it('autoplays after session consent, retries muted once and exposes a sound control only on browser block',async()=>{
  let muted=false;let options:any;const player={playVideo:vi.fn(),pauseVideo:vi.fn(),seekTo:vi.fn(),getCurrentTime:vi.fn(()=>5),getDuration:vi.fn(()=>40),getPlayerState:vi.fn(()=>1),destroy:vi.fn(),loadVideoById:vi.fn(),mute:vi.fn(()=>{muted=true;}),unMute:vi.fn(()=>{muted=false;}),isMuted:()=>muted};
  const Player=vi.fn(function(_el:HTMLElement,opts:any){options=opts;setTimeout(()=>opts.events.onReady({target:player}),0);return player;});
  window.YT={Player:Player as unknown as new (...args:any[])=>YTPlayer,PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5}};
  await act(async()=>root.render(<ImmersionPlayer source={{kind:'youtube',id:'192WARvBmLg'}} startMs={3000} endMs={9000} onTime={vi.fn()} onError={vi.fn()} onControl={vi.fn()} label="clip" externalAllowed autoPlay nativeCaptionLanguage="ja"/>));
  await act(async()=>{await new Promise(r=>setTimeout(r,20));});
  expect(Player).toHaveBeenCalledOnce();expect(options.playerVars.autoplay).toBe(1);expect(options.playerVars.cc_load_policy).toBe(1);expect(options.playerVars.cc_lang_pref).toBe("ja");expect(player.playVideo).toHaveBeenCalledOnce();expect(container.textContent).not.toContain('Load video');
  await act(async()=>options.events.onAutoplayBlocked({target:player}));expect(player.mute).toHaveBeenCalledOnce();expect(player.playVideo).toHaveBeenCalledTimes(2);expect(container.textContent).toContain('Enable sound');
  await act(async()=>container.querySelector('button')!.click());expect(player.unMute).toHaveBeenCalledOnce();expect(player.playVideo).toHaveBeenCalledTimes(3);
  await act(async()=>options.events.onStateChange({target:player,data:1}));expect(container.querySelector('.immersion-autoplay-fallback')).toBeNull();
  await act(async()=>root.render(null));expect(player.destroy).toHaveBeenCalledOnce();
 });

});
