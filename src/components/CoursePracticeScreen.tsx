import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,Pause,Volume2,X} from 'lucide-react';
import {coursesFor,readingLessons,supportsEnglishCourses,workVocabulary,type ExtraCourseId,type VocabularyItem} from '../content/courseCatalog';
import type {DailyPair} from '../content/dailyPhrases';
import {getStoredUser} from '../services/auth';
import {courseSnapshot,orderedCourseQuestions,readCourseProgress,recordCourseAnswer,recordDailyAnswer,shuffleAnswers,vocabularyReviewDue,type CourseProgress} from '../services/learningProgress';
import {useInterfaceLanguage} from '../services/interfaceLanguage';
import {savePhraseCard} from '../services/phraseCards';
import {CourseCover} from './CourseCover';
import {CourseProgressLabel,CourseTotal} from './CourseLibrary';
import './learning-design.css';

type Question={id:string;prompt:string;options:readonly string[];answer:string;explanation:string;explanationJa:string;vocab?:VocabularyItem};
type Lesson={id:string;title:string;titleJa:string;passage?:string;passageJa?:string;skill?:'reading'|'grammar';items:Question[]};
type PracticeCourseId=Extract<ExtraCourseId,'work-vocabulary'|'reading'>;
const lessonsFor=(course:PracticeCourseId):Lesson[]=>course==='work-vocabulary'?workVocabulary.map(l=>({id:l.id,title:l.title,titleJa:l.titleJa,items:l.items.map(w=>({id:w.id,prompt:w.word,options:w.options,answer:w.meaning,explanation:w.example,explanationJa:w.exampleJa,vocab:w}))})):readingLessons.map(l=>({id:l.id,title:l.title,titleJa:l.titleJa,passage:l.passage,passageJa:l.passageJa,skill:l.skill??'reading',items:l.questions.map(q=>({id:q.id,prompt:q.question,options:q.options,answer:q.answer,explanation:q.explanation,explanationJa:q.explanationJa}))}));

/** First-party, pre-generated Kokoro Bella learning audio. Never invokes a device/paid fallback. */
function CourseWordAudio({word}: {word:VocabularyItem}) {
  const {t}=useInterfaceLanguage();
  const audio=useRef<HTMLAudioElement>(null);
  const [state,setState]=useState<'idle'|'loading'|'playing'|'error'>('idle');
  useEffect(()=>{const media=audio.current;return()=>media?.pause();},[]);
  const play=async()=>{
    const media=audio.current;if(!media)return;
    if(state==='playing'){media.pause();setState('idle');return;}
    setState('loading');
    try{if(media.ended)media.currentTime=0;await media.play();setState('playing');}catch{setState('error');}
  };
  return <div className="course-word-audio">
    <audio ref={audio} preload="none" src={`/assets/course-pronunciation-v1/${word.id}.mp3`} onEnded={()=>setState('idle')} onError={()=>setState('error')} onPause={()=>setState(s=>s==='playing'?'idle':s)}/>
    <button className="course-listen" type="button" disabled={state==='loading'} aria-label={t(state==='playing'?'Pause audio':'Listen')} onClick={()=>void play()}>{state==='playing'?<Pause size={21}/>:<Volume2 size={22}/>}</button>
    <a className="course-audio-credit" href="/assets/pronunciation-credits-v3.txt" target="_blank" rel="noreferrer">Kokoro · {t('Audio credits')}</a>
    {state==='error'&&<p role="status" className="learn-muted">{t('Could not play audio. Try again.')}</p>}
  </div>;
}

