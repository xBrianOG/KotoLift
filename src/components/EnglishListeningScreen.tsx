import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,Headphones,Pause,Volume2,X} from 'lucide-react';
import {englishListeningLessons,type ListeningLesson,type ListeningQuestion} from '../content/englishListeningWave2';
import {readListeningProgress,recordListeningAnswer,listeningSnapshot,supportsEnglishListening,type ListeningProgress} from '../services/englishListeningProgress';
import {shuffleAnswers} from '../services/learningProgress';
import {getStoredUser} from '../services/auth';
import {useInterfaceLanguage} from '../services/interfaceLanguage';
import type {DailyPair} from '../content/dailyPhrases';
import './learning-design.css';

type Props={pair:DailyPair;onBack:()=>void};
type Session={lesson:ListeningLesson;queue:ListeningQuestion[];index:number;correct:number;missed:ListeningQuestion[];done:boolean;mode:'audio'|'reading'};

function ScopedListening({owner,onBack}:{owner:string;onBack:()=>void}){
 const {language,t}=useInterfaceLanguage();
 const local=(en:string,ja:string)=>language==='ja'?ja:en;
 const [progress,setProgress]=useState<ListeningProgress>(()=>readListeningProgress(owner));
 const [session,setSession]=useState<Session|null>(null);
 const [answer,setAnswer]=useState<string|null>(null);
 const [options,setOptions]=useState<string[]>([]);
 const [audioState,setAudioState]=useState<'idle'|'loading'|'playing'|'error'>('idle');
 const [heard,setHeard]=useState(false);
 const [mediaTime,setMediaTime]=useState({elapsed:0,duration:0});
 const [notice,setNotice]=useState(false);
 const audio=useRef<HTMLAudioElement>(null);
 const screen=useRef<HTMLElement>(null);
 const locked=useRef(false),nextLock=useRef(false);
 const q=session?.queue[session.index];
 const snapshot=listeningSnapshot(owner);
 const lessonTitle=(l:ListeningLesson)=>local(l.title,l.titleJa);
 const clock=(seconds:number)=>Number.isFinite(seconds)&&seconds>=0?Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0'):'–:–';
 function syncMediaTime(){const media=audio.current;if(media)setMediaTime({elapsed:media.currentTime,duration:Number.isFinite(media.duration)?media.duration:0});}
 function reset(q:ListeningQuestion){locked.current=false;nextLock.current=false;setAnswer(null);setOptions(shuffleAnswers(q.options));}
 function start(lesson:ListeningLesson,weakOnly=false){
  if(getStoredUser()?.id!==owner)return;
  const queue=lesson.questions.filter(q=>!weakOnly||progress[q.id]?.correct===false);if(!queue.length)return;
  audio.current?.pause();setHeard(false);setAudioState('idle');setMediaTime({elapsed:0,duration:0});setNotice(false);reset(queue[0]);setSession({lesson,queue,index:0,correct:0,missed:[],done:false,mode:'audio'});
 }
 function repeatMisses(){
  if(!session||!session.missed.length)return;
  const queue=session.missed;audio.current?.pause();setHeard(false);setAudioState('idle');setMediaTime({elapsed:0,duration:0});reset(queue[0]);setSession({...session,queue,index:0,correct:0,missed:[],done:false,mode:'audio'});
 }
 async function play(){
  const media=audio.current;if(!media||!session||getStoredUser()?.id!==owner)return;
  if(audioState==='playing'){media.pause();setAudioState('idle');return;}
  if(media.ended)media.currentTime=0;
  setAudioState('loading');
  try{await media.play();if(audio.current===media)setAudioState('playing');}catch{if(audio.current===media)setAudioState('error');}
 }
 function choose(option:string){
  if(!session||!q||(session.mode==='audio'&&!heard)||locked.current||getStoredUser()?.id!==owner)return;
  locked.current=true;const correct=option===q.answer;setAnswer(option);
  try{setProgress(recordListeningAnswer(owner,q.id,correct,session.mode));}catch{setNotice(true);}
  setSession(s=>s?{...s,correct:s.correct+(correct?1:0),missed:correct?s.missed:[...s.missed,q]}:s);
 }
 function next(){
  if(!session||!locked.current||nextLock.current||getStoredUser()?.id!==owner)return;
  nextLock.current=true;
  if(session.index===session.queue.length-1){audio.current?.pause();setSession({...session,done:true});return;}
  reset(session.queue[session.index+1]);setSession({...session,index:session.index+1});
 }
 function leave(){audio.current?.pause();setHeard(false);setAudioState('idle');setMediaTime({elapsed:0,duration:0});if(session)setSession(null);else onBack();}
 useEffect(()=>{const media=audio.current;return()=>media?.pause();},[session?.lesson.id,session?.done,session?.mode]);
 useEffect(()=>{const main=screen.current?.closest('main');if(main)main.scrollTop=0;},[session?.index,session?.done]);
 return <section ref={screen} className="screen course-practice">
  <button type="button" className="course-back" onClick={leave}><ArrowLeft size={18}/>{t(session?'Back to lessons':'Back to courses')}</button>
  {!session?<><header className="course-intro"><span className="home-card-icon"><Headphones size={24}/></span><div className="course-intro-copy"><span className="learn-kicker">{local('Listening comprehension','リスニング')}</span><h1>{local('English listening','英文リスニング')}</h1><p className="learn-muted">A2–B1 · {local('10 audio lessons','音声10レッスン')}</p></div></header>
   <p className="learn-muted">{local('Listen to real-life messages and announcements. Listen again whenever you need. The transcript is revealed after practice.','日常や職場で使われる連絡・アナウンスを聞こう。必要なときは何度でも聞けます。練習後に英文を確認できます。')}</p>
   <p className="learn-muted independent-note">{t('Original independent practice · not official test material.')}</p>
   <div className="course-lesson-card"><strong>{snapshot.completed}/{snapshot.total} {local('lessons correct on latest attempts','レッスン 最新の回答が全問正解')}</strong><progress className="learn-progress" max={snapshot.total} value={snapshot.completed} aria-label={local('Listening progress','リスニングの進捗')}/></div>
   {englishListeningLessons.map(lesson=>{const completed=lesson.questions.filter(q=>progress[q.id]?.correct).length,weak=lesson.questions.filter(q=>progress[q.id]?.correct===false).length;
    return <article key={lesson.id} className="course-lesson-card"><h2>{lessonTitle(lesson)}</h2>{snapshot.nextTitle===lesson.title&&<span className="learn-kicker">{local(snapshot.recommendedReview?'Recommended review':'Recommended lesson',snapshot.recommendedReview?'おすすめの復習':'おすすめレッスン')}</span>}<p className="learn-muted">{lesson.level} · {completed}/{lesson.questions.length} {local('correct','正解')}</p><progress className="learn-progress" aria-label={lessonTitle(lesson)} value={completed} max={lesson.questions.length}/><button type="button" className="learn-primary" onClick={()=>start(lesson)}>{t('Start lesson')}<ArrowRight size={17}/></button>{weak>0&&<button type="button" className="course-secondary" onClick={()=>start(lesson,true)}>{t('Review mistakes')} ({weak})</button>}</article>;
   })}
   <p className="learn-muted">{t('Course progress is saved for your account on this device.')}</p>
  </>:session.done?<section className="course-summary" aria-label={t('Session complete')}><span className="learn-kicker">{lessonTitle(session.lesson)}</span><h1>{t('Nice work!')}</h1><div className="course-summary-score">{session.correct}/{session.queue.length}</div><p>{session.mode==='reading'?local('Reading practice · not listening mastery','読解練習・リスニングの成績には含まれません'):local('Correct in this listening session','今回のリスニング練習で正解した問題')}</p>{session.missed.length>0&&<><div className="course-summary-mistakes">{session.missed.map(item=><p key={item.id}><strong lang="en">{item.question}</strong><br/><span lang="en">{item.answer}</span></p>)}</div><button type="button" className="learn-primary" onClick={repeatMisses}>{t('Review mistakes')}<ArrowRight size={17}/></button></>}
   <details className="course-lesson-card"><summary>{local('Review transcript and translation','英文と日本語訳を確認')}</summary><p lang="en">{session.lesson.audioText}</p><p lang="ja">{session.lesson.translationJa}</p></details><button type="button" className="course-secondary" onClick={()=>setSession(null)}>{t('Choose a lesson')}</button>
  </section>:q&&<>
   <div className="course-question-progress"><progress aria-label={t('Session progress')} className="learn-progress" max={session.queue.length} value={session.index+(answer!==null?1:0)}/><span>{session.index+1}/{session.queue.length}</span></div>
   <section className="course-question-panel course-reading"><span className="learn-kicker">{lessonTitle(session.lesson)}</span>
   {session.mode==='reading'?<><p className="learn-muted">{local('Text shown. This counts as reading only.','英文表示中。読解練習として記録し、リスニングには含めません。')}</p><p lang="en" className="course-reading-passage">{session.lesson.audioText}</p></>:
    <div className="listening-player"><audio ref={audio} key={session.lesson.id} preload="none" src={`/assets/course-pronunciation-v1/${session.lesson.id}.mp3`} onLoadedMetadata={syncMediaTime} onTimeUpdate={syncMediaTime} onEnded={()=>{syncMediaTime();setHeard(true);setAudioState('idle');}} onError={()=>setAudioState('error')} onPause={()=>setAudioState(s=>s==='playing'?'idle':s)}/><div className="listening-player-top"><button type="button" className="course-listen listening-play" disabled={audioState==='loading'} aria-label={t(audioState==='playing'?'Pause audio':'Listen')} onClick={()=>void play()}>{audioState==='playing'?<Pause size={24}/>:<Volume2 size={24}/>}</button><div className="listening-copy"><strong role="status">{audioState==='loading'?local('Preparing audio…','音声を準備中…'):audioState==='playing'?local('Listening…','再生中…'):heard?local('Listen again','もう一度聞く'):local('Listen to the message','音声を聞こう')}</strong><span className="learn-muted">{local(heard?'Ready to answer. Replay whenever you need.':'Listen to the end before answering.',heard?'回答できます。必要なら何度でも聞けます。':'最後まで聞いてから回答しよう。')}</span></div></div><div className="listening-timeline"><progress className="learn-progress" aria-label={local('Audio playback progress','音声の再生位置')} max={Math.max(mediaTime.duration,1)} value={mediaTime.elapsed}/><span className="learn-muted">{clock(mediaTime.elapsed)} / {mediaTime.duration?clock(mediaTime.duration):'–:–'}</span></div><a className="course-audio-credit" href="/assets/pronunciation-credits-v3.txt" target="_blank" rel="noreferrer">Kokoro Bella · {t('Audio credits')}</a>{audioState==='error'&&<p role="status" className="learn-muted">{t('Could not play audio. Try again.')}</p>}</div>}
    {session.mode==='audio'&&session.index===0&&answer===null&&!heard&&<button type="button" className="course-secondary listening-read-fallback" onClick={()=>{audio.current?.pause();setAudioState('idle');setSession(s=>s?{...s,mode:'reading'}:s);}}>{local('Read the text instead (not listening credit)','英文を読む（リスニングの成績対象外）')}</button>}
    <h2 lang="en">{q.question}</h2></section>
   <div className="course-answers" role="group" aria-label={t('Options')}>{options.map((option,i)=>{const correct=answer!==null&&option===q.answer,incorrect=answer!==null&&option===answer&&option!==q.answer;return <button key={option} type="button" disabled={(session.mode==='audio'&&!heard)||answer!==null} className={`course-answer ${correct?'correct':incorrect?'incorrect':''}`} onClick={()=>choose(option)}><span className="course-answer-letter" aria-hidden="true">{String.fromCharCode(65+i)}</span><span className="course-answer-label" lang="en">{option}</span>{correct?<Check size={20} aria-label={t('Correct answer')}/>:incorrect?<X size={20} aria-label={t('Your answer')}/>:null}</button>;})}</div>
   {answer!==null&&<><div role="status" className={`course-feedback ${answer===q.answer?'':'incorrect'}`}><strong>{t(answer===q.answer?'Correct!':'Keep learning!')}</strong>{answer!==q.answer&&<p>{t('Correct answer')}: <span lang="en">{q.answer}</span></p>}<p lang="en">{q.explanation}</p><p lang="ja">{q.explanationJa}</p></div><button type="button" className="learn-primary" onClick={next}>{t(session.index+1===session.queue.length?'Finish practice':'Next question')}<ArrowRight size={17}/></button></>}
  </>}
  {notice&&<p role="alert" className="learn-muted">{t('Could not save progress on this device.')}</p>}
 </section>;
}
export function EnglishListeningScreen({pair,onBack}:Props){
 const owner=getStoredUser()?.id;
 const {t}=useInterfaceLanguage();
 if(!owner||!supportsEnglishListening(pair))return <section className="screen course-practice"><button type="button" className="course-back" onClick={onBack}><ArrowLeft size={18}/>{t('Back to courses')}</button><p>{t('Course unavailable for your learning languages.')}</p></section>;
 return <ScopedListening key={owner} owner={owner} onBack={onBack}/>;
}
