import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,BookOpen,Check,ChevronLeft,ChevronRight,Layers,Pause,Search,Volume2,X} from 'lucide-react';
import {everydayVocabularyDecks,everydayMeaningChoices,type EverydayDeck,type EverydayWord} from '../content/everydayVocabularyDecks';
import audioIndex from '../content/englishCoursePronunciationExtraIndex.json';
import {supportsEnglishCourses} from '../content/courseCatalog';
import type {DailyPair} from '../content/dailyPhrases';
import {getStoredUser} from '../services/auth';
import {courseSnapshot,orderedCourseQuestions,readCourseProgress,recordCourseAnswer,recordDailyAnswer,vocabularyReviewDue,type CourseProgress} from '../services/learningProgress';
import {useInterfaceLanguage} from '../services/interfaceLanguage';
import {savePhraseCard} from '../services/phraseCards';
import './learning-design.css';
import './everyday-vocabulary.css';

type Props={pair:DailyPair;onBack:()=>void};
type PracticeSession={deck:EverydayDeck;queue:EverydayWord[];index:number;correct:number;missed:EverydayWord[];done:boolean};
const audioManifest:Record<string,string>=audioIndex.en;

function WordAudio({text}:{text:string}){
 const {t,language}=useInterfaceLanguage();
 const audio=useRef<HTMLAudioElement>(null);
 const [state,setState]=useState<'idle'|'loading'|'playing'|'error'>('idle');
 const clip=audioManifest[text.normalize('NFC').trim()];
 useEffect(()=>{const media=audio.current;return()=>media?.pause();},[]);
 async function play(){
  const media=audio.current;if(!media)return;
  if(state==='playing'){media.pause();setState('idle');return;}
  if(state==='error')media.load();
  if(media.ended)media.currentTime=0;
  setState('loading');try{await media.play();if(audio.current===media)setState('playing');}catch{if(audio.current===media)setState('error');}
 }
 if(!clip)return <span className="learn-muted everyday-audio-status">{language==='ja'?'音声は利用できません':'Audio unavailable'}</span>;
 return <div className="course-word-audio">
  <audio ref={audio} preload="none" src={`/assets/course-pronunciation-v3-extra/en/${clip}`} onEnded={()=>setState('idle')} onError={()=>setState('error')} onPause={()=>setState(s=>s==='playing'?'idle':s)}/>
  <button type="button" className="course-listen" disabled={state==='loading'} aria-label={t(state==='playing'?'Pause audio':'Listen')} onClick={()=>void play()}>{state==='playing'?<Pause size={21}/>:<Volume2 size={22}/>}</button>
  <a className="course-audio-credit" href="/assets/pronunciation-credits-v3.txt" target="_blank" rel="noreferrer">Kokoro · {t('Audio credits')}</a>
  {state==='error'&&<p role="status" className="learn-muted">{t('Could not play audio. Try again.')}</p>}
 </div>;
}
function WordExplanation({word}:{word:EverydayWord}){
 const {language}=useInterfaceLanguage();
 return <div className="everyday-explanation">
  <div className="everyday-example"><span className="learn-kicker">{language==='ja'?'例文':'Example in context'}</span><p lang="en">{word.example}</p><p lang="ja" className="learn-muted">{word.exampleJa}</p></div>
  <div className="everyday-usage"><span className="learn-kicker">{language==='ja'?'使い方のポイント':'Usage note (Japanese)'}</span><p lang="ja">{word.tip}</p></div>
 </div>;
}

