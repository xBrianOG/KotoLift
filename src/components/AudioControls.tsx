import { useInterfaceLanguage } from '../services/interfaceLanguage';
import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Mic, MicOff, Loader2, Square } from 'lucide-react';
import { getAuthHeaders, getStoredUser } from '../services/auth';
import { getLearningSettings } from '../services/settings';
import { speechMatch } from '../services/speechMatch';
import { useCardPronunciation } from '../services/cardPronunciation';
import { pronunciationSource } from '../services/pronunciationBank';

interface AudioControlsProps {
  text:string; lang?:string; onPracticeComplete?:(score:number,transcript:string)=>void; onPlaybackComplete?:()=>void;
  cardId?:string;showPractice?:boolean;allowCloud?:boolean;publicText?:boolean;naturalOnly?:boolean;jaContent?:string;enContent?:string;esContent?:string;
}
const LANG_MAP:Record<string,string>={en:'en-US',ja:'ja-JP',es:'es-ES'};
const LANG_NAMES:Record<string,string>={en:'English',ja:'Japanese',es:'Spanish'};
const speedKey=(ownerId?:string)=>'sumitomo.pronunciation-speed.v1:'+ (ownerId||'guest');
function readSlowPlayback(ownerId?:string){try{return localStorage.getItem(speedKey(ownerId))==='slow';}catch{return false;}}
function configureMediaPace(player:HTMLAudioElement,slow:boolean){
  player.playbackRate=slow?0.8:1;
  player.defaultPlaybackRate=player.playbackRate;
  player.preservesPitch=true;
  const webkit=player as HTMLAudioElement&{webkitPreservesPitch?:boolean};
  if('webkitPreservesPitch' in webkit)webkit.webkitPreservesPitch=true;
}
const hasJapanese=(text:string)=>/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);
type BrowserAudioSession={type:string};
function setTemporaryAudioRoute(type:'playback'|'play-and-record'){
  // Safari may otherwise leave playback routed like a phone call after the mic
  // has been used. Only set the category during an explicit audio action.
  const session=(navigator as Navigator&{audioSession?:BrowserAudioSession}).audioSession;
  if(!session)return ()=>{};
  let previous='auto';
  try{previous=session.type;session.type=type;}catch{return ()=>{};}
  return ()=>{try{if(session.type===type)session.type=previous;}catch{/* Unsupported by browser. */}};
}
const API_BASE=import.meta.env.VITE_API_BASE||'https://kotolift.onrender.com';
type RecognitionResult = ArrayLike<{transcript:string}> & {isFinal?:boolean};
type SpeechRecognitionInstance={
  lang:string;continuous:boolean;interimResults:boolean;maxAlternatives?:number;
  onstart:(()=>void)|null;onend:(()=>void)|null;onerror:((event:{error:string})=>void)|null;
  onresult:((event:{results:ArrayLike<RecognitionResult>})=>void)|null;
  start:()=>void;stop:()=>void;abort:()=>void;
};
type MicPhase='idle'|'starting'|'listening'|'finishing';
const START_TIMEOUT=12000;
const AUDIO_START_TIMEOUT=8000;
const audioEndTimeout=(text:string)=>Math.min(180000,Math.max(15000,text.length*180+8000));
// SpeechSynthesis has one queue per window, not per card.
let cancelActiveAudio:(()=>void)|null=null;
const LISTEN_TIMEOUT=20000;
const FINISH_TIMEOUT=5000;
function recognitionError(error:string):string {
  switch(error){
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow it in your browser to practise speaking.';
    case 'audio-capture': return 'No microphone was found. Check your microphone and try again.';
    case 'network': return 'Speech recognition needs a connection on this device. Check your internet and try again.';
    case 'no-speech': return 'No speech was recognised. Speak clearly and try again.';
    case 'language-not-supported': return 'Speech recognition does not support this language on your device. You can still listen and repeat aloud.';
    default: return 'Speech recognition is unavailable. Try again in a quiet place.';
  }
}
function recognitionConstructor(){
  const w=window as unknown as {SpeechRecognition?:new()=>SpeechRecognitionInstance;webkitSpeechRecognition?:new()=>SpeechRecognitionInstance};
  return w.SpeechRecognition||w.webkitSpeechRecognition;
}
function matchingVoice(lang:string,localOnly:boolean):SpeechSynthesisVoice|undefined {
  const locale=LANG_MAP[lang]||'en-US';
  let voices:SpeechSynthesisVoice[]=[];
  try{voices=window.speechSynthesis?.getVoices()||[];}catch{/* Some mobile browsers cannot enumerate voices. */}
  const matching=voices.filter(v=>v.lang.toLowerCase().split(/[-_]/)[0]===locale.toLowerCase().split('-')[0]&&(!localOnly||v.localService));
  return matching.find(v=>v.lang.toLowerCase()===locale.toLowerCase()&&/enhanced|premium|neural|natural/i.test(v.name||''))||matching.find(v=>v.lang.toLowerCase()===locale.toLowerCase()&&v.default)||matching.find(v=>v.lang.toLowerCase()===locale.toLowerCase())||matching[0];
}

