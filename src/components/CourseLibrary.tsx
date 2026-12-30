import {useState} from 'react';
import {ArrowRight,ChevronRight} from 'lucide-react';
import {coursesFor,type CourseCard,type CourseId} from '../content/courseCatalog';
import type {DailyPair} from '../content/dailyPhrases';
import {courseSnapshot,type CourseSnapshot} from '../services/learningProgress';
import {useInterfaceLanguage} from '../services/interfaceLanguage';
import {CourseCover} from './CourseCover';

export function CourseProgressLabel({course,snapshot}:{course:CourseCard;snapshot:CourseSnapshot}){
  const {t}=useInterfaceLanguage();
  const label=(course.id==='reading'||course.id==='listening')?'{completed}/{total} lessons correct on latest attempts':course.unit==='words'?'{completed}/{total} words correct on latest attempt':course.unit==='passages'?'{completed}/{total} passages correct on latest attempts':'{completed}/{total} lessons completed';
  return <>{t(label,{completed:snapshot.completed,total:snapshot.total})}</>;
}
export function CourseTotal({course}:{course:CourseCard}){
  const {t}=useInterfaceLanguage();
  return <>{course.level} · {t(`{count} ${course.unit}`,{count:course.total})}</>;
}
export function CourseLibrary({owner,pair,onNavigate}:{owner:string;pair:DailyPair;onNavigate:(route:string)=>void}){
  const {t}=useInterfaceLanguage();
  const [filter,setFilter]=useState<'all'|CourseId>('all');
  const courses=coursesFor(pair).map(course=>({course,snapshot:courseSnapshot(owner,pair,course.id)}));
  const available=[{key:'all',label:'All courses'},{key:'daily',label:'Conversation'},...courses.map(c=>c.course).filter(c=>c.id!=='daily').map(c=>({key:c.id,label:c.id==='work-vocabulary'?'Vocabulary practice':c.id==='reading'?'Reading & grammar':c.id==='listening'?'Listening practice':c.title}))] as const;
  const selected=available.some(a=>a.key===filter)?filter:'all';
  const visible=courses.filter(({course})=>selected==='all'||course.id===selected);
  const started=visible.filter(({snapshot})=>snapshot.attempted>0);
  const newCourses=visible.filter(({snapshot})=>snapshot.attempted===0);
  const render=({course,snapshot}:{course:CourseCard;snapshot:CourseSnapshot})=><button type="button" className="course-list-card" key={course.id} aria-label={t(course.title)} onClick={()=>onNavigate(course.route)}>
    <div className="course-list-main"><CourseCover course={course}/><div className="course-list-information"><h3>{t(course.title)}</h3><span className="learn-muted"><CourseTotal course={course}/></span><p className="learn-muted course-description">{t(course.description)}</p></div><ChevronRight size={19} className="learn-chevron"/></div>
    {!!snapshot.due&&<span className="course-tag due-tag">{t('{count} course words due',{count:snapshot.due})}</span>}
    {!!snapshot.attempted&&<><progress className="learn-progress" max={Math.max(snapshot.total,1)} value={snapshot.completed} aria-label={t(course.title)}/><div className="course-progress-line"><span className="learn-muted"><CourseProgressLabel course={course} snapshot={snapshot}/></span><span className="course-list-cta">{t('Continue course')} <ArrowRight size={15}/></span></div></>}
    {!snapshot.attempted&&<div className="course-progress-line"><span className="course-tag">{t(course.eyebrow)}</span><span className="course-list-cta">{t('Start course')} <ArrowRight size={15}/></span></div>}
  </button>;
  return <section className="course-library" aria-labelledby="course-library-title">
    <div className="learn-section-heading"><div><h2 id="course-library-title">{t('Your courses')}</h2><p className="learn-muted">{t('Choose your goal.')}</p></div></div>
    {courses.length>1&&<div className="course-filters" role="group" aria-label={t('Your courses')}>{available.map(a=><button key={a.key} type="button" aria-pressed={selected===a.key} onClick={()=>setFilter(a.key as 'all'|CourseId)}>{t(a.label)}</button>)}</div>}
    {started.length>0&&<div className="course-list-group"><h3>{t('In progress')}</h3>{started.map(render)}</div>}
    {newCourses.length>0&&<div className="course-list-group"><h3>{t('Explore more')}</h3>{newCourses.map(render)}</div>}
    {courses.length>1&&<p className="learn-muted independent-note">{t('Original independent practice · not official test material.')}</p>}
    <p className="learn-muted">{t('Course progress is saved for your account on this device.')}</p>
  </section>;
}