function ScopedDecks({owner,pair,onBack}:Props&{owner:string}){
 const {language,t}=useInterfaceLanguage();
 const local=(en:string,ja:string)=>language==='ja'?ja:en;
 const [progress,setProgress]=useState<CourseProgress>(()=>readCourseProgress(owner,'everyday-vocabulary'));
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState<'all'|'review'|'new'>('all');
 const [study,setStudy]=useState<{deck:EverydayDeck;index:number}|null>(null);
 const [practice,setPractice]=useState<PracticeSession|null>(null);
 const [answer,setAnswer]=useState<string|null>(null);
 const [options,setOptions]=useState<string[]>([]);
 const [notice,setNotice]=useState(false);
 const [saved,setSaved]=useState<Record<string,'saving'|'saved'|'existing'|'error'>>({});
 const lock=useRef(false),nextLock=useRef(false),saveLock=useRef<Set<string>>(new Set());
 const screen=useRef<HTMLElement>(null);
 const title=(deck:EverydayDeck)=>local(deck.title,deck.titleJa);
 const deck=study?.deck??practice?.deck;
 const word=study?.deck.items[study.index]??practice?.queue[practice.index];
 const recommend=courseSnapshot(owner,pair,'everyday-vocabulary');
 const dueCount=(d:EverydayDeck)=>d.items.filter(item=>vocabularyReviewDue(progress,item.id)).length;
 const weakCount=(d:EverydayDeck)=>d.items.filter(item=>progress[item.id]?.correct===false).length;
 const studiedCount=(d:EverydayDeck)=>d.items.filter(item=>progress[item.id]?.correct).length;
 const visible=everydayVocabularyDecks.filter(d=>{
  if(filter==='review'&&!dueCount(d))return false;
  if(filter==='new'&&d.items.some(item=>progress[item.id]))return false;
  const needle=query.normalize('NFKC').toLowerCase().trim();
  return !needle||[d.title,d.titleJa,...d.items.flatMap(w=>[w.word,w.meaning])].some(v=>v.normalize('NFKC').toLowerCase().includes(needle));
 });
 function resetQuestion(d:EverydayDeck,q:EverydayWord){
  lock.current=false;nextLock.current=false;setAnswer(null);
  setOptions(everydayMeaningChoices(d,q));
 }
 function openStudy(d:EverydayDeck){setPractice(null);setStudy({deck:d,index:0});setNotice(false);}
 function openPractice(d:EverydayDeck,mode:'all'|'due'|'weak'='all'){
  if(getStoredUser()?.id!==owner)return;
  const queue=orderedCourseQuestions(d.items,progress,mode==='weak').filter(w=>mode!=='due'||vocabularyReviewDue(progress,w.id));if(!queue.length)return;
  setStudy(null);setNotice(false);resetQuestion(d,queue[0]);setPractice({deck:d,queue,index:0,correct:0,missed:[],done:false});
 }
 function choose(option:string){
  if(!practice||!word||lock.current||getStoredUser()?.id!==owner)return;
  lock.current=true;const correct=option===word.meaning;setAnswer(option);
  try{setProgress(recordCourseAnswer(owner,'everyday-vocabulary',word.id,correct));if(!recordDailyAnswer(owner,pair,`everyday-vocabulary:${word.id}`))setNotice(true);}catch{setNotice(true);}
  setPractice(s=>s?{...s,correct:s.correct+(correct?1:0),missed:correct?s.missed:[...s.missed,word]}:s);
 }
 function next(){
  if(!practice||!lock.current||nextLock.current||answer===null||getStoredUser()?.id!==owner)return;
  nextLock.current=true;
  if(practice.index===practice.queue.length-1){setPractice({...practice,done:true});return;}
  const index=practice.index+1;resetQuestion(practice.deck,practice.queue[index]);setPractice({...practice,index});
 }
 function repeat(){
  if(!practice||!practice.missed.length)return;
  const queue=practice.missed;resetQuestion(practice.deck,queue[0]);setPractice({...practice,queue,index:0,correct:0,missed:[],done:false});
 }
 function leave(){if(study||practice){setStudy(null);setPractice(null);setAnswer(null);setNotice(false);}else onBack();}
 async function save(item:EverydayWord){
  if(getStoredUser()?.id!==owner||saveLock.current.has(item.id)||['saved','existing'].includes(saved[item.id]))return;
  saveLock.current.add(item.id);setSaved(s=>({...s,[item.id]:'saving'}));
  try{
   const result=await savePhraseCard({id:item.id,en:item.word,ja:item.meaning,example:item.example,exampleJa:item.exampleJa,tip:item.tip});
   if(getStoredUser()?.id===owner)setSaved(s=>({...s,[item.id]:result}));
  }catch{if(getStoredUser()?.id===owner)setSaved(s=>({...s,[item.id]:'error'}));}finally{saveLock.current.delete(item.id);}
 }
 const saveButton=(item:EverydayWord)=><><button type="button" className="course-secondary everyday-save" onClick={()=>void save(item)} disabled={['saving','saved','existing'].includes(saved[item.id])}>{t(saved[item.id]==='saving'?'Saving…':saved[item.id]==='saved'||saved[item.id]==='existing'?'✓ Saved to My Cards':'+ Save to My Cards')}</button>{saved[item.id]==='error'&&<p role="alert" className="learn-muted">{t('Could not save your card. Check your connection and try again.')}</p>}</>;
 useEffect(()=>{const main=screen.current?.closest('main');if(main)main.scrollTop=0;},[deck?.id,study?.index,practice?.index,practice?.done]);
 return <section ref={screen} className="screen course-practice everyday-vocab">
  <button type="button" className="course-back" onClick={leave}><ArrowLeft size={18}/>{deck?local('Back to vocabulary decks','単語帳に戻る'):t('Back to courses')}</button>
  {!deck?<><header className="course-intro"><span className="home-card-icon"><Layers size={24}/></span><div className="course-intro-copy"><span className="learn-kicker">{local('Everyday English','日常英語')}</span><h1>{local('Vocabulary decks','単語帳')}</h1><p className="learn-muted">{local('18 ready-made decks · 216 words & phrases','18のテーマ・216の単語とフレーズ')}</p></div></header>
   <p className="learn-muted">{local('Choose a theme. Learn how each word is used, then practise it. Words are added to My Cards only when you choose Save.','好きなテーマを選び、例文と使い方を確認してから練習しよう。マイカードには保存を選んだ単語だけが追加されます。')}</p>
   <section className="course-lesson-card" aria-label={local('Overall vocabulary progress','単語帳の学習状況')}><strong>{t('{completed}/{total} words correct on latest attempt',{completed:recommend.completed,total:recommend.total})}</strong><progress className="learn-progress" max={recommend.total} value={recommend.completed}/>{!!recommend.due&&<span className="course-tag due-tag">{t('{count} course words due',{count:recommend.due})}</span>}</section>
   <label className="everyday-search"><Search size={18}/><input aria-label={local('Search decks or words','テーマ・単語を検索')} placeholder={local('Search decks or words','テーマ・単語を検索')} value={query} onChange={e=>setQuery(e.currentTarget.value)}/></label>
   <div className="course-filters" role="group" aria-label={local('Filter decks','単語帳の絞り込み')}>{(['all','review','new'] as const).map(f=><button type="button" key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{local(f==='all'?'All decks':f==='review'?'Due for review':'Not started',f==='all'?'すべて':f==='review'?'復習する': '未学習')}</button>)}</div>
   <div className="everyday-deck-grid">{visible.map(d=><article className="course-lesson-card everyday-deck" key={d.id}>
    <div className="everyday-deck-title"><span className="everyday-deck-icon"><BookOpen size={19}/></span><div><h2>{title(d)}</h2><p className="learn-muted">{d.level} · {t('{count} words',{count:d.items.length})}</p></div></div>
    <div className="everyday-sample"><strong lang="en">{d.items[0].word}</strong><span lang="ja">{d.items[0].meaning}</span><small lang="ja">{d.items[0].tip}</small></div>
    <progress className="learn-progress" max={d.items.length} value={studiedCount(d)} aria-label={title(d)}/>
    <div className="everyday-deck-status"><span className="learn-muted">{studiedCount(d)}/{d.items.length} {local('correct','正解')}</span>{recommend.nextTitle===d.title&&<span className="course-tag">{local('Recommended','おすすめ')}</span>}</div>
    <div className="everyday-deck-actions"><button type="button" className="learn-primary" onClick={()=>openStudy(d)}>{local('Study words','単語と解説')} <ChevronRight size={16}/></button><button type="button" className="course-secondary" onClick={()=>openPractice(d)}>{local('Practice','練習')}<ArrowRight size={15}/></button></div>
    {!!dueCount(d)&&<button type="button" className="course-secondary" onClick={()=>openPractice(d,'due')}>{local('Review due words','復習する')} ({dueCount(d)})</button>}
    {!!weakCount(d)&&<button type="button" className="course-secondary" onClick={()=>openPractice(d,'weak')}>{t('Review mistakes')} ({weakCount(d)})</button>}
   </article>)}</div>
   {!visible.length&&<p role="status" className="learn-muted">{local('No matching decks.','該当する単語帳がありません。')}</p>}
   <p className="learn-muted">{t('Course progress is saved for your account on this device.')}</p>
  </>:study&&word?<><header className="everyday-session-title"><span className="learn-kicker">{title(study.deck)}</span><strong>{study.index+1}/{study.deck.items.length}</strong></header>
   <section className="course-question-panel everyday-word-card"><div className="course-word-row"><h2 lang="en">{word.word}</h2><WordAudio key={word.id} text={word.word}/></div><p lang="ja" className="everyday-meaning">{word.meaning}</p><WordExplanation word={word}/></section>
   <div className="everyday-step-actions"><button type="button" className="course-secondary" disabled={study.index===0} onClick={()=>setStudy({...study,index:study.index-1})}><ChevronLeft size={18}/>{local('Previous','前の単語')}</button>{study.index+1<study.deck.items.length?<button type="button" className="learn-primary" onClick={()=>setStudy({...study,index:study.index+1})}>{local('Next word','次の単語')}<ChevronRight size={18}/></button>:<button type="button" className="learn-primary" onClick={()=>openPractice(study.deck)}>{local('Practise this deck','この単語帳を練習')}<ArrowRight size={18}/></button>}</div>
   {saveButton(word)}
   <button type="button" className="course-secondary" onClick={()=>openPractice(study.deck)}>{local('Start practice','練習を始める')}<ArrowRight size={16}/></button>
   <details className="course-lesson-card everyday-word-list"><summary>{local('All words in this deck','収録単語一覧')}</summary>{study.deck.items.map((item,index)=><button type="button" key={item.id} onClick={()=>setStudy({...study,index})}><span lang="en">{item.word}</span><span lang="ja">{item.meaning}</span></button>)}</details>
  </>:practice?.done?<section className="course-summary" aria-label={t('Session complete')}><span className="learn-kicker">{title(practice.deck)}</span><h1>{t('Nice work!')}</h1><div className="course-summary-score">{practice.correct}/{practice.queue.length}</div><p>{local('Correct in this practice session','今回の練習で正解した問題')}</p>{practice.missed.length>0?<><div className="course-summary-mistakes">{practice.missed.map(item=><p key={item.id}><strong lang="en">{item.word}</strong><br/><span lang="ja">{item.meaning}</span></p>)}</div><button type="button" className="learn-primary" onClick={repeat}>{t('Review mistakes')}<ArrowRight size={17}/></button></>:<p>{t('No mistakes left in this lesson.')}</p>}<button type="button" className="course-secondary" onClick={()=>openStudy(practice.deck)}>{local('Review explanations','解説を確認する')}</button><button type="button" className="course-secondary" onClick={leave}>{local('Choose another deck','別の単語帳を選ぶ')}</button></section>
  :practice&&word&&<>
   <div className="course-question-progress"><progress aria-label={t('Session progress')} className="learn-progress" max={practice.queue.length} value={practice.index+(answer!==null?1:0)}/><span>{practice.index+1}/{practice.queue.length}</span></div>
   <section className="course-question-panel everyday-word-card"><span className="learn-kicker">{title(practice.deck)} · {local('Choose the meaning in this context.','例文での意味を選ぼう。')}</span><div className="course-word-row"><h2 lang="en">{word.word}</h2><WordAudio key={word.id} text={word.word}/></div><p lang="en">{word.example}</p></section>
   <div className="course-answers" role="group" aria-label={t('Options')}>{options.map((option,i)=>{const correct=answer!==null&&option===word.meaning,incorrect=answer!==null&&option===answer&&option!==word.meaning;return <button key={option} type="button" disabled={answer!==null} className={`course-answer ${correct?'correct':incorrect?'incorrect':''}`} onClick={()=>choose(option)}><span className="course-answer-letter" aria-hidden="true">{String.fromCharCode(65+i)}</span><span className="course-answer-label" lang="ja">{option}</span>{correct?<Check size={18} aria-label={t('Correct answer')}/>:incorrect?<X size={18} aria-label={t('Your answer')}/>:null}</button>;})}</div>
   {answer===null?<button type="button" className="course-secondary" onClick={()=>choose('')}>{t('I don’t know')}</button>:<><div role="status" className={`course-feedback ${answer===word.meaning?'':'incorrect'}`}><strong>{t(answer===word.meaning?'Correct!':'Keep learning!')}</strong>{answer!==word.meaning&&<p>{t('Correct answer')}: <span lang="ja">{word.meaning}</span></p>}<WordExplanation word={word}/></div><button type="button" className="learn-primary" onClick={next}>{t(practice.index+1===practice.queue.length?'Finish practice':'Next question')}<ArrowRight size={17}/></button>{saveButton(word)}</>}
  </>}
  {notice&&<p role="alert" className="learn-muted">{t('Could not save progress on this device.')}</p>}
 </section>;
}
export function EverydayVocabularyScreen({pair,onBack}:Props){
 const owner=getStoredUser()?.id;
 const {t}=useInterfaceLanguage();
 if(!owner||!supportsEnglishCourses(pair))return <section className="screen course-practice"><button type="button" className="course-back" onClick={onBack}><ArrowLeft size={18}/>{t('Back to courses')}</button><p>{t('Course unavailable for your learning languages.')}</p></section>;
 return <ScopedDecks key={owner} owner={owner} pair={pair} onBack={onBack}/>;
}
