import {useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,BookOpen,Check,RotateCcw} from 'lucide-react';
import {dailyPacks,DAILY_TITLE,LANGUAGE_NAME,exampleFor,noteFor,type DailyPair,type DailyPhrase,type DailyPack} from '../content/dailyPhrases';
import {dailyChoices,mastery,prioritize,progressKey,readProgress,updateProgress,type Direction} from '../services/phrasePractice';
import {getStoredUser} from '../services/auth';
import {useInterfaceLanguage} from '../services/interfaceLanguage';
import {AudioControls} from './AudioControls';
import {GuidedEnglishPath} from './GuidedEnglishPath';
import {recordDailyAnswer} from '../services/learningProgress';
import {saveDailyPhraseCard} from '../services/phraseCards';
import './english-practice.css';
type Session={pack:DailyPack;queue:DailyPhrase[];index:number;phase:'first'|'retry';correct:number;missed:DailyPhrase[];remaining:DailyPhrase[];done:boolean};
// The historic route/component name remains stable. Study content and progress are keyed by both selected languages.
export function EnglishPracticeScreen({onBack,pair}:{onBack:()=>void;pair:DailyPair}){
 const owner=getStoredUser()?.id;const {t,language}=useInterfaceLanguage();const [guidedActive,setGuidedActive]=useState(false);const [direction,setDirection]=useState<Direction>('recognize');const [session,setSession]=useState<Session|null>(null);const [selected,setSelected]=useState<string|null>(null);const [options,setOptions]=useState<string[]>([]);const [notice,setNotice]=useState('');const [revision,setRevision]=useState(0);const [saved,setSaved]=useState<Record<string,'saving'|'saved'|'existing'|'error'>>({});const answerLock=useRef(false);const nextLock=useRef(false);
 const screenRef=useRef<HTMLDivElement>(null);
 const hasSession=session!==null;
 useLayoutEffect(()=>{const scroll=screenRef.current?.closest('main');if(scroll)scroll.scrollTop=0;},[hasSession,guidedActive]);
 const progress=owner?readProgress(owner,direction,pair):{};
 const phrase=session?.queue[session.index];const promptLanguage=direction==='recognize'?pair.target:pair.native;const answerLanguage=direction==='recognize'?pair.native:pair.target;const answer=phrase?.[answerLanguage];const targetName=t(LANGUAGE_NAME[pair.target]),nativeName=t(LANGUAGE_NAME[pair.native]);
 function start(pack:DailyPack,weakOnly=false){if(!owner)return;const currentProgress=readProgress(owner,direction,pair);const ordered=prioritize(pack.phrases,currentProgress);const queue=weakOnly?ordered.filter(p=>mastery(currentProgress,p.id)===1):ordered;if(!queue.length)return;setNotice('');setSession({pack,queue,index:0,phase:'first',correct:0,missed:[],remaining:[],done:false});setSelected(null);setOptions(dailyChoices(queue[0],pack.phrases,direction,pair));answerLock.current=false;nextLock.current=false;}
 function select(value:string){if(answerLock.current||!session||!phrase||!owner||getStoredUser()?.id!==owner)return;answerLock.current=true;nextLock.current=false;setSelected(value);const isCorrect=value===answer;const isFirst=session.phase==='first';
  if(isFirst){if(!recordDailyAnswer(owner,pair,`daily:${phrase.id}:${direction}`))setNotice('Could not save progress on this device.');try{localStorage.setItem(progressKey(owner,direction,pair),JSON.stringify(updateProgress(readProgress(owner,direction,pair),phrase.id,isCorrect)));setRevision(r=>r+1);}catch{setNotice('Could not save progress on this device.');}}
  setSession(s=>s?{...s,correct:s.correct+(isFirst&&isCorrect?1:0),missed:isFirst&&!isCorrect?[...s.missed,phrase]:s.missed,remaining:!isFirst&&!isCorrect?[...s.remaining,phrase]:s.remaining}:s);
 }
 async function savePhrase(){if(!phrase||saved[phrase.id]==='saving'||saved[phrase.id]==='saved'||saved[phrase.id]==='existing')return;const id=phrase.id;setSaved(v=>({...v,[id]:'saving'}));try{const result=await saveDailyPhraseCard(phrase,pair);setSaved(v=>({...v,[id]:result}));}catch{setSaved(v=>({...v,[id]:'error'}));}}
 function next(){if(!session||!answerLock.current||nextLock.current)return;nextLock.current=true;const i=session.index+1;if(i<session.queue.length){setSession({...session,index:i});setOptions(dailyChoices(session.queue[i],session.pack.phrases,direction,pair));}
  else if(session.phase==='first'&&session.missed.length){setSession({...session,queue:session.missed,index:0,phase:'retry'});setOptions(dailyChoices(session.missed[0],session.pack.phrases,direction,pair));}
  else{setSession({...session,done:true});}setSelected(null);answerLock.current=false;
 }
 if(!owner)return <div className="screen"><p>{t('Sign in to start learning.')}</p></div>;
 const back=()=>{if(session){setSession(null);setSelected(null);return;}onBack();};
 return <div ref={screenRef} className={`screen english-study ${(guidedActive||(session&&!session.done))?"english-study-session":""}`} lang={language} data-revision={revision}>
  {!guidedActive&&<button type="button" className="english-back" onClick={back}><ArrowLeft size={18}/>{t(session?'Back to lessons':'Back to home')}</button>}
  {!session?<>
   {!guidedActive&&<><div className="english-kicker"><BookOpen size={16}/> {targetName} / {nativeName}</div><h1>{t(DAILY_TITLE[pair.target])}</h1></>}
   {pair.native==='ja'&&pair.target==='en'&&<GuidedEnglishPath owner={owner} onSessionChange={setGuidedActive}/>}
   {!guidedActive&&<>
   {pair.native==='ja'&&pair.target==='en'&&<h2>{t('Quick phrase practice')}</h2>}
   <p className="text-secondary">{t('Learn useful {target} phrases, 10 at a time.',{target:targetName})}</p>
   <div className="english-segment" aria-label={t('Learning direction')}><button type="button" aria-pressed={direction==='recognize'} onClick={()=>setDirection('recognize')}>{t('{from} → {to}',{from:targetName,to:nativeName})}</button><button type="button" aria-pressed={direction==='recall'} onClick={()=>setDirection('recall')}>{t('{from} → {to}',{from:nativeName,to:targetName})}</button></div>
   <p className="english-muted">{direction==='recognize'?t('Choose the meaning in {native}.',{native:nativeName}):t('Choose the phrase in {target}.',{target:targetName})}</p>
   {dailyPacks.map(pack=>{const weak=pack.phrases.filter(p=>mastery(progress,p.id)===1).length;const got=pack.phrases.filter(p=>mastery(progress,p.id)===3).length;return <article className="english-pack" key={pack.id}><div className="english-pack-top"><span className="english-level">{t('{level} guide',{level:pack.level})}</span><span className="english-muted">{t('{got}/{total} correct 3 times in a row',{got,total:pack.phrases.length})}</span></div><h2>{t(pack.title)}</h2><p>{t(pack.subtitle)}</p><div className="english-pack-actions"><button type="button" className="btn btn-primary" onClick={()=>start(pack)}>{t('Start 10 questions')} <ArrowRight size={17}/></button>{weak>0&&<button type="button" className="btn btn-secondary" onClick={()=>start(pack,true)}>{t('Review weak phrases ({count})',{count:weak})}</button>}</div></article>;})}
   <p className="english-muted">{t('Progress is saved for your account on this device. No internet or AI is needed to practice.')}</p>
   </>}
  </>:session.done?<section className="english-pack english-result"><div className="english-result-icon"><Check size={30}/></div><h1>{t('Nice work!')}</h1><p>{t('{correct}/{total} correct on your first attempt',{correct:session.correct,total:session.correct+session.missed.length})}</p><p>{session.remaining.length?t('{count} phrases still need practice.',{count:session.remaining.length}):t('You reviewed your mistakes too.')}</p>{session.missed.length>0&&<div className="english-mistakes"><h2>{t('Review these again')}</h2>{session.missed.map(p=><div key={p.id}><strong lang={pair.target}>{p[pair.target]}</strong><p lang={pair.native}>{p[pair.native]}</p></div>)}</div>}<button type="button" className="btn btn-primary btn-full" onClick={()=>setSession(null)}>{t('Choose a lesson')}</button><button type="button" className="btn btn-secondary btn-full" onClick={()=>start(session.pack)}><RotateCcw size={16}/> {t('Try again from the start')}</button></section>:phrase&&<>
   <div className="english-question-top"><span>{t(session.phase==='first'?'Question':'Retry question')} {session.index+1}/{session.queue.length}</span><span>{session.pack.level} · {t(session.pack.title)}</span></div><progress className="english-progress" value={session.index+(selected!==null?1:0)} max={session.queue.length}/>
   {selected===null&&<><section className="english-prompt"><p className="english-muted">{direction==='recognize'?t('Choose the meaning in {native}.',{native:nativeName}):t('Choose the phrase in {target}.',{target:targetName})}</p><h2 lang={promptLanguage}>{phrase[promptLanguage]}</h2>{direction==='recognize'&&<AudioControls key={phrase.id} text={phrase[pair.target]} lang={pair.target} showPractice={false} allowCloud={false} publicText={true}/>}</section>
   <div className="english-options" aria-label={t('Options')}>{options.map(o=><button type="button" lang={answerLanguage} key={o} className="english-option" onClick={()=>select(o)}>{o}</button>)}</div></>}
   {selected===null?<button type="button" className="btn btn-subtle btn-full" onClick={()=>select('__unknown__')}>{t('I don’t know')}</button>:<section className="english-feedback" role="status"><strong>{t(selected===answer?'Correct!':'Keep learning!')}</strong>{selected!==answer&&selected!=="__unknown__"&&<p className="english-muted">{t('Your answer: {answer}',{answer:selected})}</p>}<h2 lang={pair.target}>{phrase[pair.target]}</h2>{pair.target==='ja'&&<p className="english-muted" lang="ja">{t('Reading')}: {phrase.reading}</p>}<p lang={pair.native}>{phrase[pair.native]}</p><AudioControls key={`feedback-${phrase.id}`} text={phrase[pair.target]} lang={pair.target} showPractice={false} allowCloud={false} publicText={true}/>{noteFor(phrase,pair)&&<p className="english-muted" lang={pair.native}>{noteFor(phrase,pair)}</p>}<div className="english-example"><p lang={pair.target}>{exampleFor(phrase,pair.target)}</p><p lang={pair.native}>{exampleFor(phrase,pair.native)}</p></div><button type="button" className="btn btn-subtle btn-full english-save" onClick={savePhrase} disabled={['saved','existing','saving'].includes(saved[phrase.id])}>{t(saved[phrase.id]==='saving'?'Saving…':saved[phrase.id]==='saved'||saved[phrase.id]==='existing'?'✓ Saved to My Cards':'+ Save to My Cards')}</button>{saved[phrase.id]==='error'&&<p role="alert" className="english-muted">{t('Could not save your card. Check your connection and try again.')}</p>}<button type="button" className="btn btn-primary btn-full" onClick={next}>{t('Next')} <ArrowRight size={16}/></button></section>}
  </>}
  {notice&&<p role="alert" className="english-muted">{t(notice)}</p>}
 </div>;
}
