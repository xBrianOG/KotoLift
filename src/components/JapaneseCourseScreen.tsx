import {useState,useRef,useEffect} from 'react';
import {ArrowLeft,ArrowRight,Volume2} from 'lucide-react';
import {japaneseLessons,japaneseKana,japaneseTeachingExamples,japaneseLessonIds,japaneseKanaIds,kanaReadings,normalizeJapaneseRecall,type JapaneseLesson} from '../content/japaneseCurriculum';
import {getStoredUser} from '../services/auth';
import {readCourseProgress,recordCourseAnswer,recordDailyAnswer,shuffleAnswers} from '../services/learningProgress';
import {useInterfaceLanguage} from '../services/interfaceLanguage';
import type {DailyPair} from '../content/dailyPhrases';
import courseAudioIndex from '../content/coursePronunciationIndex.json';
import './learning-design.css';

type Question={id:string;prompt:string;options?:string[];answer:string;reading?:string;audio?:string;passage?:string;explanation:string};
function questions(l:JapaneseLesson):Question[]{
  return [...l.words.map(([written,reading,meaning],i)=>({id:l.id+'-v'+i,prompt:written,reading,answer:meaning,options:l.words.map(w=>w[2]),explanation:written+'（'+reading+'） — '+meaning})),
    {id:l.id+'-listen',prompt:'Listen and choose the meaning.',audio:l.example[0],answer:l.example[2],options:[l.example[2],...japaneseLessons.filter(x=>x.level===l.level&&x.id!==l.id).slice(0,3).map(x=>x.example[2])],explanation:l.example[0]+'（'+l.example[1]+'）'},
    {id:l.id+'-recall',prompt:l.example[2],answer:l.example[0],reading:l.example[1],explanation:l.note},
    ...japaneseTeachingExamples(l).slice(1).map((ex,i)=>({id:l.id+'-recall-'+(i+2),prompt:ex[2],answer:ex[0],reading:ex[1],explanation:l.note})),
    {id:l.id+'-read',prompt:l.question,passage:l.passage,answer:l.answer,options:[l.answer,...l.wrong],explanation:l.reading}];
}
let activeLessonAudio:HTMLAudioElement|null=null;
function Speak({text,onReveal,onPlayed,kana}:{text:string;onReveal?:()=>void;onPlayed?:()=>void;kana?:{symbol:string;reading:string}}){
  const {t}=useInterfaceLanguage();
  const file=(courseAudioIndex.ja as Record<string,string>)[text.normalize('NFC').trim()];
  const [unavailable,setUnavailable]=useState(!file),[playing,setPlaying]=useState(false);
  const player=useRef<HTMLAudioElement>(null);
  useEffect(()=>{const media=player.current;return()=>{media?.pause();if(activeLessonAudio===media)activeLessonAudio=null;};},[]);
  const speak=async()=>{
    const media=player.current;if(!media)return;
    if(playing){media.pause();return;}
    activeLessonAudio?.pause();activeLessonAudio=media;
    try {media.currentTime=0;await media.play();if(activeLessonAudio===media){setPlaying(true);onPlayed?.();}else media.pause();}catch{setUnavailable(true);if(activeLessonAudio===media)activeLessonAudio=null;}
  };
  return <div className={kana?'kana-sound':undefined}><audio ref={player} preload="none" src={file?'/assets/course-pronunciation-v2/ja/'+file:undefined} onEnded={()=>setPlaying(false)} onPause={()=>setPlaying(false)} onError={()=>setUnavailable(true)}/><button className={kana?'kana-sound-button':'course-secondary'} type="button" onClick={()=>void speak()} disabled={unavailable} aria-label={kana?t(playing?'Pause {symbol}':'Hear {symbol}',{symbol:kana.symbol}):undefined} >{kana?<><ruby lang="ja">{kana.symbol}<rt>{kana.reading}</rt></ruby><Volume2 size={14} className={playing?'kana-playing':''}/></>:<><Volume2 size={18}/> {t(playing?'Pause':'Listen')}</>}</button>{onReveal&&<button className="course-secondary" type="button" onClick={onReveal}>{t('Read instead')}</button>}{unavailable&&!kana&&<p role="status">{t('Lesson audio unavailable.')}</p>}</div>;
}
function Session({items,pair,owner,onBack}:{items:Question[];pair:DailyPair;owner:string;onBack:()=>void}){
  const {t}=useInterfaceLanguage();
  const [queue,setQueue]=useState(items),[index,setIndex]=useState(0),[input,setInput]=useState(''),[result,setResult]=useState<boolean|null>(null),[reveal,setReveal]=useState(false),[done,setDone]=useState(false),[missed,setMissed]=useState<Question[]>([]),[err,setErr]=useState(false);
  const [heard,setHeard]=useState(false);
  const [options,setOptions]=useState(()=>shuffleAnswers(items[0].options||[]));
  const lock=useRef(false);
  const q=queue[index];
  useEffect(()=>{document.querySelector("main")?.scrollTo(0,0);},[index,done]);
  function check(value:string){
    if(lock.current||getStoredUser()?.id!==owner||(q.audio&&!heard&&!reveal))return;lock.current=true;
    const correct=!!value&&(q.options?value===q.answer:[q.answer,q.reading].some(a=>a&&normalizeJapaneseRecall(a)===normalizeJapaneseRecall(value)));
    setResult(correct);
    if(!correct)setMissed(m=>[...m,q]);
    // Reading fallback confirms comprehension, not listening evidence.
    try{if(!(q.audio&&reveal)){recordCourseAnswer(owner,'japanese-foundations',q.id,correct);}
      if(!recordDailyAnswer(owner,pair,'japanese-foundations:'+q.id))setErr(true);
    }catch{setErr(true);}
  }
  function advance(){
    if(!lock.current)return;lock.current=false;
    if(index+1===queue.length){setDone(true);return;}
    setIndex(index+1);setInput('');setResult(null);setReveal(false);setHeard(false);setOptions(shuffleAnswers(queue[index+1].options||[]));
  }
  return <section className="screen course-practice">
    <button className="course-back" type="button" onClick={onBack}><ArrowLeft size={18}/> {t('Back to lesson')}</button>
    {done?<section className="course-summary"><h1>{t('Practice complete')}</h1><div className="course-summary-score">{queue.length-missed.length}/{queue.length}</div><p>{t('Correct this round')}</p>{missed.length>0&&<button className="learn-primary" onClick={()=>{setQueue(missed);setMissed([]);setIndex(0);setInput('');setResult(null);setReveal(false);setHeard(false);setOptions(shuffleAnswers(missed[0].options||[]));setDone(false);lock.current=false;}}>{t('Review mistakes')}</button>}<button className="course-secondary" onClick={onBack}>{t('Return to lesson')}</button></section>:<>
      <progress className="learn-progress" max={queue.length} value={index+(result!==null?1:0)}/><span>{index+1}/{queue.length}</span>
      <section className="course-question-panel"><h2>{q.audio?t(q.prompt):q.prompt}</h2>{q.passage&&<><p lang="ja" className="course-reading-passage">{q.passage}</p><Speak text={q.passage}/></>}{q.audio&&<><Speak key={q.id} text={q.audio} onPlayed={()=>setHeard(true)} onReveal={()=>setReveal(true)}/>{reveal&&<p lang="ja">{q.audio}</p>}</>}</section>
      {q.options?<div className="course-answers">{options.map(o=><button key={o} className={'course-answer '+(result!==null&&o===q.answer?'correct':'')} onClick={()=>check(o)} disabled={result!==null||!!(q.audio&&!heard&&!reveal)}>{o}</button>)}</div>:<form onSubmit={e=>{e.preventDefault();check(input);}}><label>{t('Type the taught Japanese phrase (kana accepted)')}<input value={input} onChange={e=>setInput(e.target.value)} disabled={result!==null} autoComplete="off" className="input" style={{width:'100%'}} lang="ja"/></label><button className="learn-primary" disabled={result!==null||!input.trim()}>{t('Check answer')}</button></form>}
      {result===null?<button className="course-secondary" disabled={!!(q.audio&&!heard&&!reveal)} onClick={()=>check('')}>{t('I don’t know')}</button>:<><div className={'course-feedback '+(result?'':'incorrect')} role="status"><strong>{t(result?'Correct!':'Keep learning!')}</strong><p>{q.answer}{q.reading&&q.reading!==q.answer?'（'+q.reading+'）':''}</p><p>{q.explanation}</p>{q.audio&&reveal&&<p>{t('Reading fallback: no listening completion recorded.')}</p>}</div><button className="learn-primary" onClick={advance}>{t(index+1===queue.length?'Finish practice':'Next question')} <ArrowRight size={17}/></button></>}
    </>}{err&&<p role="alert">{t('Could not save device progress.')}</p>}
  </section>;
}
function Scoped({owner,pair,onBack}:{owner:string;pair:DailyPair;onBack:()=>void}){
  const {t}=useInterfaceLanguage();
  const [level,setLevel]=useState<'N5'|'N4'>('N5'),[selected,setSelected]=useState<JapaneseLesson|null>(null),[kana,setKana]=useState<string|null>(null),[items,setItems]=useState<Question[]|null>(null),[furigana,setFurigana]=useState(true);
  const progress=readCourseProgress(owner,'japanese-foundations');
  const currentKana=japaneseKana.find(k=>k.id===kana);
  useEffect(()=>{document.querySelector("main")?.scrollTo(0,0);},[selected?.id,kana,items,level]);
  const back=()=>{setItems(null);};
  if(items)return <Session owner={owner} pair={pair} items={items} onBack={back}/>;
  if(selected)return <section className="screen course-practice"><button className="course-back" onClick={()=>setSelected(null)}><ArrowLeft size={18}/> {t('Back to lessons')}</button>
    <h1>{t(selected.title)}</h1><p className="learn-kicker">{selected.level} · {t('Grammar')}</p><article className="course-lesson-card"><h2>{selected.pattern}</h2><p>{selected.note}</p>{japaneseTeachingExamples(selected).map((ex,i)=><div key={i}><p lang="ja">{ex[0]}</p>{furigana&&ex[1]!==ex[0]&&<p lang="ja" className="learn-muted" style={{fontSize:".875rem"}}>{ex[1]}</p>}<p>{ex[2]}</p><Speak text={ex[0]}/></div>)}</article>
    <button className="course-secondary" aria-pressed={furigana} onClick={()=>setFurigana(v=>!v)}>{t(furigana?'Hide readings':'Show readings')}</button>
    <h2>{t('Vocabulary & kanji')}</h2>{selected.words.map(([word,reading,meaning])=><article className="course-lesson-card" key={word}><strong lang="ja"><ruby>{word}{furigana&&word!==reading&&<rt>{reading}</rt>}</ruby></strong><p>{meaning}</p><Speak text={word}/></article>)}
    <button className="learn-primary" onClick={()=>setItems(questions(selected))}>{t('Start practice')} <ArrowRight size={17}/></button>{questions(selected).some(q=>progress[q.id]?.correct===false)&&<button className="course-secondary" onClick={()=>setItems(questions(selected).filter(q=>progress[q.id]?.correct===false))}>{t('Review mistakes')}</button>}</section>;
  if(currentKana)return <section className="screen course-practice"><button className="course-back" onClick={()=>setKana(null)}><ArrowLeft size={18}/> {t('Back to lessons')}</button><h1>{t(currentKana.title)}</h1><p>{t('Learn the basic syllables. Say each one aloud, then practise a row.')}</p>{currentKana.rows.map((row,r)=><article key={r} className="course-lesson-card"><div className="kana-sound-row">{Array.from(row,(symbol,i)=><Speak key={symbol} text={symbol.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))} kana={{symbol,reading:kanaReadings[r][i]}}/>)}</div><button className="course-secondary" onClick={()=>setItems(Array.from(row,(symbol,i)=>({id:'jp-'+currentKana.id+'-'+r+'-'+i,prompt:symbol,answer:kanaReadings[r][i],options:shuffleAnswers([kanaReadings[r][i],...kanaReadings.flat().filter(x=>x!==kanaReadings[r][i]).slice((r+1)*2,(r+1)*2+3)]),explanation:symbol+' = '+kanaReadings[r][i]})))}>{t('Practise row')}</button></article>)}</section>;
  const lessons=japaneseLessons.filter(l=>l.level===level);
  return <section className="screen course-practice"><button className="course-back" onClick={onBack}><ArrowLeft size={18}/> {t('Back to courses')}</button><h1>{t('Japanese foundations')}</h1><p>{t('Original beginner lessons aligned with the broad progression of GENKI. Independent supplement, not a textbook replacement or JLPT certification.')}</p><div className="course-filters">{(['N5','N4'] as const).map(l=><button key={l} aria-pressed={l===level} onClick={()=>setLevel(l)}>{l}</button>)}</div>{level==='N5'&&japaneseKana.map(k=><article key={k.id} className="course-lesson-card"><h2>{t(k.title)}</h2><p>{t('{completed}/46 basic sounds',{completed:japaneseKanaIds(k.id).filter(id=>progress[id]?.correct).length})}</p><button className="learn-primary" onClick={()=>setKana(k.id)}>{t('Study kana')}</button></article>)}{lessons.map(l=>{const ids=japaneseLessonIds(l);return <article className="course-lesson-card" key={l.id}><h2>{t(l.title)}</h2><p>{l.pattern}</p><progress className="learn-progress" aria-label={t(l.title)} max={ids.length} value={ids.filter(id=>progress[id]?.correct).length}/><button className="learn-primary" onClick={()=>setSelected(l)}>{t('Start lesson')}<ArrowRight size={17}/></button></article>})}<p>{t('Progress is stored for your account on this device.')}</p></section>;
}
export function JapaneseCourseScreen(props:{pair:DailyPair;onBack:()=>void}){
 const owner=getStoredUser()?.id;
 const {t}=useInterfaceLanguage();
 if(!owner||props.pair.native!=='en'||props.pair.target!=='ja')return <section className="screen"><p>{t('Course unavailable for your learning languages.')}</p><button onClick={props.onBack}>{t('Back to courses')}</button></section>;
 return <Scoped key={owner} owner={owner} {...props}/>;
}
