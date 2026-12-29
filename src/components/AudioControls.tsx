import { useInterfaceLanguage } from '../services/interfaceLanguage';
import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Mic, MicOff, Loader2 } from 'lucide-react';
import { getAuthHeaders, getStoredUser } from '../services/auth';
import { getLearningSettings } from '../services/settings';
import { speechMatch } from '../services/speechMatch';

interface AudioControlsProps {
  text:string; lang?:string; onPracticeComplete?:(score:number,transcript:string)=>void;
  showPractice?:boolean;allowCloud?:boolean;jaContent?:string;enContent?:string;esContent?:string;
}
const LANG_MAP:Record<string,string>={en:'en-US',ja:'ja-JP',es:'es-ES'};
const API_BASE=import.meta.env.VITE_API_BASE||'https://kotolift.onrender.com';
type SpeechRecognitionInstance={lang:string;continuous:boolean;interimResults:boolean;onend:(()=>void)|null;onerror:((event:{error:string})=>void)|null;onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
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

export function AudioControls({text,lang='en',showPractice=true,allowCloud=true,jaContent,enContent,esContent,onPracticeComplete}:AudioControlsProps){
  const { t } = useInterfaceLanguage();
  const [speaking,setSpeaking]=useState(false),[loading,setLoading]=useState(false),[recording,setRecording]=useState(false);
  const [match,setMatch]=useState<number|null>(null),[transcript,setTranscript]=useState(''),[message,setMessage]=useState('');
  const [cloudAvailable,setCloudAvailable]=useState(false);
  const audio=useRef<HTMLAudioElement|null>(null),objectUrl=useRef<string|null>(null),utterance=useRef<SpeechSynthesisUtterance|null>(null),recognition=useRef<SpeechRecognitionInstance|null>(null),controller=useRef<AbortController|null>(null),activeGeneration=useRef(0);
  const preferred=getLearningSettings().preferredTTSLang;
  const contents:Record<string,string|undefined>={ja:jaContent,en:enContent,es:esContent};
  const effectiveLang=preferred&&preferred!=='auto'&&contents[preferred]?preferred:lang;
  const effectiveText=contents[effectiveLang]||text;
  const ownerId=getStoredUser()?.id;
  useEffect(()=>{
    setSpeaking(false);setLoading(false);setRecording(false);setMatch(null);setTranscript('');setMessage('');setCloudAvailable(false);
    return ()=>{
      activeGeneration.current++;controller.current?.abort();controller.current=null;
      if(utterance.current){utterance.current.onend=null;utterance.current.onerror=null;window.speechSynthesis?.cancel();utterance.current=null;}
      if(audio.current){audio.current.pause();audio.current.onended=null;audio.current.onerror=null;audio.current.src='';audio.current=null;}
      if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;}
      if(recognition.current){recognition.current.onresult=null;recognition.current.onend=null;recognition.current.onerror=null;try{recognition.current.abort();}catch{/* Already ended. */}recognition.current=null;}
    };
  },[effectiveText,effectiveLang,ownerId]);
  function prevent(e:React.MouseEvent){e.preventDefault();e.stopPropagation();}
  const speak=(e:React.MouseEvent)=>{
    prevent(e);if(speaking||loading||!effectiveText.trim())return;
    setMessage('');setCloudAvailable(false);
    const voice=localVoice(effectiveLang);
    if(!voice||typeof SpeechSynthesisUtterance==='undefined'){
      setMessage(allowCloud?'No matching offline device voice is available. You can try cloud audio instead.':'No matching device voice is available. You can still read and practise aloud.');setCloudAvailable(allowCloud);return;
    }
    const generation=activeGeneration.current;
    const next=new SpeechSynthesisUtterance(effectiveText);next.voice=voice;next.lang=voice.lang;next.rate=0.9;
    utterance.current=next;setSpeaking(true);
    next.onend=()=>{if(generation===activeGeneration.current){utterance.current=null;setSpeaking(false);}};
    next.onerror=()=>{if(generation===activeGeneration.current){utterance.current=null;setSpeaking(false);setMessage(allowCloud?'Device audio was unavailable. Try cloud audio if you want.':'Device audio was unavailable. You can still read aloud.');setCloudAvailable(allowCloud);}};
    try{window.speechSynthesis.speak(next);}catch{next.onerror?.({} as SpeechSynthesisErrorEvent);}
  };
  const cloudSpeak=async(e:React.MouseEvent)=>{
    prevent(e);if(speaking||loading||!effectiveText.trim())return;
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
  const record=(e:React.MouseEvent)=>{
    prevent(e);
    if(recording){try{recognition.current?.stop();}catch{/* Already stopped. */}setRecording(false);return;}
    const SR=recognitionConstructor();if(!SR){setMessage('Speech recognition is not available on this device. You can still listen and repeat aloud.');return;}
    setMessage('');setMatch(null);setTranscript('');setRecording(true);
    const generation=activeGeneration.current;const session=new SR();recognition.current=session;
    session.lang=LANG_MAP[effectiveLang]||'en-US';session.continuous=false;session.interimResults=false;
    session.onend=()=>{if(generation===activeGeneration.current)setRecording(false);};
    session.onerror=event=>{if(generation===activeGeneration.current){setRecording(false);setMessage(event.error==='not-allowed'?'Microphone permission was denied. Allow it in your browser to practise speaking.':'Speech recognition is unavailable. Try again in a quiet place.');}};
    session.onresult=event=>{if(generation!==activeGeneration.current)return;const heard=event.results[0]?.[0]?.transcript||'';const score=speechMatch(effectiveText,heard,effectiveLang);setTranscript(heard);setMatch(score);if(score>=60)onPracticeComplete?.(score,heard);};
    try{session.start();}catch{setRecording(false);setMessage('Speech recognition could not start.');}
  };
  return <div style={{display:'flex',flexDirection:'column',alignItems:'flex-start',gap:'var(--space-xs)',maxWidth:'100%'}}>
    <div style={{display:'flex',gap:'var(--space-xs)',alignItems:'center',flexWrap:'wrap'}}>
      <button type="button" title={t('Listen')} aria-label={t('Listen')} onClick={speak} disabled={speaking||loading} className="btn btn-subtle" style={{padding:8,minWidth:40,minHeight:40,borderRadius:'50%'}}>{loading?<Loader2 size={16} className="animate-spin"/>:<Volume2 size={16}/>}</button>
      {showPractice&&<button type="button" title={t(recording?'Stop speaking practice':'Practise speaking')} aria-label={t(recording?'Stop speaking practice':'Practise speaking')} onClick={record} disabled={speaking||loading} className={`btn ${recording?'btn-danger':'btn-secondary'}`} style={{padding:8,minWidth:40,minHeight:40,borderRadius:'50%'}}>{recording?<MicOff size={16}/>:<Mic size={16}/>}</button>}
      {cloudAvailable&&<button type="button" className="btn btn-subtle" onClick={cloudSpeak} disabled={speaking||loading} aria-label={t('Try cloud audio')}>{t(loading?'Loading…':'Cloud audio')}</button>}
    </div>
    {message&&<p role="status" className="text-secondary text-sm" style={{textAlign:'left'}}>{t(message)}</p>}
    {match!==null&&<div role="status" className="text-sm" style={{textAlign:'left',overflowWrap:'anywhere'}}><strong>{t('{score}% text match',{score:match})}</strong><p className="text-secondary">{t('Heard: {transcript}.',{transcript:transcript||t('(nothing)')})}</p><p className="text-secondary">{t('This is speech recognition, not an accent grade.')}</p></div>}
  </div>;
}