export function AudioControls({text,lang='en',showPractice=true,allowCloud=true,publicText=false,naturalOnly=false,cardId,jaContent,enContent,esContent,onPracticeComplete,onPlaybackComplete}:AudioControlsProps){
  const { t } = useInterfaceLanguage();
  const [speaking,setSpeaking]=useState(false),[loading,setLoading]=useState(false),[micPhase,setMicPhase]=useState<MicPhase>('idle');
  const [match,setMatch]=useState<number|null>(null),[transcript,setTranscript]=useState(''),[message,setMessage]=useState('');
  const [cloudAvailable,setCloudAvailable]=useState(false),[browserAvailable,setBrowserAvailable]=useState(false);
  const [catalogFailure,setCatalogFailure]=useState<string|null>(null);
  const playback=useRef<(()=>void)|null>(null);
  const audioTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const audio=useRef<HTMLAudioElement|null>(null),objectUrl=useRef<string|null>(null),utterance=useRef<SpeechSynthesisUtterance|null>(null),recognition=useRef<SpeechRecognitionInstance|null>(null),controller=useRef<AbortController|null>(null),activeGeneration=useRef(0);
  const micTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const releaseMicRoute=useRef<(()=>void)|null>(null);
  const [unreliableTranscript,setUnreliableTranscript]=useState(false);
  const [selection,setSelection]=useState<{key:string;lang:string}|null>(null);
  const micPhaseRef=useRef<MicPhase>('idle');
  const micBusy=micPhase!=='idle';
  const settings=getLearningSettings();
  const preferred=settings.preferredTTSLang;
  const contents:Record<string,string|undefined>={ja:jaContent,en:enContent,es:esContent};
  if(!contents[lang]&&text.trim())contents[lang]=text;
  const languages=Object.keys(LANG_MAP).filter(key=>contents[key]?.trim());
  const ownerId=getStoredUser()?.id;
  const [pace,setPace]=useState(()=>({owner:ownerId,slow:readSlowPlayback(ownerId)}));
  const slow=pace.owner===ownerId?pace.slow:readSlowPlayback(ownerId);
  useEffect(()=>{
    const sync=()=>setPace({owner:ownerId,slow:readSlowPlayback(ownerId)});
    window.addEventListener('sumitomo-pronunciation-pace',sync);
    return ()=>window.removeEventListener('sumitomo-pronunciation-pace',sync);
  },[ownerId]);
  const togglePace=(e:React.MouseEvent)=>{
    prevent(e);
    if(playback.current||micBusy)return;
    const value=!slow;
    setPace({owner:ownerId,slow:value});
    try{localStorage.setItem(speedKey(ownerId),value?'slow':'normal');window.dispatchEvent(new Event('sumitomo-pronunciation-pace'));}catch{/* Optional device preference. */}
  };
  const cardKey=JSON.stringify([ownerId,cardId,lang,text,jaContent,enContent,esContent]);
  const chosen=selection?.key===cardKey&&languages.includes(selection.lang)?selection.lang:undefined;
  const target=settings.secondaryLang;
  // Flashcard direction may reveal the learner's native translation. Audio
  // defaults to the language they are actually studying when it is on the card.
  const practiceLang=chosen||(target&&languages.includes(target)?target:lang);
  const effectiveLang=chosen||(preferred&&preferred!=='auto'&&languages.includes(preferred)?preferred:practiceLang);
  const effectiveText=contents[effectiveLang]||text;
  const practiceText=contents[practiceLang]||text;
  const clipKey=JSON.stringify([effectiveLang,effectiveText]);
  const catalog=pronunciationSource(effectiveText,effectiveLang);
  const privateCard=!!cardId;
  const strictNatural=privateCard||naturalOnly;
  // Prepare both current language-side playback links as soon as the card is
  // revealed, so switching the selector usually doesn't introduce a network wait.
  const enAudio=useCardPronunciation(cardId,'en',contents.en||'',pronunciationSource(contents.en||'','en')?.url);
  const jaAudio=useCardPronunciation(cardId,'ja',contents.ja||'',pronunciationSource(contents.ja||'','ja')?.url);
  const esAudio=useCardPronunciation(cardId,'es',contents.es||'');
  const {status:personalAudio,reload:reloadPersonalAudio,retry:retryPersonalAudio,retrying}=effectiveLang==='ja'?jaAudio:effectiveLang==='es'?esAudio:enAudio;
  const selectedAudioURL=catalog?.url||(privateCard&&personalAudio.state==='ready'?personalAudio.url:undefined);
  const privatePending=privateCard&&!catalog&&personalAudio.state==='pending';
  // If a wording changes, or a stale card is opened in another account, the
  // selected recording must never be replaced with a browser/device voice.
  const personalMessage=privateCard&&!catalog?({
    pending:'Preparing pronunciation…',queued:'Pronunciation is queued. You can keep studying and check again later.',quota:'New pronunciation limit reached. Saved recordings still work. Check later; limits are daily and rolling 30-day.',error:'Could not prepare pronunciation. Try again.',
    unavailable:'Pronunciation is temporarily unavailable.',unsupported:'Natural pronunciation is not available in this language yet.',
    too_long:'Pronunciation supports up to 240 characters per language.',empty:'No text to pronounce.',
    stale:'This card has changed. Reopen it to refresh pronunciation.',auth:'Sign in again to hear your pronunciation.',offline:'Connect to the internet to prepare or listen to this recording.'
  } as Record<string,string>)[personalAudio.state]:undefined;
  useEffect(()=>{setCatalogFailure(null);},[clipKey]);
  useEffect(()=>{
    setSpeaking(false);setLoading(false);micPhaseRef.current='idle';setMicPhase('idle');setMatch(null);setTranscript('');setUnreliableTranscript(false);setMessage('');setCloudAvailable(false);setBrowserAvailable(false);
    return ()=>{
      activeGeneration.current++;controller.current?.abort();controller.current=null;
      playback.current?.();
      if(utterance.current){utterance.current.onend=null;utterance.current.onerror=null;window.speechSynthesis?.cancel();utterance.current=null;}
      if(audio.current){audio.current.pause();audio.current.onended=null;audio.current.onerror=null;audio.current.src='';audio.current=null;}
      if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;}
      if(micTimer.current!==null){clearTimeout(micTimer.current);micTimer.current=null;}
      const session=recognition.current;recognition.current=null;micPhaseRef.current='idle';
      if(session){session.onstart=null;session.onresult=null;session.onend=null;session.onerror=null;try{session.abort();}catch{/* Already ended. */}}
      releaseMicRoute.current?.();releaseMicRoute.current=null;
    };
  },[cardId,effectiveText,effectiveLang,practiceText,practiceLang,ownerId,showPractice,allowCloud,publicText,naturalOnly]);
  function prevent(e:React.MouseEvent){e.preventDefault();e.stopPropagation();}
  function claimPlayback(cancel:()=>void){
    cancelActiveAudio?.();
    cancelActiveAudio=cancel;playback.current=cancel;
  }
  function releasePlayback(cancel:()=>void){
    if(playback.current!==cancel)return false;
    playback.current=null;
    if(cancelActiveAudio===cancel)cancelActiveAudio=null;
    if(audioTimer.current!==null){clearTimeout(audioTimer.current);audioTimer.current=null;}
    setSpeaking(false);setLoading(false);
    return true;
  }
  function deviceSpeak(browserFallback=false){
    if(strictNatural||playback.current||recognition.current||!effectiveText.trim())return;
    setMessage('');setCloudAvailable(false);setBrowserAvailable(false);
    const synth=window.speechSynthesis;
    const available=!!synth&&typeof SpeechSynthesisUtterance!=='undefined';
    const voice=matchingVoice(effectiveLang,true);
    // Browser-provided voices can be network-backed. For a private flashcard
    // require a separate, explicit tap; public lesson text can use them directly.
    if(!available||(!voice&&!browserFallback&&!publicText)){
      setMessage(allowCloud?'No matching offline device voice is available. Try your browser voice or install an offline voice.':'No matching device voice is available. You can still read and practise aloud.');
      setBrowserAvailable(available);setCloudAvailable(allowCloud);return;
    }
    const generation=activeGeneration.current;
    let next:SpeechSynthesisUtterance;
    try{next=new SpeechSynthesisUtterance(effectiveText);}catch{
      setMessage('Device audio was unavailable. You can still read aloud.');setBrowserAvailable(available);setCloudAvailable(allowCloud);return;
    }
    const chosen=browserFallback?(voice?undefined:matchingVoice(effectiveLang,false)):voice||(publicText?matchingVoice(effectiveLang,false):undefined);
    if(chosen)next.voice=chosen;
    next.lang=chosen?.lang||LANG_MAP[effectiveLang]||'en-US';next.rate=slow?0.7:0.85;next.volume=1;
    let releaseRoute=()=>{};
    const cancel=()=>{
      if(!releasePlayback(cancel))return;
      next.onstart=null;next.onend=null;next.onerror=null;
      utterance.current=null;
      try{synth.cancel();}catch{/* Already ended. */}
      releaseRoute();
    };
    const fail=()=>{
      if(playback.current!==cancel||generation!==activeGeneration.current)return;
      cancel();setMessage('Device audio was unavailable. You can still read aloud.');setBrowserAvailable(!browserFallback&&available);setCloudAvailable(allowCloud);
    };
    claimPlayback(cancel);releaseRoute=setTemporaryAudioRoute('playback');utterance.current=next;setSpeaking(true);
    audioTimer.current=setTimeout(fail,AUDIO_START_TIMEOUT);
    next.onstart=()=>{
      if(playback.current!==cancel)return;
      if(audioTimer.current!==null)clearTimeout(audioTimer.current);
      audioTimer.current=setTimeout(fail,audioEndTimeout(effectiveText));
    };
    next.onend=()=>{
      if(generation!==activeGeneration.current||!releasePlayback(cancel))return;
      utterance.current=null;releaseRoute();
      // A completion event does not guarantee audible output on iOS.
      // Keep another voice available to the learner even after an apparent success.
      setBrowserAvailable(!browserFallback&&available);onPlaybackComplete?.();
    };
    next.onerror=fail;
    // Keep this synchronous within the user's tap (required by iOS).
    try{if(synth.pending||synth.speaking)synth.cancel();if(synth.paused)synth.resume();synth.speak(next);}catch{fail();}
  }
  function playCatalog(url:string,revoke:boolean){
    let player:HTMLAudioElement;
    try{player=new Audio(url);}catch{
      if(revoke)URL.revokeObjectURL(url);
      setCatalogFailure(clipKey);setMessage(strictNatural?'Selected voice could not play. Tap Listen to retry.':'Selected voice could not play. Tap Listen to retry or choose device voice.');if(privateCard&&!catalog)reloadPersonalAudio();return;
    }
    const generation=activeGeneration.current;
    let releaseRoute=()=>{};
    const cleanup=()=>{
      player.onended=null;player.onerror=null;player.onplaying=null;
      player.pause();player.removeAttribute?.('src');
      if(revoke)URL.revokeObjectURL(url);
      releaseRoute();
    };
    const cancel=()=>{
      if(!releasePlayback(cancel))return;
      cleanup();
    };
    const fail=()=>{
      if(playback.current!==cancel||generation!==activeGeneration.current)return;
      cancel();setCatalogFailure(clipKey);
      setMessage(strictNatural?'Selected voice could not play. Tap Listen to retry.':'Selected voice could not play. Tap Listen to retry or choose device voice.');if(privateCard&&!catalog)reloadPersonalAudio();
    };
    claimPlayback(cancel);releaseRoute=setTemporaryAudioRoute('playback');
    setMessage('');setBrowserAvailable(false);setCloudAvailable(false);setSpeaking(true);
    player.preload='auto';player.volume=1;configureMediaPace(player,slow);
    player.onplaying=()=>{
      if(playback.current!==cancel)return;
      if(audioTimer.current!==null)clearTimeout(audioTimer.current);
      audioTimer.current=setTimeout(fail,audioEndTimeout(effectiveText));
    };
    player.onended=()=>{
      if(generation!==activeGeneration.current||!releasePlayback(cancel))return;
      cleanup();onPlaybackComplete?.();
    };
    player.onerror=fail;
    audioTimer.current=setTimeout(fail,AUDIO_START_TIMEOUT);
    // Create and start ordinary HTML media synchronously on the actual tap.
    try{void player.play().catch(fail);}catch{fail();}
  }
  const speak=(e:React.MouseEvent)=>{
    prevent(e);
    if(playback.current){playback.current();return;}
    if(selectedAudioURL){setCatalogFailure(null);playCatalog(selectedAudioURL,false);return;}
    if(strictNatural)return;
    deviceSpeak();
  };
  const cloudSpeak=async(e:React.MouseEvent)=>{
    prevent(e);
    if(strictNatural||playback.current||recognition.current||!effectiveText.trim())return;
    if(!ownerId){setMessage('Sign in before using cloud audio.');return;}
    const generation=activeGeneration.current;
    const request=new AbortController();controller.current=request;
    let releaseRoute=()=>{};
    const cancel=()=>{
      if(!releasePlayback(cancel))return;
      request.abort();controller.current=null;
      if(audio.current){audio.current.onended=null;audio.current.onerror=null;audio.current.onplaying=null;audio.current.pause();}
      releaseRoute();
    };
    const fail=(message:string)=>{
      if(playback.current!==cancel||generation!==activeGeneration.current)return;
      cancel();setMessage(message);
    };
    claimPlayback(cancel);releaseRoute=setTemporaryAudioRoute('playback');setMessage('');
    const play=async(player:HTMLAudioElement)=>{
      player.onended=()=>{
        if(generation!==activeGeneration.current||!releasePlayback(cancel))return;
        controller.current=null;releaseRoute();onPlaybackComplete?.();
      };
      player.onerror=()=>fail('Audio could not play. Tap again to retry.');
      player.onplaying=()=>{
        if(playback.current!==cancel)return;
        if(audioTimer.current!==null)clearTimeout(audioTimer.current);
        audioTimer.current=setTimeout(()=>fail('Audio could not play. Tap again to retry.'),audioEndTimeout(effectiveText));
      };
      if(audioTimer.current!==null)clearTimeout(audioTimer.current);
      audioTimer.current=setTimeout(()=>fail('Audio could not play. Tap again to retry.'),AUDIO_START_TIMEOUT);
      setLoading(false);setSpeaking(true);player.currentTime=0;configureMediaPace(player,slow);
      // If iOS blocks playback after a network request, retain the prepared
      // blob and offer another tap, rather than request or bill for it twice.
      try{await player.play();}catch{fail('Audio could not play. Tap again to retry.');}
    };
    if(objectUrl.current&&audio.current){await play(audio.current);return;}
    setLoading(true);audioTimer.current=setTimeout(()=>fail('Cloud audio is unavailable. Try again when connected.'),25000);
    try{
      const response=await fetch(`${API_BASE}/api/tts`,{method:'POST',headers:{...getAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({text:effectiveText,lang:effectiveLang,rate:0.9}),signal:request.signal});
      if(!response.ok)throw new Error('Audio unavailable');
      const blob=await response.blob();
      if(playback.current!==cancel||generation!==activeGeneration.current||ownerId!==getStoredUser()?.id)return;
      if(!blob.size||!blob.type.startsWith('audio/'))throw new Error('Invalid audio');
      const url=URL.createObjectURL(blob);objectUrl.current=url;const player=new Audio(url);audio.current=player;
      await play(player);
    }catch{fail('Cloud audio is unavailable. Try again when connected.');}
  };
  const setMic=(phase:MicPhase)=>{
    micPhaseRef.current=phase;
    setMicPhase(phase);
  };
  const clearMicTimer=()=>{
    if(micTimer.current!==null){clearTimeout(micTimer.current);micTimer.current=null;}
  };
  const releaseMic=(session:SpeechRecognitionInstance, message?:string, abort=false)=>{
    if(recognition.current!==session)return false;
    recognition.current=null;
    clearMicTimer();
    // Detach before aborting: a browser may dispatch end/error synchronously.
    session.onstart=null;session.onresult=null;session.onend=null;session.onerror=null;
    setMic('idle');
    if(abort){try{session.abort();}catch{/* Already ended. */}}
    releaseMicRoute.current?.();releaseMicRoute.current=null;
    if(message)setMessage(message);
    return true;
  };
  const setMicTimerFor=(session:SpeechRecognitionInstance, timeout:number, message:string)=>{
    clearMicTimer();
    micTimer.current=setTimeout(()=>releaseMic(session,message,true),timeout);
  };
  const finishMic=(session:SpeechRecognitionInstance)=>{
    if(recognition.current!==session)return;
    setMic('finishing');
    setMessage('Checking what you said…');
    setMicTimerFor(session,FINISH_TIMEOUT,'No speech was recognised. Speak clearly and try again.');
    try{session.stop();}catch{releaseMic(session,'Speech recognition could not finish. Try again.',true);}
  };
  const record=(e:React.MouseEvent)=>{
    prevent(e);
    const existing=recognition.current;
    if(existing){
      if(micPhaseRef.current==='listening')finishMic(existing);
      else if(releaseMic(existing,undefined,true))setMessage('');
      return;
    }
    if(playback.current||!practiceText.trim())return;
    cancelActiveAudio?.();
    setMessage('');setMatch(null);setTranscript('');setUnreliableTranscript(false);
    const SR=recognitionConstructor();
    if(!SR){setMessage('Speech recognition is not available on this device. You can still listen and repeat aloud.');return;}
    let session:SpeechRecognitionInstance;
    try{session=new SR();}catch{setMessage('Speech recognition could not start.');return;}
    const generation=activeGeneration.current;
    const active=()=>generation===activeGeneration.current&&recognition.current===session;
    recognition.current=session;
    session.lang=LANG_MAP[practiceLang]||'en-US';session.continuous=false;session.interimResults=false;
    try{session.maxAlternatives=3;}catch{/* Optional on older browsers. */}
    releaseMicRoute.current=setTemporaryAudioRoute('play-and-record');
    setMic('starting');
    setMessage('Waiting for microphone access…');
    setMicTimerFor(session,START_TIMEOUT,'Microphone did not start. Check browser permissions and try again.');
    session.onstart=()=>{
      if(!active()||micPhaseRef.current!=='starting')return;
      setMic('listening');setMessage('Listening… Speak the phrase aloud.');
      // Stop after a bounded interval and let the browser finish the transcript.
      clearMicTimer();
      micTimer.current=setTimeout(()=>finishMic(session),LISTEN_TIMEOUT);
    };
    session.onend=()=>{if(active())releaseMic(session,'No speech was recognised. Speak clearly and try again.');};
    session.onerror=event=>{if(active())releaseMic(session,recognitionError(event.error),true);};
    session.onresult=event=>{
      if(!active())return;
      const results=Array.from(event.results||[]);
      const heard=results.filter(result=>result.isFinal!==false).map(result=>{
        const alternatives=Array.from(result).map(x=>x.transcript||'').filter(Boolean);
        // Prefer the first hypothesis in the requested script, without choosing
        // by similarity to the expected answer (which would inflate the score).
        return practiceLang==='ja'&&hasJapanese(practiceText)?alternatives.find(hasJapanese)||alternatives[0]||'':alternatives[0]||'';
      }).join(' ').trim();
      if(!heard){
        if(results.some(result=>result.isFinal===false))return;
        releaseMic(session,'No speech was recognised. Speak clearly and try again.',true);
        return;
      }
      if(practiceLang==='ja'&&hasJapanese(practiceText)&&!hasJapanese(heard)){
        releaseMic(session,undefined,true);
        setTranscript(heard);setUnreliableTranscript(true);
        setMessage('Japanese speech was not recognised reliably. Try again; this attempt is not scored.');
        return;
      }
      const score=speechMatch(practiceText,heard,practiceLang);
      releaseMic(session,undefined,true);
      setMessage('');setTranscript(heard);setMatch(score);
      if(score>=60)onPracticeComplete?.(score,heard);
    };
    try{session.start();}catch{releaseMic(session,'Speech recognition could not start.',true);}
  };
  const audioLabel=speaking||loading?'Stop audio':'Listen';
  const micLabel=micPhase==='listening'?'Stop speaking practice':micBusy?'Cancel speaking practice':'Practise speaking';
  return <div style={{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'var(--space-xs)',maxWidth:'100%'}}>
    {languages.length>1&&<label className="text-sm text-secondary" style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
      {t('Speaking language')}<select aria-label={t('Speaking language')} value={practiceLang} disabled={speaking||loading||micBusy} onChange={event=>setSelection({key:cardKey,lang:event.target.value})} className="input" style={{width:'auto',minHeight:36,padding:'4px 8px'}}>{languages.map(code=><option key={code} value={code}>{t(LANG_NAMES[code])}</option>)}</select>
      {effectiveLang!==practiceLang&&<span>{t('Listen: {language}',{language:t(LANG_NAMES[effectiveLang])})}</span>}
    </label>}
    <div style={{display:'flex',gap:'var(--space-xs)',alignItems:'center',flexWrap:'wrap'}}>
      <button type="button" title={t(audioLabel)} aria-label={t(audioLabel)} onClick={speak} disabled={micBusy||(!speaking&&strictNatural&&!selectedAudioURL)} className="btn btn-subtle" style={{padding:8,minWidth:44,minHeight:44,borderRadius:'50%'}}>{loading||privatePending?<Loader2 size={16} className="animate-spin"/>:speaking?<Square size={16}/>:<Volume2 size={16}/>}</button>
      <button type="button" className={`btn ${slow?'btn-accent':'btn-subtle'}`} aria-label={t('Slow playback')} aria-pressed={slow} onClick={togglePace} disabled={speaking||loading||micBusy} style={{padding:'8px 10px',minHeight:44,fontSize:'var(--text-sm, 0.875rem)'}}>{t('Slow')} {slow?'0.8×':''}</button>
      {showPractice&&<button type="button" title={t(micLabel)} aria-label={t(micLabel)} aria-pressed={micBusy} onClick={record} disabled={speaking||loading||!practiceText.trim()} className={`btn ${micBusy?'btn-danger':'btn-secondary'}`} style={{padding:8,minWidth:44,minHeight:44,borderRadius:'50%'}}>{micPhase==='starting'||micPhase==='finishing'?<Loader2 size={16} className="animate-spin"/>:micBusy?<MicOff size={16}/>:<Mic size={16}/>}</button>}
      {!strictNatural&&catalog&&catalogFailure===clipKey&&<button type="button" className="btn btn-subtle" aria-label={t('Try device voice')} onClick={e=>{prevent(e);deviceSpeak();}} disabled={speaking||loading||micBusy}>{t('Try device voice')}</button>}
      {!strictNatural&&browserAvailable&&<button type="button" className="btn btn-subtle" onClick={e=>{prevent(e);deviceSpeak(true);}} disabled={speaking||loading||micBusy} aria-label={t('Try browser voice')}>{t('Try browser voice')}</button>}
      {!strictNatural&&cloudAvailable&&<button type="button" className="btn btn-subtle" onClick={cloudSpeak} disabled={speaking||loading||micBusy} aria-label={t('Try cloud audio')}>{t(loading?'Loading…':'Cloud audio')}</button>}
      {selectedAudioURL&&catalogFailure!==clipKey&&<a href={selectedAudioURL?.includes('/course-pronunciation-v3-extra/')?'/assets/course-pronunciation-v3-extra-credits.txt':'/assets/pronunciation-credits-v3.txt'} target="_blank" rel="noopener noreferrer" className="text-secondary text-xs">{effectiveLang==='ja'?'VOICEVOX Nemo · ':effectiveLang==='en'?'Bella · ':''}{t('Audio credits')}</a>}
    </div>
    {!strictNatural&&!speaking&&!loading&&browserAvailable&&<p className="text-secondary text-xs">{t('Your browser may process this text online; no Sumitomo AI audio request is made.')}</p>}
    {privateCard&&personalMessage&&<p role="status" className="text-secondary text-xs">{t(personalMessage)}</p>}
    {privateCard&&!catalog&&['error','unavailable','offline','queued','quota'].includes(personalAudio.state)&&<button type="button" className="btn btn-subtle" onClick={e=>{prevent(e);void retryPersonalAudio();}} disabled={retrying||speaking||micBusy}>{t(retrying?'Preparing pronunciation…':['queued','quota'].includes(personalAudio.state)?'Check pronunciation':'Retry pronunciation')}</button>}
    {!strictNatural&&!catalog&&<p className="text-secondary text-xs">{t('Device voice (no selected voice recording for this phrase)')}</p>}
    {naturalOnly&&!privateCard&&!catalog&&<p role="status" className="text-secondary text-xs">{t('Lesson pronunciation is unavailable. Try refreshing.')}</p>}
    {unreliableTranscript&&<p className="text-secondary text-sm" role="status">{t('Heard: {transcript}.',{transcript})}</p>}
    {micBusy&&<p className="text-sm" style={{textAlign:'left',overflowWrap:'anywhere'}}>{t('Speak in {language}',{language:t(LANG_NAMES[practiceLang]||'English')})}<br/>{t('Say: {text}',{text:practiceText})}</p>}
    {message&&<p role="status" className="text-secondary text-sm" style={{textAlign:'left'}}>{t(message)}</p>}
    {match!==null&&<div role="status" className="text-sm" style={{textAlign:'left',overflowWrap:'anywhere'}}><strong>{t('{score}% text match',{score:match})}</strong><p className="text-secondary">{t('Expected: {text}',{text:practiceText})}</p><p className="text-secondary">{t('Heard: {transcript}.',{transcript:transcript||t('(nothing)')})}</p><p className="text-secondary">{t('This is speech recognition, not an accent grade.')}</p></div>}
  </div>;
}
