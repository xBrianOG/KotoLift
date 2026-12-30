import {useEffect,useRef,useState} from 'react';
import type {YTPlayer} from '../services/youtubePlayer';
import {useInterfaceLanguage} from '../services/interfaceLanguage';
export type MediaSource={kind:'youtube';id:string}|{kind:'video';url:string;external?:boolean;sourceOffsetMs?:number};
export type PlayerControl={pause():void;seek(ms:number,play?:boolean):void;rate(speed:number):void;mute?(muted:boolean):void};
type Props={source:MediaSource;startMs:number;initialMs?:number;endMs?:number;poster?:string;onTime:(ms:number)=>void;onControl:(control:PlayerControl|null)=>void;onError:(error:string)=>void;label:string;externalAllowed?:boolean;onAllowExternal?:()=>void;autoPlay?:boolean;nativeCaptionLanguage?:'en'|'ja'|'es';onPlaying?:()=>void;onPlaybackState?:(playing:boolean)=>void;onMutedState?:(muted:boolean)=>void};
let loadingApi:Promise<void>|undefined;
function loadYouTubeApi():Promise<void>{
 if(window.YT?.Player)return Promise.resolve();
 if(loadingApi)return loadingApi;
 loadingApi=new Promise<void>((resolve,reject)=>{
  const previous=window.onYouTubeIframeAPIReady;let finished=false;
  const timer=window.setTimeout(()=>finish(false),12000);
  const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;
  function finish(ok:boolean){if(finished)return;finished=true;clearTimeout(timer);if(window.onYouTubeIframeAPIReady===ready)window.onYouTubeIframeAPIReady=previous;if(!ok){script.remove();reject(Error('YouTube player could not load.'));}else resolve();}
  function ready(){try{previous?.();}finally{finish(!!window.YT?.Player);}}
  window.onYouTubeIframeAPIReady=ready;script.onerror=()=>finish(false);document.head.appendChild(script);
 });loadingApi.catch(()=>{loadingApi=undefined;});return loadingApi;
}
export function ImmersionPlayer(props:Props){
 // The parent keys this component by clip to prevent one video's state from leaking into another.
 const {source,startMs,initialMs,endMs,label,poster}=props;const sourceOffset=source.kind==='video'?(source.sourceOffsetMs??0):0;
 const {t}=useInterfaceLanguage();const [allowed,setAllowed]=useState((source.kind==='video'&&!source.external)||!!props.externalAllowed);
 const videoRef=useRef<HTMLVideoElement>(null),mountRef=useRef<HTMLDivElement>(null);
 const [fallback,setFallback]=useState<'sound'|'play'|null>(null);const resume=useRef<(()=>void)|null>(null);
 const latest=useRef(props);latest.current=props;
 const time=useRef(initialMs??startMs);const stopped=useRef(false);
 useEffect(()=>{
  if(!allowed)return;
  const container=mountRef.current;let disposed=false;let polling:number|undefined;let timeout:number|undefined;let player:YTPlayer|null=null;let mutedAttempt=false;
  const update=(ms:number,pause:()=>void)=>{if(!Number.isFinite(ms))return;time.current=Math.max(startMs,Math.min(ms,endMs??Infinity));latest.current.onTime(time.current);if(endMs!==undefined&&ms>=endMs&&!stopped.current){stopped.current=true;pause();}};
  if(source.kind==='video'){
   const v=videoRef.current;if(!v)return;
   const read=()=>update(v.currentTime*1000+sourceOffset,()=>v.pause());
   const start=async (allowMuted:boolean)=>{
    try{await v.play();if(!disposed)setFallback(v.muted?'sound':null);}
    catch{if(disposed)return;if(allowMuted&&!v.muted){v.muted=true;try{await v.play();if(!disposed)setFallback('sound');}catch{if(!disposed)setFallback('play');}}else setFallback('play');}
   };
   resume.current=()=>{v.muted=false;void start(false);};
   const volume=()=>{if(!disposed){latest.current.onMutedState?.(v.muted);if(!v.muted&&!v.paused)setFallback(null);}};
   const paused=()=>{if(!disposed)latest.current.onPlaybackState?.(false);};
   const ready=()=>{v.currentTime=Math.max(0,(initialMs??startMs)-sourceOffset)/1000;latest.current.onControl({pause:()=>v.pause(),seek:(ms,play)=>{stopped.current=false;v.currentTime=Math.max(0,Math.max(startMs,Math.min(ms,(endMs??Infinity)-1))-sourceOffset)/1000;if(play)void v.play().catch(()=>latest.current.onError('Tap play on the video to start playback.'));},rate:speed=>{v.playbackRate=speed;},mute:muted=>{v.muted=muted;}});if(latest.current.autoPlay)void start(true);};
   const playing=()=>{if(!disposed){setFallback(v.muted?'sound':null);latest.current.onPlaybackState?.(true);latest.current.onMutedState?.(v.muted);}latest.current.onPlaying?.();if(endMs!==undefined&&v.currentTime*1000+sourceOffset>=endMs-100){v.currentTime=(startMs-sourceOffset)/1000;stopped.current=false;}};
   const fail=()=>latest.current.onError('This video could not play on your device. Try another clip.');
   v.addEventListener('loadedmetadata',ready);v.addEventListener('timeupdate',read);v.addEventListener('seeked',read);v.addEventListener('play',playing);v.addEventListener('pause',paused);v.addEventListener('ended',paused);v.addEventListener('error',fail);v.addEventListener('volumechange',volume);
   if(v.readyState>=1)ready();polling=window.setInterval(read,90);
   return()=>{disposed=true;resume.current=null;clearInterval(polling);v.pause();v.removeEventListener('loadedmetadata',ready);v.removeEventListener('timeupdate',read);v.removeEventListener('seeked',read);v.removeEventListener('play',playing);v.removeEventListener('pause',paused);v.removeEventListener('ended',paused);v.removeEventListener('error',fail);v.removeEventListener('volumechange',volume);latest.current.onControl(null);};
  }
  void loadYouTubeApi().then(()=>{
   if(disposed||!container||!window.YT)return;
   const mount=document.createElement('div');container.replaceChildren(mount);
   timeout=window.setTimeout(()=>{if(!disposed)latest.current.onError('YouTube player could not load.');},15000);
   player=new window.YT.Player(mount,{videoId:source.id,width:'100%',height:'100%',playerVars:{playsinline:1,enablejsapi:1,...(latest.current.autoPlay?{autoplay:1}:{}),origin:window.location.origin,rel:0,...(latest.current.nativeCaptionLanguage?{cc_load_policy:1,cc_lang_pref:latest.current.nativeCaptionLanguage,controls:1}:{}),start:endMs?Math.ceil((initialMs??startMs)/1000):Math.floor((initialMs??startMs)/1000),...(endMs?{end:Math.ceil(endMs/1000),controls:0}:{})},events:{
    onReady:(e)=>{if(disposed)return;clearTimeout(timeout);player=e.target;resume.current=()=>{mutedAttempt=true;player?.unMute?.();player?.playVideo();};latest.current.onControl({pause:()=>player?.pauseVideo(),seek:(ms,play)=>{stopped.current=false;player?.seekTo(Math.max(startMs,Math.min(ms,(endMs??Infinity)-1))/1000,true);if(play)player?.playVideo();},rate:speed=>{const p=player as (YTPlayer & {setPlaybackRate?:(value:number)=>void})|null;p?.setPlaybackRate?.(speed);},mute:muted=>{if(muted)player?.mute?.();else player?.unMute?.();latest.current.onMutedState?.(muted);}});if(endMs!==undefined)player.seekTo((initialMs??startMs)/1000,true);if(latest.current.autoPlay)player.playVideo();polling=window.setInterval(()=>{try{if(player)update(player.getCurrentTime()*1000,()=>player?.pauseVideo());}catch{/* still initializing */}},100);},
    onAutoplayBlocked:e=>{if(disposed||!latest.current.autoPlay)return;if(!mutedAttempt&&e.target.mute){mutedAttempt=true;e.target.mute();setFallback('sound');e.target.playVideo();}else setFallback('play');},
    onError:()=>{if(!disposed){clearTimeout(timeout);latest.current.onControl(null);latest.current.onError('YouTube cannot embed this video. Open it on YouTube or try a different clip.');}},
    onStateChange:e=>{if(disposed)return;latest.current.onPlaybackState?.(e.data===1);latest.current.onMutedState?.(!!e.target.isMuted?.());if(e.data===1){latest.current.onPlaying?.();setFallback(e.target.isMuted?.()?'sound':null);}if(e.data===1&&endMs!==undefined&&time.current>=endMs){stopped.current=false;e.target.seekTo(startMs/1000,true);}}
   }});
  }).catch(()=>{if(!disposed)latest.current.onError('YouTube player could not load.');});
  return()=>{disposed=true;resume.current=null;clearInterval(polling);clearTimeout(timeout);latest.current.onControl(null);try{player?.destroy();}catch{/* old iframe detached */}container?.replaceChildren();};
 },[allowed,source,startMs,initialMs,endMs,sourceOffset]);
 if(!allowed)return <div className="immersion-media-gate" style={poster?{backgroundImage:`linear-gradient(#15282286,#152822d9),url(${poster})`,backgroundSize:'cover',backgroundPosition:'center'}:undefined}><strong>{t(source.kind==='youtube'?'YouTube video':'External video')}</strong><p>{t('Playing videos connects to the original provider for this session.')}</p><button className="btn btn-primary" type="button" onClick={()=>{setAllowed(true);latest.current.onAllowExternal?.();}}>{t('Load video')}</button></div>;
 return <div className="immersion-player-stack">{source.kind==='youtube'?<div className="immersion-youtube" ref={mountRef} aria-label={label}/>:<video ref={videoRef} className="immersion-video" poster={poster} src={source.external&&endMs?`${source.url}#t=${startMs/1000},${endMs/1000}`:source.url} controls={endMs===undefined} playsInline preload="auto" aria-label={label}/>} {fallback&&<button type="button" className="immersion-autoplay-fallback" onClick={()=>resume.current?.()}>{t(fallback==='sound'?'Enable sound':'Tap to play')}</button>}</div>;
}
