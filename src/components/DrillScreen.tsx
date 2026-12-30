import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import { isCardAuthError } from '../services/cards';
import { loadStudyLibrary } from '../services/studyLibrary';
import { clearAuth } from '../services/auth';
import { getFrontBack } from '../services/learningDirection';
import type { Card } from '../types';
import { AudioControls } from './AudioControls';

type DrillScreenProps = {
  cards?: Card[];
  onAddCard?: () => void;
  onBack?: () => void;
  backLabel?: string;
};

function shuffled(source: Card[]) {
  const result = [...source];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function DrillScreen({ cards: initialCards, onAddCard, onBack, backLabel = 'Back to library' }: DrillScreenProps) {
  const { t } = useInterfaceLanguage();
  const [cards, setCards] = useState<Card[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<'network' | 'auth' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const flipRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailure(null);
    setShowAnswer(false);
    setCurrentIndex(0);
    const load = async () => {
      try {
        const source = initialCards ?? (await loadStudyLibrary()).cards;
        if (active) setCards(shuffled(source));
      } catch (error) {
        if (active) setFailure(isCardAuthError(error) ? 'auth' : 'network');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [initialCards, attempt]);

  const handleResult = () => {
    setShowAnswer(false);
    requestAnimationFrame(() => flipRef.current?.focus({ preventScroll: true }));
    if (currentIndex < cards.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      setCards(shuffled(cards));
      setCurrentIndex(0);
    }
  };

  const currentCard = cards[currentIndex];
  // Mixed learning direction must remain fixed from prompt to revealed answer.
  const face = useMemo(() => currentCard ? getFrontBack(currentCard) : null, [currentCard]);
  useLayoutEffect(() => { if (cardRef.current) cardRef.current.scrollTop = 0; }, [currentCard]);
  const heading = <div className="drill-heading"><h1>{t('Practice')}</h1>{onBack && <button className="btn btn-secondary" onClick={onBack}>{t(backLabel)}</button>}</div>;

  if (loading || failure || !currentCard || !face) {
    return <div className="screen drill-screen">
      {heading}
      <div className="empty-state card">
        {loading ? <p role="status">{t('Loading your cards…')}</p> : failure ? <>
          <p role="alert">{t(failure === 'auth' ? 'Your session expired. Please sign in again.' : 'Unable to load practice cards. Check your connection and try again.')}</p>
          {failure === 'auth' ? <button className="btn btn-primary" onClick={() => { clearAuth(); window.location.reload(); }}>{t('Sign in again')}</button> : <button className="btn btn-primary" onClick={() => setAttempt(n => n + 1)}>{t('Try again')}</button>}
        </> : <><p>{t('No cards to practice yet.')}</p>{onAddCard && <button className="btn btn-primary" onClick={onAddCard}>{t('Add a card')}</button>}</>}
      </div>
    </div>;
  }

  const { front, back, backLang, frontLang, jaContent, enContent, esContent } = face;
  const langMap: Record<string, string> = {
    'en': 'en',
    'ja': 'ja',
    'es': 'es',
  };
  const ttsLang = langMap[backLang || frontLang || 'en'] || 'en';
  // Do not show the question itself again when other answer translations exist.
  const uniqueBack = [...new Set(back.split('\n\n'))];
  const otherTranslations = uniqueBack.filter(line => line.trim() !== front.trim());
  const displayedBack = (otherTranslations.length ? otherTranslations : uniqueBack).join('\n\n');
  const backFirst = displayedBack.split('\n\n').find(line => line && !line.startsWith('(no ')) || '';
  const ttsText = backFirst || front.split('\n\n').find(line => line && !line.startsWith('(no ')) || '';

  return (
    <div className="screen drill-screen">
      {heading}
      <div className="progress" aria-live="polite">
        {currentIndex + 1} / {cards.length}
      </div>

      <div ref={cardRef} className={`card drill-card ${showAnswer ? "drill-card--revealed" : ""}`}>
        <button ref={flipRef} type="button" className="drill-flip-button" aria-expanded={showAnswer} aria-controls={showAnswer ? "drill-answer" : undefined} onClick={() => setShowAnswer(value => !value)}>
          <span className="drill-front" lang={frontLang}>{front}</span>
          <span className="drill-hint">{t(showAnswer ? 'Hide answer' : 'Tap to reveal')}</span>
        </button>
        
        {showAnswer && (
          <div className="drill-answer-panel" id="drill-answer">
            <p className="drill-answer" lang={backLang}>
              {displayedBack}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 'var(--space-md)' }}>
              <AudioControls
                  cardId={currentCard.id}
                text={ttsText}
                lang={ttsLang}
                showPractice={true}
                jaContent={jaContent}
                enContent={enContent}
                esContent={esContent}
              />
            </div>
          </div>
        )}
      </div>

      {showAnswer && (
        <div className="btn-group">
          <button className="btn btn-danger" onClick={handleResult}>
            {t('Missed it')}
          </button>
          <button className="btn btn-success" onClick={handleResult}>
            {t('Got it')}
          </button>
        </div>
      )}
    </div>
  );
}
