import { useInterfaceLanguage } from '../services/interfaceLanguage';
import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Mic, MicOff, Loader2 } from 'lucide-react';
import { getAuthHeaders, getStoredUser } from '../services/auth';
import { getLearningSettings } from '../services/settings';
import { speechMatch } from '../services/speechMatch';

interface AudioControlsProps {
  text:string; lang?:string; onPracticeComplete?:(score:number,transcript:string)=>void; onPlaybackComplete?:()=>void;
  showPractice?:boolean;allowCloud?:boolean;jaContent?:string;enContent?:string;esContent?:string;
}
const LANG_MAP:Record<string,string>={en:'en-US',ja:'ja-JP',es:'es-ES'};
const API_BASE=import.meta.env.VITE_API_BASE||'https://kotolift.onrender.com';
type RecognitionResult = ArrayLike<{transcript:string}> & {isFinal?:boolean};
type SpeechRecognitionInstance={
  lang:string;continuous:boolean;interimResults:boolean;
  onstart:(()=>void)|null;onend:(()=>void)|null;onerror:((event:{error:string})=>void)|null;
  onresult:((event:{results:ArrayLike<RecognitionResult>})=>void)|null;
  start:()=>void;stop:()=>void;abort:()=>void;
};
type MicPhase='idle'|'starting'|'listening'|'finishing';
const START_TIMEOUT=12000;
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
function localVoice(lang:string):SpeechSynthesisVoice|undefined {
  const voices=window.speechSynthesis?.getVoices()||[];
  const locale=LANG_MAP[lang]||'en-US';
  const matching=voices.filter(v=>v.lang.toLowerCase().split('-')[0]===locale.toLowerCase().split('-')[0]&&v.localService);
  return matching.find(v=>v.lang===locale&&v.default)||matching.find(v=>v.lang===locale)||matching[0];
}

