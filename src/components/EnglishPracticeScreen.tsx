import {useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,BookOpen,Check,RotateCcw} from 'lucide-react';
import {englishPacks,type Phrase,type PhrasePack} from '../content/englishPhrases';
import {choices,mastery,prioritize,progressKey,readProgress,updateProgress,type Direction} from '../services/phrasePractice';
import {getStoredUser} from '../services/auth';
import {AudioControls} from './AudioControls';
import {savePhraseCard} from '../services/phraseCards';
import './english-practice.css';
type Session={pack:PhrasePack;queue:Phrase[];index:number;phase:'first'|'retry';correct:number;missed:Phrase[];remaining:Phrase[];done:boolean};
export function EnglishPracticeScreen({onBack}:{onBack:()=>void}){
 const owner=getStoredUser()?.id;const [direction,setDirection]=useState<Direction>('recognize');const [session,setSession]=useState<Session|null>(null);const [selected,setSelected]=useState<string|null>(null);const [options,setOptions]=useState<string[]>([]);const [notice,setNotice]=useState('');const [revision,setRevision]=useState(0);const [saved,setSaved]=useState<Record<string,'saving'|'saved'|'existing'|'error'>>({});const answerLock=useRef(false);const nextLock=useRef(false);
 const progress=owner?readProgress(owner,direction):{};
 const phrase=session?.queue[session.index];const answer=phrase&&(direction==='recognize'?phrase.ja:phrase.en);
 function start(pack:PhrasePack,weakOnly=false){if(!owner)return;const currentProgress=readProgress(owner,direction);const ordered=prioritize(pack.phrases,currentProgress);const queue=weakOnly?ordered.filter(p=>mastery(currentProgress,p.id)===1):ordered;if(!queue.length)return;setNotice('');setSession({pack,queue,index:0,phase:'first',correct:0,missed:[],remaining:[],done:false});setSelected(null);setOptions(choices(queue[0],pack.phrases,direction));answerLock.current=false;nextLock.current=false;}
 function select(value:string){if(answerLock.current||!session||!phrase||!owner||getStoredUser()?.id!==owner)return;answerLock.current=true;nextLock.current=false;setSelected(value);const isCorrect=value===answer;const isFirst=session.phase==='first';
  if(isFirst){try{localStorage.setItem(progressKey(owner,direction),JSON.stringify(updateProgress(readProgress(owner,direction),phrase.id,isCorrect)));setRevision(r=>r+1);}catch{setNotice('学習結果を端末に保存できませんでした。');}}
  setSession(s=>s?{...s,correct:s.correct+(isFirst&&isCorrect?1:0),missed:isFirst&&!isCorrect?[...s.missed,phrase]:s.missed,remaining:!isFirst&&!isCorrect?[...s.remaining,phrase]:s.remaining}:s);
 }
 async function savePhrase(){if(!phrase||saved[phrase.id]==='saving'||saved[phrase.id]==='saved'||saved[phrase.id]==='existing')return;const id=phrase.id;setSaved(v=>({...v,[id]:'saving'}));try{const result=await savePhraseCard(phrase);setSaved(v=>({...v,[id]:result}));}catch{setSaved(v=>({...v,[id]:'error'}));}}
 function next(){if(!session||!answerLock.current||nextLock.current)return;nextLock.current=true;const i=session.index+1;if(i<session.queue.length){setSession({...session,index:i});setOptions(choices(session.queue[i],session.pack.phrases,direction));}
  else if(session.phase==='first'&&session.missed.length){setSession({...session,queue:session.missed,index:0,phase:'retry'});setOptions(choices(session.missed[0],session.pack.phrases,direction));}
  else{setSession({...session,done:true});}setSelected(null);answerLock.current=false;
 }
 if(!owner)return <div className="screen"><p>ログインして学習を始めましょう。</p></div>;
 const back=()=>{if(session){setSession(null);setSelected(null);return;}onBack();};
 return <div className={`screen english-study ${session&&!session.done?"english-study-session":""}`} lang="ja" data-revision={revision}>
  <button type="button" className="english-back" onClick={back}><ArrowLeft size={18}/>{session?'教材に戻る':'ホームに戻る'}</button>
  {!session?<>
   <div className="english-kicker"><BookOpen size={16}/> ENGLISH / 日本語</div><h1>今日の英語</h1><p className="text-secondary">10フレーズずつ、実際に使える英語を身につけよう。</p>
   <div className="english-segment" aria-label="学習モード"><button type="button" aria-pressed={direction==='recognize'} onClick={()=>setDirection('recognize')}>英語 → 日本語</button><button type="button" aria-pressed={direction==='recall'} onClick={()=>setDirection('recall')}>日本語 → 英語</button></div>
   <p className="english-muted">{direction==='recognize'?'英語を見て意味を思い出そう。':'日本語を見て英語の表現を選ぼう。'}</p>
   {englishPacks.map(pack=>{const weak=pack.phrases.filter(p=>mastery(progress,p.id)===1).length;const got=pack.phrases.filter(p=>mastery(progress,p.id)===3).length;return <article className="english-pack" key={pack.id}><div className="english-pack-top"><span className="english-level">{pack.level} 目安</span><span className="english-muted">{got}/{pack.phrases.length} 連続正解3回以上</span></div><h2>{pack.title}</h2><p>{pack.subtitle}</p><div className="english-pack-actions"><button type="button" className="btn btn-primary" onClick={()=>start(pack)}>10問スタート <ArrowRight size={17}/></button>{weak>0&&<button type="button" className="btn btn-secondary" onClick={()=>start(pack,true)}>苦手を復習 ({weak})</button>}</div></article>;})}
   <p className="english-muted">学習結果はこの端末のアカウントに保存されます。通信不要・AI使用なし。</p>
  </>:session.done?<section className="english-pack english-result"><div className="english-result-icon"><Check size={30}/></div><h1>おつかれさま！</h1><p>最初の挑戦で {session.correct}/{session.correct+session.missed.length} 問 正解</p><p>{session.remaining.length?`まだ復習したい表現が ${session.remaining.length} 個あります。`:'間違えた表現も振り返りました。'}</p>{session.missed.length>0&&<div className="english-mistakes"><h2>もう一度見ておこう</h2>{session.missed.map(p=><div key={p.id}><strong lang="en">{p.en}</strong><p>{p.ja}</p></div>)}</div>}<button type="button" className="btn btn-primary btn-full" onClick={()=>setSession(null)}>教材を選ぶ</button><button type="button" className="btn btn-secondary btn-full" onClick={()=>start(session.pack)}><RotateCcw size={16}/> もう一度</button></section>:phrase&&<>
   <div className="english-question-top"><span>{session.phase==='first'?'問題':'もう一度'} {session.index+1}/{session.queue.length}</span><span>{session.pack.level} · {session.pack.title}</span></div><progress className="english-progress" value={session.index+(selected!==null?1:0)} max={session.queue.length}/>
   {selected===null&&<><section className="english-prompt"><p className="english-muted">{direction==='recognize'?'日本語の意味を選ぼう':'英語の表現を選ぼう'}</p><h2 lang={direction==='recognize'?'en':'ja'}>{direction==='recognize'?phrase.en:phrase.ja}</h2>{direction==='recognize'&&<AudioControls key={phrase.id} text={phrase.en} lang="en" showPractice={false} allowCloud={false}/>}</section>
   <div className="english-options" aria-label="選択肢">{options.map(o=><button type="button" lang={direction==='recognize'?'ja':'en'} key={o} className={`english-option ${selected!==null&&o===answer?'correct':''} ${selected===o&&o!==answer?'incorrect':''}`} disabled={selected!==null} onClick={()=>select(o)}>{o}{selected!==null&&o===answer&&<Check size={18}/>}</button>)}</div></>}
   {selected===null?<button type="button" className="btn btn-subtle btn-full" onClick={()=>select('__unknown__')}>わからない</button>:<section className="english-feedback" role="status"><strong>{selected===answer?'正解！':'次は覚えよう！'}</strong>{selected!==answer&&selected!=="__unknown__"&&<p className="english-muted">あなたの回答：{selected}</p>}<h2 lang="en">{phrase.en}</h2><p>{phrase.ja}</p><AudioControls key={`feedback-${phrase.id}`} text={phrase.en} lang="en" showPractice={false} allowCloud={false}/><p className="english-muted">{phrase.tip}</p><div className="english-example"><p lang="en">{phrase.example}</p><p>{phrase.exampleJa}</p></div><button type="button" className="btn btn-subtle btn-full english-save" onClick={savePhrase} disabled={['saved','existing','saving'].includes(saved[phrase.id])}>{saved[phrase.id]==='saving'?'保存中…':saved[phrase.id]==='saved'||saved[phrase.id]==='existing'?'✓ マイカードに保存済み':'＋ マイカードに保存'}</button>{saved[phrase.id]==='error'&&<p role="alert" className="english-muted">カードを保存できませんでした。通信を確認してもう一度お試しください。</p>}<button type="button" className="btn btn-primary btn-full" onClick={next}>次へ <ArrowRight size={16}/></button></section>}
  </>}
  {notice&&<p role="alert" className="english-muted">{notice}</p>}
 </div>;
}