function ScopedCoursePractice({kind,pair,owner,onBack}:{kind:PracticeCourseId;pair:DailyPair;owner:string;onBack:()=>void}) {
  const {t,language}=useInterfaceLanguage();
  const course=coursesFor(pair).find(c=>c.id===kind)!;
  const lessons=lessonsFor(kind);
  const [progress,setProgress]=useState<CourseProgress>(()=>readCourseProgress(owner,kind));
  const [session,setSession]=useState<{lesson:Lesson;queue:Question[];index:number;correct:number;missed:Question[];done:boolean}|null>(null);
  const [answer,setAnswer]=useState<string|null>(null);
  const [options,setOptions]=useState<string[]>([]);
  const [notice,setNotice]=useState('');
  const [skillFilter,setSkillFilter]=useState<'all'|'reading'|'grammar'>('all');
  const [saved,setSaved]=useState<Record<string,'saving'|'saved'|'existing'|'error'>>({});
  const answerLock=useRef(false),nextLock=useRef(false);
  const screenRef=useRef<HTMLElement>(null);
  const q=session?.queue[session.index];
  const localizedTitle=(lesson:Lesson)=>language==='ja'?lesson.titleJa:lesson.title;
  const cardProgress=courseSnapshot(owner,pair,kind);
  function resetQuestion(question:Question) {
    answerLock.current=false;nextLock.current=false;
    setAnswer(null);setOptions(shuffleAnswers(question.options));
  }
  function start(lesson:Lesson,mode:'all'|'weak'|'due'='all') {
    if(getStoredUser()?.id!==owner)return;
    const queue=mode==='due'?orderedCourseQuestions(lesson.items,progress).filter(q=>vocabularyReviewDue(progress,q.id)):orderedCourseQuestions(lesson.items,progress,mode==='weak');
    if(!queue.length)return;
    resetQuestion(queue[0]);setNotice('');setSession({lesson,queue,index:0,correct:0,missed:[],done:false});
  }
  function select(value:string) {
    if(!session||!q||getStoredUser()?.id!==owner||answerLock.current)return;
    answerLock.current=true;
    const correct=value===q.answer;
    setAnswer(value);
    try {
      setProgress(recordCourseAnswer(owner,kind,q.id,correct));
      if(!recordDailyAnswer(owner,pair,`${kind}:${q.id}`))setNotice('Could not save progress on this device.');
    }catch{setNotice('Could not save progress on this device.');}
    setSession(s=>s?{...s,correct:s.correct+(correct?1:0),missed:correct?s.missed:[...s.missed,q]}:s);
  }
  function next() {
    if(!session||answer===null||!answerLock.current||nextLock.current||getStoredUser()?.id!==owner)return;
    nextLock.current=true;
    if(session.index+1>=session.queue.length){setSession({...session,done:true});return;}
    const index=session.index+1;resetQuestion(session.queue[index]);setSession({...session,index});
  }
  async function saveWord() {
    if(!q?.vocab||getStoredUser()?.id!==owner||['saving','saved','existing'].includes(saved[q.id]))return;
    const vocab=q.vocab;
    setSaved(s=>({...s,[vocab.id]:'saving'}));
    try{
      const result=await savePhraseCard({id:vocab.id,en:vocab.word,ja:vocab.meaning,example:vocab.example,exampleJa:vocab.exampleJa,tip:vocab.pronunciation});
      if(getStoredUser()?.id===owner)setSaved(s=>({...s,[vocab.id]:result}));
    }catch{if(getStoredUser()?.id===owner)setSaved(s=>({...s,[vocab.id]:'error'}));}
  }
  function leave() {if(session){setSession(null);setAnswer(null);}else onBack();}
  useEffect(()=>{const main=screenRef.current?.closest('main');if(main)main.scrollTop=0;},[session?.index,session?.done]);

  const alert=notice&&<p role="alert" className="learn-muted">{t(notice)}</p>;
  return <section ref={screenRef} className="screen course-practice">
    <button type="button" className="course-back" onClick={leave}><ArrowLeft size={18}/>{t(session?'Back to lessons':'Back to courses')}</button>
    {!session?<><header className="course-intro"><CourseCover course={course}/><div className="course-intro-copy"><span className="learn-kicker">{t(course.eyebrow)}</span><h1>{t(course.title)}</h1><p className="learn-muted"><CourseTotal course={course}/></p></div></header>
      <p className="learn-muted">{t(course.description)}</p>
      {<p className="learn-muted independent-note">{t('Original independent practice · not official test material.')}</p>}
      <div className="course-lesson-card"><strong><CourseProgressLabel course={course} snapshot={cardProgress}/></strong><progress className="learn-progress" max={Math.max(1,cardProgress.total)} value={cardProgress.completed} aria-label={t(course.title)}/></div>
      <h2>{t('Choose a practice lesson')}</h2>
      {kind==='reading'&&<div className="course-filters" role="group" aria-label={t('Choose a practice lesson')}>{(['all','reading','grammar'] as const).map(skill=><button type="button" key={skill} aria-pressed={skillFilter===skill} onClick={()=>setSkillFilter(skill)}>{t(skill==='all'?'All lessons':skill==='reading'?'Reading practice':'Grammar practice')}</button>)}</div>}
      {lessons.filter(lesson=>kind!=='reading'||skillFilter==='all'||lesson.skill===skillFilter).map(lesson=>{const got=lesson.items.filter(item=>progress[item.id]?.correct).length;const weak=lesson.items.filter(item=>progress[item.id]?.correct===false).length;const due=kind==='work-vocabulary'?lesson.items.filter(item=>vocabularyReviewDue(progress,item.id)).length:0;
        return <article className="course-lesson-card" key={lesson.id}><h2>{localizedTitle(lesson)}</h2>{cardProgress.nextTitle===lesson.title&&<span className="learn-kicker">{t(cardProgress.recommendedReview?'Recommended review':'Recommended lesson')}</span>}<p className="learn-muted">{t(kind==='work-vocabulary'?'{count} words':'{count} questions',{count:lesson.items.length})} · {got}/{lesson.items.length}</p><progress className="learn-progress" aria-label={localizedTitle(lesson)} value={got} max={lesson.items.length}/><button type="button" className="learn-primary" onClick={()=>start(lesson)}>{t('Start lesson')}<ArrowRight size={17}/></button>{kind==='work-vocabulary'&&due>0&&<button className="course-secondary" type="button" onClick={()=>start(lesson,'due')}>{t('Review due vocabulary ({count})',{count:due})}</button>}{kind==='reading'&&weak>0&&<button type="button" className="course-secondary" onClick={()=>start(lesson,'weak')}>{t('Review mistakes')} ({weak})</button>}</article>;
      })}
      {kind==='work-vocabulary'&&<p className="learn-muted">{t('Practised words enter course review automatically. Save a card to add it to My Cards too.')}</p>}<p className="learn-muted">{t('Course progress is saved for your account on this device.')}</p>
    </>:session.done?<section className="course-summary" aria-label={t('Session complete')}>
      <span className="learn-kicker">{localizedTitle(session.lesson)}</span><h1>{t('Nice work!')}</h1>
      <div className="course-summary-score">{session.correct}/{session.queue.length}</div><p>{t('{correct}/{total} correct on your first attempt',{correct:session.correct,total:session.queue.length})}</p>
      {session.missed.length>0?<><p>{t('{count} questions need another try',{count:session.missed.length})}</p><div className="course-summary-mistakes">{session.missed.map(m=><p key={m.id}><strong lang="en">{m.prompt}</strong><br/><span lang={m.vocab?'ja':'en'}>{m.answer}</span></p>)}</div><button className="learn-primary" type="button" onClick={()=>{const queue=session.missed;resetQuestion(queue[0]);setSession({...session,queue,index:0,correct:0,missed:[],done:false});}}>{t('Review mistakes')}<ArrowRight size={17}/></button></>:<p>{t('No mistakes left in this lesson.')}</p>}
      <button className="course-secondary" type="button" onClick={()=>setSession(null)}>{t('Choose a lesson')}</button>
      <button className="course-secondary" type="button" onClick={()=>start(session.lesson)}>{t('Practice again')}</button>
    </section>:q&&<>
      <div className="course-question-progress"><progress aria-label={t('Session progress')} className="learn-progress" max={session.queue.length} value={session.index+(answer!==null?1:0)}/><span>{session.index+1}/{session.queue.length}</span></div>
      <span className="learn-muted">{localizedTitle(session.lesson)}</span>
      <section className={`course-question-panel ${kind==='reading'?'course-reading':''}`}>
        <span className="learn-kicker">{t(kind==='work-vocabulary'?'Choose the Japanese meaning.':session.lesson.skill==='grammar'?'Study the rule and complete the sentence.':'Read the text and choose the best answer.')}</span>
        {session.lesson.passage&&<p className="course-reading-passage" lang="en">{session.lesson.passage}</p>}
        {session.lesson.passageJa&&<details className="grammar-explanation" open key={session.lesson.id}><summary>{t('Grammar explanation (Japanese)')}</summary><p lang="ja">{session.lesson.passageJa}</p></details>}
        <div className="course-word-row"><h2 lang="en">{q.prompt}</h2>{q.vocab&&<CourseWordAudio key={q.id} word={q.vocab}/>}</div>
        {q.vocab&&<p lang="en" className="learn-muted">{q.vocab.pronunciation}</p>}
      </section>
      <div className="course-answers" role="group" aria-label={t('Options')}>{options.map((option,i)=>{
        const correct=answer!==null&&option===q.answer,incorrect=answer!==null&&option===answer&&option!==q.answer;
        return <button key={option} type="button" className={`course-answer ${correct?'correct':incorrect?'incorrect':''}`} onClick={()=>select(option)} disabled={answer!==null}>
          <span className="course-answer-letter" aria-hidden="true">{String.fromCharCode(65+i)}</span><span className="course-answer-label" lang={q.vocab?'ja':'en'}>{option}</span>{correct?<Check size={20} aria-label={t('Correct answer')}/>:incorrect?<X size={20} aria-label={t('Your answer')}/>:null}
        </button>;
      })}</div>
      {answer===null?<button className="course-secondary" type="button" onClick={()=>select('')}>{t('I don’t know')}</button>:<>
        <div role="status" className={`course-feedback ${answer===q.answer?'':'incorrect'}`}>
          <strong>{answer===q.answer?<Check size={18}/>:<X size={18}/>} {t(answer===q.answer?'Correct!':'Keep learning!')}</strong>
          {answer!==q.answer&&<p>{t('Correct answer')}: <span lang={q.vocab?'ja':'en'}>{q.answer}</span></p>}
          <p lang="en">{q.explanation}</p><p lang="ja">{q.explanationJa}</p>
        </div>
        <button type="button" className="learn-primary" onClick={next}>{t(session.index+1===session.queue.length?'Finish practice':'Next question')}<ArrowRight size={17}/></button>
        {q.vocab&&<><button className="course-secondary" type="button" onClick={()=>void saveWord()} disabled={['saving','saved','existing'].includes(saved[q.id])}>{t(saved[q.id]==='saving'?'Saving…':saved[q.id]==='saved'||saved[q.id]==='existing'?'✓ Saved to My Cards':'+ Save to My Cards')}</button>{saved[q.id]==='error'&&<p role="alert" className="learn-muted">{t('Could not save your card. Check your connection and try again.')}</p>}</>}
      </>}
    </>}
    {alert}
  </section>;
}
export function CoursePracticeScreen(props:{kind:PracticeCourseId;pair:DailyPair;onBack:()=>void}) {
  const owner=getStoredUser()?.id;
  const {t}=useInterfaceLanguage();
  if(!owner||!supportsEnglishCourses(props.pair))return <section className="screen course-practice"><button className="course-back" onClick={props.onBack}><ArrowLeft size={18}/>{t('Back to courses')}</button><p>{t('Course unavailable for your learning languages.')}</p></section>;
  return <ScopedCoursePractice key={`${owner}:${props.kind}`} owner={owner} {...props}/>;
}
