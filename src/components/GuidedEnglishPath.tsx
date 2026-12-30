import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Headphones, PencilLine } from 'lucide-react';
import { englishLearningPath, type PathLesson, type PathLevel, type PathPhrase } from '../content/englishLearningPath';
import { choices } from '../services/phrasePractice';
import { completePathSession, matchesRecall, pathProgressKey, readPathProgress, recalledCount, recommendPathLesson, recordPathAnswer, weakPhrases, type PathProgress, type PathSkill } from '../services/englishPathProgress';
import { getStoredUser } from '../services/auth';
import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { AudioControls } from './AudioControls';
import {recordDailyAnswer} from '../services/learningProgress';

type Stage = 'preview' | 'choice' | 'recall' | 'done';
type Answer = { skill: PathSkill; correct: boolean; value: string };
type Session = {
  lesson: PathLesson;
  queue: PathPhrase[];
  review: boolean;
  stage: Stage;
  index: number;
  listeningTotal: number;
  listeningCorrect: number;
  readingTotal: number;
  readingCorrect: number;
  recallTotal: number;
  recallCorrect: number;
  missed: PathPhrase[];
};

function GuidedEnglishPath({ owner, onSessionChange }: { owner: string; onSessionChange: (active: boolean) => void }) {
  const { t } = useInterfaceLanguage();
  const [progress, setProgress] = useState(() => readPathProgress(owner));
  const progressRef = useRef(progress);
  const [session, setSession] = useState<Session | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [options, setOptions] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [audioComplete, setAudioComplete] = useState(false);
  const [textFallback, setTextFallback] = useState(false);
  const [notice, setNotice] = useState('');
  const answerLock = useRef(false);
  const nextLock = useRef(false);
  const phrase = session?.queue[session.index];
  const sessionRef = useRef<HTMLElement>(null);
  const hasAnswer = answer !== null;
  useLayoutEffect(() => {
    const scroll = sessionRef.current?.closest('main');
    if (scroll) scroll.scrollTop = 0;
  }, [session?.stage, session?.index, hasAnswer]);
  useLayoutEffect(() => { nextLock.current = false; }, [session?.stage, session?.index]);

  function persist(update: (value: PathProgress) => PathProgress) {
    if (getStoredUser()?.id !== owner) return;
    const value = update(progressRef.current);
    progressRef.current = value;
    setProgress(value);
    try {
      localStorage.setItem(pathProgressKey(owner), JSON.stringify(value));
      setNotice('');
    } catch { setNotice('Could not save progress on this device.'); }
  }

  function resetQuestion(nextPhrase?: PathPhrase, lesson?: PathLesson) {
    answerLock.current = false;
    setAnswer(null);
    setTyped('');
    setAudioComplete(false);
    setTextFallback(false);
    if (nextPhrase && lesson) setOptions(choices(nextPhrase, lesson.phrases, 'recognize'));
  }

  function start(lesson: PathLesson, review = false) {
    if (getStoredUser()?.id !== owner) return;
    const queue = review ? weakPhrases(progressRef.current, lesson) : lesson.phrases;
    if (!queue.length) return;
    nextLock.current = false;
    resetQuestion(queue[0], lesson);
    setSession({
      lesson, queue, review, index: 0, stage: review ? 'recall' : 'preview',
      listeningTotal: 0, listeningCorrect: 0, readingTotal: 0, readingCorrect: 0,
      recallTotal: 0, recallCorrect: 0, missed: [],
    });
    onSessionChange(true);
  }

  function leave() {
    resetQuestion();
    setSession(null);
    onSessionChange(false);
  }

  function markAnswer(value: string) {
    if (!session || !phrase || answerLock.current || getStoredUser()?.id !== owner) return;
    if (session.stage !== 'choice' && session.stage !== 'recall') return;
    if (session.stage === 'choice' && !audioComplete && !textFallback) return;
    answerLock.current = true;
    const skill: PathSkill = session.stage === 'recall' ? 'recall' : textFallback ? 'reading' : 'listening';
    const correct = skill === 'recall' ? matchesRecall(value, phrase) : value === phrase.ja;
    setAnswer({ skill, correct, value });
    persist(current => recordPathAnswer(current, phrase.id, skill, correct));
    if(!recordDailyAnswer(owner,{native:'ja',target:'en'},`guided:${phrase.id}:${session.stage}`))setNotice('Could not save progress on this device.');
    setSession({
      ...session,
      listeningTotal: session.listeningTotal + (skill === 'listening' ? 1 : 0),
      listeningCorrect: session.listeningCorrect + (skill === 'listening' && correct ? 1 : 0),
      readingTotal: session.readingTotal + (skill === 'reading' ? 1 : 0),
      readingCorrect: session.readingCorrect + (skill === 'reading' && correct ? 1 : 0),
      recallTotal: session.recallTotal + (skill === 'recall' ? 1 : 0),
      recallCorrect: session.recallCorrect + (skill === 'recall' && correct ? 1 : 0),
      missed: skill === 'recall' && !correct ? [...session.missed, phrase] : session.missed,
    });
  }

  function next() {
    if (!session || nextLock.current || getStoredUser()?.id !== owner) return;
    if (session.stage !== 'preview' && !answerLock.current) return;
    nextLock.current = true;
    const index = session.index + 1;
    let stage: Stage = session.stage;
    if (index >= session.queue.length) {
      stage = session.stage === 'preview' ? 'choice' : session.stage === 'choice' ? 'recall' : 'done';
    }
    const nextIndex = index < session.queue.length ? index : 0;
    if (stage === 'done') {
      persist(current => completePathSession(current, session.lesson.id));
      setSession({ ...session, stage });
      return;
    }
    resetQuestion(session.queue[nextIndex], session.lesson);
    setSession({ ...session, stage, index: nextIndex });
  }

  const alert = notice && <p role="alert" className="english-muted">{t(notice)}</p>;

  if (!session) {
    const lessons = englishLearningPath.filter(l => l.level === progress.level);
    const total = lessons.reduce((n, l) => n + l.phrases.length, 0);
    const got = lessons.reduce((n, l) => n + recalledCount(progress, l), 0);
    const sessions = lessons.reduce((n, l) => n + (progress.lessons[l.id]?.sessions || 0), 0);
    const recommended = recommendPathLesson(progress, progress.level);
    return <section className="english-pack guided-path-menu" aria-label={t('Guided English path')}>
      <h2>{t('Guided English path')}</h2>
      <p className="english-muted">{t('5–10 minutes · Listen, choose, type')}</p>
      <div className="english-segment guided-levels" role="group" aria-label={t('Choose your level')}>
        {(['A1', 'A2', 'B1'] as const).map((level: PathLevel) => <button key={level} type="button" aria-pressed={progress.level === level} onClick={() => persist(current => ({ ...current, level }))}>{t(level === 'A1' ? 'A1 · Beginner' : level === 'A2' ? 'A2 · Elementary' : 'B1 · Intermediate')}</button>)}
      </div>
      {recommended ? <div className="guided-recommendation">
        <span className="english-kicker">{t(recommended.review ? 'Recommended review' : 'Next lesson')}</span>
        <h3>{t(recommended.lesson.title)}</h3>
        <button type="button" className="btn btn-primary btn-full" onClick={() => start(recommended.lesson, recommended.review)}>
          {recommended.review ? t('Review {count} weak phrases', { count: weakPhrases(progress, recommended.lesson).length }) : t('Start recommended lesson')} <ArrowRight size={17}/>
        </button>
        <p className="english-muted">{recommended.review ? t('Practise missed or unfinished phrases without seeing the answers.') : t(recommended.lesson.subtitle)}</p>
      </div> : <div className="guided-recommendation">
        <h3>{t('Level practice complete')}</h3>
        <p>{t('You matched every phrase on its latest typed recall. Keep practising to remember them longer.')}</p>
        {progress.level !== 'B1' && <button type="button" className="btn btn-primary btn-full" onClick={() => persist(current => ({ ...current, level: current.level==='A1'?'A2':'B1' }))}>{t(progress.level==='A1'?'Explore A2':'Explore B1')}</button>}
      </div>}
      <p className="english-muted">{t('Levels are a guide, not a placement test.')}</p>
      <div className="guided-path-progress">
        <p>{t('{got}/{total} matched on latest typed recall', { got, total })}</p>
        <progress className="english-progress" aria-label={t('Level recall progress')} value={got} max={total}/>
        <p className="english-muted">{t('{count} sessions completed', { count: sessions })}</p>
      </div>
      <details className="guided-all-lessons">
        <summary>{t('All guided lessons')}</summary>
        {lessons.map(lesson => <div key={lesson.id} className="guided-lesson-row">
          <div><strong>{t(lesson.title)}</strong><p className="english-muted">{t('{got}/{total} recalled', { got: recalledCount(progress, lesson), total: lesson.phrases.length })}</p></div>
          <button type="button" className="btn btn-secondary" aria-label={t('Start {lesson}', { lesson: t(lesson.title) })} onClick={() => start(lesson)}>{t('Start')}</button>
        </div>)}
      </details>
      <p className="english-muted">{t('Guided progress is saved for your account on this device. Lessons do not need AI or internet.')}</p>
      {alert}
    </section>;
  }

  if (session.stage === 'done') {
    const weak = weakPhrases(progress, session.lesson);
    return <section ref={sessionRef} className="english-pack english-result guided-summary">
      <div className="english-result-icon"><Check size={26}/></div>
      <h1>{t('Session complete')}</h1>
      <p>{t(session.lesson.title)}</p>
      <div className="guided-result-stats">
        {session.listeningTotal > 0 && <p>{t('Listening: {correct}/{total}', { correct: session.listeningCorrect, total: session.listeningTotal })}</p>}
        {session.readingTotal > 0 && <p>{t('Reading fallback: {correct}/{total}', { correct: session.readingCorrect, total: session.readingTotal })}</p>}
        <p><strong>{t('Typed recall: {correct}/{total}', { correct: session.recallCorrect, total: session.recallTotal })}</strong></p>
      </div>
      {session.missed.length > 0 && <div className="english-mistakes"><h2>{t('Review these again')}</h2>
        {session.missed.map(p => <div key={p.id}><strong lang="en">{p.en}</strong><p lang="ja">{p.ja}</p></div>)}</div>}
      {weak.length > 0 && <button type="button" className="btn btn-primary btn-full" onClick={() => start(session.lesson, true)}>{t('Review {count} weak phrases', { count: weak.length })}</button>}
      <button type="button" className={`btn btn-full ${weak.length ? 'btn-secondary' : 'btn-primary'}`} onClick={leave}>{t('Back to learning path')}</button>
      <p className="english-muted">{t('Typed recall checks the phrase and accepted alternatives, not overall English ability.')}</p>
      {alert}
    </section>;
  }

  if (!phrase) return null;
  const phaseLabel = session.stage === 'preview' ? 'Learn the phrases' : session.stage === 'choice' ? 'Listen and choose' : 'Type from memory';
  const step = session.stage === 'preview' ? 1 : session.stage === 'choice' ? 2 : 3;
  return <section ref={sessionRef} className="guided-session" aria-label={t('Guided English session')}>
    <button type="button" className="english-back" onClick={leave}><ArrowLeft size={18}/>{t('Back to learning path')}</button>
    <div className="english-question-top">
      <span>{session.review ? t('Weak phrase review') : t('Stage {step}/3', { step })} · {session.index + 1}/{session.queue.length}</span>
      <span>{session.lesson.level}</span>
    </div>
    <progress className="english-progress" aria-label={t('Session progress')} value={session.index + (answer ? 1 : 0)} max={session.queue.length}/>
    <h1 className="guided-stage-heading">{t(phaseLabel)}</h1>
    {session.stage === 'preview' ? <section className="english-prompt guided-preview">
      <h2 lang="en">{phrase.en}</h2><p lang="ja">{phrase.ja}</p>
      <AudioControls key={`preview-${phrase.id}`} text={phrase.en} lang="en" showPractice={false} allowCloud={false} publicText={true} naturalOnly={true}/>
      <p className="english-muted" lang="ja">{phrase.tip}</p>
      <div className="english-example"><p lang="en">{phrase.example}</p><p lang="ja">{phrase.exampleJa}</p></div>
      <button type="button" className="btn btn-primary btn-full" onClick={next}>{t(session.index + 1 === session.queue.length ? 'Start listening' : 'Next phrase')} <ArrowRight size={16}/></button>
    </section> : answer ? <section className="english-feedback guided-feedback" role="status">
      <strong>{t(answer.correct ? 'Correct!' : answer.skill === 'recall' ? 'Compare with the model phrase' : 'Keep learning!')}</strong>
      {!answer.correct && answer.value && <p className="english-muted" lang={answer.skill === 'recall' ? 'en' : 'ja'}>{t('Your answer: {answer}', { answer: answer.value })}</p>}
      <h2 lang="en">{phrase.en}</h2><p lang="ja">{phrase.ja}</p>
      <p className="english-muted" lang="ja">{phrase.tip}</p>
      <AudioControls key={`guided-feedback-${phrase.id}`} text={phrase.en} lang="en" showPractice={false} allowCloud={false} publicText={true} naturalOnly={true}/>
      <button type="button" className="btn btn-primary btn-full" onClick={next}>{t('Next')} <ArrowRight size={16}/></button>
    </section> : session.stage === 'choice' ? <>
      <section className="english-prompt guided-listening">
        <div className="english-kicker"><Headphones size={16}/>{t('Listen first, then choose the Japanese meaning.')}</div>
        {textFallback && <h2 lang="en">{phrase.en}</h2>}
        <div className="guided-audio-row">
          <AudioControls key={`listen-${phrase.id}`} text={phrase.en} lang="en" showPractice={false} allowCloud={false} publicText={true} naturalOnly={true} onPlaybackComplete={() => setAudioComplete(true)}/>
          <button type="button" className="btn btn-subtle" onClick={() => setTextFallback(true)} disabled={textFallback}>{t('Show text instead')}</button>
        </div>
        {textFallback && <p className="english-muted">{t('Text shown: this counts as reading, not listening.')}</p>}
      </section>
      <div className="english-options" role="group" aria-label={t('Options')}>{options.map(option => <button type="button" className="english-option" lang="ja" key={option} disabled={!audioComplete && !textFallback} onClick={() => markAnswer(option)}>{option}</button>)}</div>
      <button type="button" className="btn btn-subtle btn-full" disabled={!audioComplete && !textFallback} onClick={() => markAnswer('')}>{t('I don’t know')}</button>
    </> : <form className="english-prompt guided-recall" onSubmit={event => { event.preventDefault(); if (typed.trim()) markAnswer(typed); }}>
      <div className="english-kicker"><PencilLine size={16}/>{t('Type the English phrase from memory.')}</div>
      <h2 lang="ja">{phrase.ja}</h2>
      <label className="english-muted" htmlFor="path-recall-answer">{t('Your English answer')}</label>
      <input id="path-recall-answer" className="input" lang="en" value={typed} onChange={event => setTyped(event.target.value)} autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={180} placeholder={t('Type in English…')}/>
      <p className="english-muted">{t('Use the learned phrase or an accepted equivalent. Case and sentence punctuation do not matter; spell words and contractions correctly.')}</p>
      <button type="submit" className="btn btn-primary btn-full" disabled={!typed.trim()}>{t('Check answer')}</button>
      <button type="button" className="btn btn-subtle btn-full" onClick={() => markAnswer('')}>{t('Show answer')}</button>
    </form>}
    {alert}
  </section>;
}
export { GuidedEnglishPath };
