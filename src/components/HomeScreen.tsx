import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { useState, useEffect } from 'react';
import {DAILY_TITLE,type DailyPair} from '../content/dailyPhrases';
import { coursesFor } from '../content/courseCatalog';
import { getStats, readHomeDueCount } from '../services/stats';
import { getStoredUser } from '../services/auth';
import { courseSnapshot, dailyQuestionCount, DAILY_QUESTION_GOAL } from '../services/learningProgress';
import { CourseCover } from './CourseCover';
import { CourseProgressLabel, CourseTotal } from './CourseLibrary';
import { BookOpen, Plus, Video, ArrowRight, Lightbulb, Flame, Layers, ChevronRight } from 'lucide-react';
import './learning-design.css';

type HomeScreenProps = { onNavigate:(to:string)=>void; pair?:DailyPair; userName?:string };

export function HomeScreen({onNavigate,pair,userName}:HomeScreenProps) {
  const {t,language}=useInterfaceLanguage();
  const owner=getStoredUser()?.id;
  const [stats,setStats]=useState<Awaited<ReturnType<typeof getStats>> | null>(null);
  const [loading,setLoading]=useState(true);
  const [cachedDue,setCachedDue]=useState<number|null>(null);
  useEffect(()=>{
    let active=true;
    getStats(true).then(value=>{if(active&&getStoredUser()?.id===owner)setStats(value);}).catch(()=>{}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[owner]);
  useEffect(()=>{
    if(!owner)return;
    let active=true;
    const refresh=()=>void readHomeDueCount(owner).then(value=>{if(active&&getStoredUser()?.id===owner)setCachedDue(value);});
    refresh();window.addEventListener('study-sync-changed',refresh);
    return()=>{active=false;window.removeEventListener('study-sync-changed',refresh);};
  },[owner]);
  const hour=new Date().getHours();
  const greeting=hour<12?'Good morning, {name}':hour<17?'Good afternoon, {name}':'Good evening, {name}';
  const courses=pair?coursesFor(pair):[];
  const daily=courses.find(c=>c.id==='japanese-foundations')||courses[0];
  const vocabularyDue=pair&&owner&&courses.some(c=>c.id==='work-vocabulary')?courseSnapshot(owner,pair,'work-vocabulary').due:0;
  const everydayDue=pair&&owner&&courses.some(c=>c.id==='everyday-vocabulary')?courseSnapshot(owner,pair,'everyday-vocabulary').due:0;
  const snapshot=daily&&pair&&owner?courseSnapshot(owner,pair,daily.id):null;
  const answered=pair&&owner?dailyQuestionCount(owner,pair):0;
  const goalReached=answered>=DAILY_QUESTION_GOAL;
  const percent=Math.min(100,answered/DAILY_QUESTION_GOAL*100);
  const totalCards=stats?.totalCards??null;
  const due=cachedDue??stats?.dueReviewPrompts;
  const syncStatus=stats?.discardedEvents ? {message:'{count} review(s) archived locally because the card is no longer available',count:stats.discardedEvents} : stats?.syncPending ? {message:stats.syncPending===1?'{count} review saved on this device, waiting to sync':'{count} reviews saved on this device, waiting to sync',count:stats.syncPending} : stats?.offline ? {message:'Offline study available from your downloaded cards'} : null;
  return <div className="screen learning-home animate-fade-in">
    <header className="learning-greeting">
      <h1>{userName?.trim()?t(greeting,{name:userName.trim().split(/\s+/)[0]}):t('Ready to learn?')}</h1>
      {userName?.trim()?<h2 className="learning-tagline">{t('Ready to learn?')}</h2>:<p className="learn-muted">{t('A little practice every day builds confidence.')}</p>}
    </header>
    {syncStatus&&<p role="status" className="learn-muted">{t(syncStatus.message,syncStatus.count===undefined?undefined:{count:syncStatus.count})}</p>}
    {pair&&owner&&<section className="daily-goal panel-warm" aria-label={t('Today’s goal')}>
      <div className="daily-goal-copy"><span className="learn-kicker">{t('Today’s goal')}</span><h2>{goalReached?t('Daily goal reached!'):t('{count} more questions to reach your goal',{count:DAILY_QUESTION_GOAL-answered})}</h2>
      <span className="learn-muted goal-detail">{t('On this device')}</span>
      {stats&&stats.streak>0&&<span className="streak-chip"><Flame size={14}/>{t('Review streak: {count} days',{count:stats.streak})}</span>}</div>
      <div className="goal-ring" role="img" aria-label={t('{count}/{total} questions practised today',{count:answered,total:DAILY_QUESTION_GOAL})} style={{background:`conic-gradient(var(--learn-accent) ${percent}%, #f5dccc 0)`}}><span>{answered}/{DAILY_QUESTION_GOAL}</span></div>
    </section>}
    {daily&&pair&&<section className="next-lesson-card panel-warm">
      <div className="next-lesson-main"><CourseCover course={daily}/><div><span className="learn-kicker">{t(snapshot?.recommendedReview?'Recommended review':'Next lesson')}</span><h2>{t(daily.id==='daily'&&daily.title===DAILY_TITLE[pair.target]?'Phrase practice':daily.title)}</h2><span className="learn-muted">{daily.level}</span></div></div>
      {snapshot?.nextTitle&&<p className="next-lesson-name">{language==='ja'&&snapshot.nextTitleJa?snapshot.nextTitleJa:t(snapshot.nextTitle)}</p>}
      {snapshot&&<><progress className="learn-progress" aria-label={t(daily.title)} max={Math.max(1,snapshot.total)} value={snapshot.completed}/><p className="learn-muted"><CourseProgressLabel course={daily} snapshot={snapshot}/></p></>}
      <button className="learn-primary" type="button" onClick={()=>onNavigate(daily.route)}><span>{t(snapshot?.attempted?'Continue course':'Start course')}</span><span className="primary-route-label">{t(daily.id==='japanese-foundations'?'Japanese foundations':DAILY_TITLE[pair.target])}</span><ArrowRight size={18}/></button>
    </section>}
    <button className="home-review-card" type="button" onClick={()=>onNavigate(totalCards===0?'add':'review')}>
      <span className="home-card-icon"><Layers size={23}/></span><span className="home-review-copy"><strong>{t(totalCards===0?'Add your first card':'Start Review')}</strong>
      <span className="learn-muted">{totalCards===0?t('Add cards to get started'):due===undefined||due===null?t('Review your flashcards'):due===0?t('No review prompts due on this device'):t('{count} due review prompts on this device',{count:due})}</span>
      </span><ChevronRight size={20} className="learn-chevron"/></button>
    {!!vocabularyDue&&<button className="home-review-card" type="button" onClick={()=>onNavigate('workVocabulary')}><span className="home-card-icon"><BookOpen size={22}/></span><span className="home-review-copy"><strong>{t('Course vocabulary review')}</strong><span className="learn-muted">{t('{count} course words due',{count:vocabularyDue})}</span></span><ChevronRight size={20}/></button>}
    {!!everydayDue&&<button className="home-review-card" type="button" onClick={()=>onNavigate('everydayVocabulary')}><span className="home-card-icon"><BookOpen size={22}/></span><span className="home-review-copy"><strong>{t('Everyday vocabulary review')}</strong><span className="learn-muted">{t('{count} course words due',{count:everydayDue})}</span></span><ChevronRight size={20}/></button>}
    {courses.length>1&&pair&&owner&&<section className="home-course-section">
      <div className="learn-section-heading"><h2>{t('Explore courses')}</h2><button className="learn-link" type="button" onClick={()=>onNavigate('study')}>{t('See all')} <ChevronRight size={15}/></button></div>
      <div className="home-course-grid">{courses.filter(c=>c.id!==daily?.id).map(course=><button key={course.id} className="home-course-tile" type="button" onClick={()=>onNavigate(course.route)}><CourseCover course={course} variant="landscape"/><strong>{t(course.title)}</strong><span className="learn-muted"><CourseTotal course={course}/></span></button>)}</div>
    </section>}
    <section className="home-stat-section"><div className="home-stat"><span className="learn-muted">{t('Total Cards')}</span><strong>{loading?'—':totalCards??t('Unavailable')}</strong></div><div className="home-stat"><span className="learn-muted">{t('Day Streak')}</span><strong>{loading?'—':stats?.streak??t('Unavailable')}</strong></div></section>
    <section className="home-quick-actions">
      <h2>{t('Quick Actions')}</h2>
      <button type="button" onClick={()=>onNavigate('add')}><Plus size={19}/>{t('Add New Card')}<ArrowRight size={16}/></button>
      <button type="button" onClick={()=>onNavigate('explain')}><Lightbulb size={19}/>{t('Explain a Sentence')}<ArrowRight size={16}/></button>
      <button type="button" onClick={()=>onNavigate('study')}><BookOpen size={19}/>{t('Study')}<ArrowRight size={16}/></button>
      <button type="button" disabled aria-disabled="true" aria-describedby="video-learning-unavailable"><Video size={19}/>{t('Video learning — Coming soon')}<span id="video-learning-unavailable" className="sr-only">{t('Video learning is temporarily unavailable.')}</span></button>
    </section>
  </div>;
}