export function AudioControls({text,lang='en',showPractice=true,allowCloud=true,jaContent,enContent,esContent,onPracticeComplete,onPlaybackComplete}:AudioControlsProps){
  const { t } = useInterfaceLanguage();
  const [speaking,setSpeaking]=useState(false),[loading,setLoading]=useState(false),[micPhase,setMicPhase]=useState<MicPhase>('idle');
  const [match,setMatch]=useState<number|null>(null),[transcript,setTranscript]=useState(''),[message,setMessage]=useState('');
  const [cloudAvailable,setCloudAvailable]=useState(false);
  const audio=useRef<HTMLAudioElement|null>(null),objectUrl=useRef<string|null>(null),utterance=useRef<SpeechSynthesisUtterance|null>(null),recognition=useRef<SpeechRecognitionInstance|null>(null),controller=useRef<AbortController|null>(null),activeGeneration=useRef(0);
  const micTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const micPhaseRef=useRef<MicPhase>('idle');
  const micBusy=micPhase!=='idle';
  const preferred=getLearningSettings().preferredTTSLang;
  const contents:Record<string,string|undefined>={ja:jaContent,en:enContent,es:esContent};
  const effectiveLang=preferred&&preferred!=='auto'&&contents[preferred]?preferred:lang;
  const effectiveText=contents[effectiveLang]||text;
  // Voice preferences are for playback, not for grading a different language from the answer.
  const practiceLang=lang;
  const practiceText=contents[practiceLang]||text;
  const ownerId=getStoredUser()?.id;
  useEffect(()=>{
    setSpeaking(false);setLoading(false);micPhaseRef.current='idle';setMicPhase('idle');setMatch(null);setTranscript('');setMessage('');setCloudAvailable(false);
    return ()=>{
      activeGeneration.current++;controller.current?.abort();controller.current=null;
      if(utterance.current){utterance.current.onend=null;utterance.current.onerror=null;window.speechSynthesis?.cancel();utterance.current=null;}
      if(audio.current){audio.current.pause();audio.current.onended=null;audio.current.onerror=null;audio.current.src='';audio.current=null;}
      if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;}
      if(micTimer.current!==null){clearTimeout(micTimer.current);micTimer.current=null;}
      const session=recognition.current;recognition.current=null;micPhaseRef.current='idle';
      if(session){session.onstart=null;session.onresult=null;session.onend=null;session.onerror=null;try{session.abort();}catch{/* Already ended. */}}
    };
  },[effectiveText,effectiveLang,practiceText,practiceLang,ownerId,showPractice]);
  function prevent(e:React.MouseEvent){e.preventDefault();e.stopPropagation();}
  const speak=(e:React.MouseEvent)=>{
    prevent(e);if(speaking||loading||recognition.current||!effectiveText.trim())return;
    setMessage('');setCloudAvailable(false);
    const voice=localVoice(effectiveLang);
    if(!voice||typeof SpeechSynthesisUtterance==='undefined'){
      setMessage(allowCloud?'No matching offline device voice is available. You can try cloud audio instead.':'No matching device voice is available. You can still read and practise aloud.');setCloudAvailable(allowCloud);return;
    }
    const generation=activeGeneration.current;
    const next=new SpeechSynthesisUtterance(effectiveText);next.voice=voice;next.lang=voice.lang;next.rate=0.9;
    utterance.current=next;setSpeaking(true);
    next.onend=()=>{if(generation===activeGeneration.current){utterance.current=null;setSpeaking(false);onPlaybackComplete?.();}};
    next.onerror=()=>{if(generation===activeGeneration.current){utterance.current=null;setSpeaking(false);setMessage(allowCloud?'Device audio was unavailable. Try cloud audio if you want.':'Device audio was unavailable. You can still read aloud.');setCloudAvailable(allowCloud);}};
    try{window.speechSynthesis.speak(next);}catch{next.onerror?.({} as SpeechSynthesisErrorEvent);}
  };
  const cloudSpeak=async(e:React.MouseEvent)=>{
    prevent(e);if(speaking||loading||recognition.current||!effectiveText.trim())return;
    if(!ownerId){setMessage('Sign in before using cloud audio.');return;}
    if(objectUrl.current&&audio.current){setSpeaking(true);audio.current.currentTime=0;try{await audio.current.play();}catch{setSpeaking(false);setMessage('Audio could not play. Tap again to retry.');}return;}
    setLoading(true);setMessage('');const generation=activeGeneration.current;const request=new AbortController();controller.current=request;
    const timer=setTimeout(()=>request.abort(),25000);
    try{
      const response=await fetch(`${API_BASE}/api/tts`,{method:'POST',headers:{...getAuthHeaders(),'Content-Type':'application/json'},body:JSON.stringify({text:effectiveText,lang:effectiveLang,rate:0.9}),signal:request.signal});
      if(!response.ok)throw new Error('Audio unavailable');const blob=await response.blob();
      if(generation!==activeGeneration.current||ownerId!==getStoredUser()?.id)return;
      const url=URL.createObjectURL(blob);objectUrl.current=url;const player=new Audio(url);audio.current=player;
      player.onended=()=>{if(generation===activeGeneration.current)setSpeaking(false);};
      player.onerror=()=>{if(generation===activeGeneration.current){setSpeaking(false);setMessage('Audio could not play. Try device audio or retry.');}};
      setSpeaking(true);await player.play();
    }catch{if(generation===activeGeneration.current){setSpeaking(false);setMessage('Cloud audio is unavailable. Try again when connected.');}}
    finally{clearTimeout(timer);if(generation===activeGeneration.current){setLoading(false);controller.current=null;}}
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
    if(speaking||loading||!practiceText.trim())return;
    setMessage('');setMatch(null);setTranscript('');
    const SR=recognitionConstructor();
    if(!SR){setMessage('Speech recognition is not available on this device. You can still listen and repeat aloud.');return;}
    let session:SpeechRecognitionInstance;
    try{session=new SR();}catch{setMessage('Speech recognition could not start.');return;}
    const generation=activeGeneration.current;
    const active=()=>generation===activeGeneration.current&&recognition.current===session;
    recognition.current=session;
    session.lang=LANG_MAP[practiceLang]||'en-US';session.continuous=false;session.interimResults=false;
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
      const heard=results.filter(result=>result.isFinal!==false).map(result=>result[0]?.transcript||'').join(' ').trim();
      if(!heard){
        if(results.some(result=>result.isFinal===false))return;
        releaseMic(session,'No speech was recognised. Speak clearly and try again.',true);
        return;
      }
      const score=speechMatch(practiceText,heard,practiceLang);
      releaseMic(session,undefined,true);
      setMessage('');setTranscript(heard);setMatch(score);
      if(score>=60)onPracticeComplete?.(score,heard);
    };
    try{session.start();}catch{releaseMic(session,'Speech recognition could not start.',true);}
  };
  const micLabel=micPhase==='listening'?'Stop speaking practice':micBusy?'Cancel speaking practice':'Practise speaking';
  return <div style={{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'var(--space-xs)',maxWidth:'100%'}}>
    <div style={{display:'flex',gap:'var(--space-xs)',alignItems:'center',flexWrap:'wrap'}}>
      <button type="button" title={t('Listen')} aria-label={t('Listen')} onClick={speak} disabled={speaking||loading||micBusy} className="btn btn-subtle" style={{padding:8,minWidth:44,minHeight:44,borderRadius:'50%'}}>{loading?<Loader2 size={16} className="animate-spin"/>:<Volume2 size={16}/>}</button>
      {showPractice&&<button type="button" title={t(micLabel)} aria-label={t(micLabel)} aria-pressed={micBusy} onClick={record} disabled={speaking||loading||!practiceText.trim()} className={`btn ${micBusy?'btn-danger':'btn-secondary'}`} style={{padding:8,minWidth:44,minHeight:44,borderRadius:'50%'}}>{micPhase==='starting'||micPhase==='finishing'?<Loader2 size={16} className="animate-spin"/>:micBusy?<MicOff size={16}/>:<Mic size={16}/>}</button>}
      {cloudAvailable&&<button type="button" className="btn btn-subtle" onClick={cloudSpeak} disabled={speaking||loading||micBusy} aria-label={t('Try cloud audio')}>{t(loading?'Loading…':'Cloud audio')}</button>}
    </div>
    {micBusy&&<p className="text-sm" style={{textAlign:'left',overflowWrap:'anywhere'}}>{t('Say: {text}',{text:practiceText})}</p>}
    {message&&<p role="status" className="text-secondary text-sm" style={{textAlign:'left'}}>{t(message)}</p>}
    {match!==null&&<div role="status" className="text-sm" style={{textAlign:'left',overflowWrap:'anywhere'}}><strong>{t('{score}% text match',{score:match})}</strong><p className="text-secondary">{t('Expected: {text}',{text:practiceText})}</p><p className="text-secondary">{t('Heard: {transcript}.',{transcript:transcript||t('(nothing)')})}</p><p className="text-secondary">{t('This is speech recognition, not an accent grade.')}</p></div>}
  </div>;
}
