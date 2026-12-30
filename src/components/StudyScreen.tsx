import { ArrowRight, ClipboardCheck, Zap, Film } from 'lucide-react';
import { useInterfaceLanguage } from '../services/interfaceLanguage';
import './study-hub.css';
import './learning-design.css';
import { CourseLibrary } from './CourseLibrary';
import {getStoredUser} from '../services/auth';
import type {DailyPair} from '../content/dailyPhrases';

export function StudyScreen({ onReview, onPractice, pair, onNavigate }: { onReview: () => void; onPractice: () => void; pair?:DailyPair; onNavigate?:(route:string)=>void }) {
  const { t } = useInterfaceLanguage();
  const owner=getStoredUser()?.id;
  const hasCourses=Boolean(owner&&pair&&onNavigate);
  return <section className={`screen study-hub ${hasCourses?'learning-study-hub':''}`} aria-labelledby="study-title">
    <header className="study-hub-header">
      <h1 id="study-title">{t('Study')}</h1>
      <p>{t('Choose how you want to study today.')}</p>
    </header>
    <div className="study-hub-options">
      <button type="button" className="study-choice study-choice--review" aria-label={t('Review due cards')} aria-describedby="study-review-description" onClick={onReview}>
        <span className="study-choice-icon"><ClipboardCheck size={24} strokeWidth={1.8}/></span>
        <span className="study-choice-content">
          <span className="study-choice-title">{t('Review due cards')}</span>
          <span className="study-choice-description" id="study-review-description">{t('Study cards that are due now. Your answers update the spaced-repetition schedule.')}</span>
        </span>
        <ArrowRight className="study-choice-arrow" size={20}/>
      </button>
      <button type="button" className="study-choice" aria-label={t('Free practice')} aria-describedby="study-practice-description" onClick={onPractice}>
        <span className="study-choice-icon"><Zap size={24} strokeWidth={1.8}/></span>
        <span className="study-choice-content">
          <span className="study-choice-title">{t('Free practice')}</span>
          <span className="study-choice-description" id="study-practice-description">{t('Practise any card at your own pace, without changing your review schedule.')}</span>
        </span>
        <ArrowRight className="study-choice-arrow" size={20}/>
      </button>
      {onNavigate&&<button type="button" className="study-choice study-choice--immersion" onClick={()=>onNavigate('immersion')}><span className="study-choice-icon" style={{background:'#dcf1db',color:'#39764b'}}><Film size={24} strokeWidth={1.8}/></span><span className="study-choice-content"><span className="study-choice-title">{t('Immersion')}</span><span className="study-choice-description">{t('Watch short clips, tap subtitles and save new words.')}</span></span><ArrowRight className="study-choice-arrow" size={20}/></button>}
    </div>
    {hasCourses&&<CourseLibrary key={`${owner}:${pair!.native}:${pair!.target}`} owner={owner!} pair={pair!} onNavigate={onNavigate!}/>}
    <p className="study-hub-note">{t('To practise a specific deck or selection, go to My Cards.')}</p>
  </section>;
}
