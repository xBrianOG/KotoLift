import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { useState, useEffect, useCallback, useRef } from 'react';
import { getDueReviewStates, rateReview, getMixedReviewStates, getPracticeReviewStates, getMixedPracticeReviewStates } from '../services/review';
import { getLearningSettings } from '../services/settings';
import { isCardAuthError } from '../services/cards';
import { currentStudyOwner } from '../services/studySync';
import { clearAuth } from '../services/auth';
import { Stars } from './Stars';
import type { Card, ReviewState, Rating, Language, ReviewDirection } from '../types';
import { getCardSourceText, getCardTranslation } from '../types';
import { X, RotateCcw, Check, Zap } from 'lucide-react';
import { AudioControls } from './AudioControls';
import { ordinaryTags } from '../services/libraryTags';

const DIRECTIONS: { value: ReviewDirection; label: string; from: Language; to: Language }[] = [
  { value: 'ja-en', label: 'JA → EN', from: 'ja', to: 'en' },
  { value: 'ja-es', label: 'JA → ES', from: 'ja', to: 'es' },
  { value: 'en-ja', label: 'EN → JA', from: 'en', to: 'ja' },
  { value: 'es-ja', label: 'ES → JA', from: 'es', to: 'ja' },
  { value: 'mixed', label: 'Mixed', from: 'ja', to: 'en' },
];

export const ReviewScreen: React.FC<{ onExplain?: (card: Card) => void; onNavigateHome?: ()=>void; backLabel?: string }>= ({ onExplain, onNavigateHome, backLabel }) => {
  const { t } = useInterfaceLanguage();
  const [direction, setDirection] = useState<ReviewDirection>(DIRECTIONS.find(d=>d.value===localStorage.getItem(`review.direction:${currentStudyOwner() || 'guest'}`))?.value || 'ja-en');
  const [practiceMode, setPracticeMode] = useState(false);
  const [cards, setCards] = useState<Array<ReviewState & { card: Card }>>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [score, setScore] = useState<number>(0);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const touchEndY = useRef<number | null>(null);
  const swipeCooldown = useRef(false);
  const requestIdRef = useRef(0);
  const ratingRef = useRef(false);
  const repeatCounts = useRef(new Map<string,number>());
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  const loadCards = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setLoadError(null);
    setRatingError(null);
    repeatCounts.current.clear();
    setSessionExpired(false);

    try {
      const dir = DIRECTIONS.find(d => d.value === direction)!;
      let dueCards: Array<ReviewState & { card: Card }>;
      const limit=getLearningSettings().quizSize;

      if (direction === 'mixed') {
        dueCards = practiceMode
          ? await getMixedPracticeReviewStates([
              { promptLang: 'ja', answerLang: 'en' },
              { promptLang: 'ja', answerLang: 'es' },
              { promptLang: 'en', answerLang: 'ja' },
              { promptLang: 'es', answerLang: 'ja' },
            ], limit)
          : await getMixedReviewStates([
              { promptLang: 'ja', answerLang: 'en' },
              { promptLang: 'ja', answerLang: 'es' },
              { promptLang: 'en', answerLang: 'ja' },
              { promptLang: 'es', answerLang: 'ja' },
            ], limit);
      } else {
        dueCards = practiceMode
          ? await getPracticeReviewStates(dir.from, dir.to, limit)
          : await getDueReviewStates(dir.from, dir.to, limit);
      }

      if (requestId !== requestIdRef.current) return;
      setCards(dueCards);
      setCurrentIndex(0);
      setShowAnswer(false);
      setHasLoaded(true);
      setSessionExpired(false);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error('Failed to load review cards:', err);
      if (isCardAuthError(err)) {
        setSessionExpired(true);
        setLoadError('Your session expired. Please sign in again.');
      } else {
        setSessionExpired(false);
        setLoadError('Unable to load review cards. The server may still be waking up.');
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [direction, practiceMode]);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  const handleRate = async (rating: Rating) => {
    const current = cards[currentIndex];
    if (!current || !showAnswer || loading || ratingRef.current) return;
    ratingRef.current = true;
    setRatingBusy(true);
    setRatingError(null);
    try {
      if (!practiceMode) await rateReview(rating, current);
      setShowAnswer(false);
      const delta = rating === 'easy' ? 2 : rating === 'good' ? 1 : 0;
      const newScore = score + delta;
      setScore(newScore);
      const repeats = repeatCounts.current.get(current.id) || 0;
      if (rating === 'again' && repeats < 2) {
        repeatCounts.current.set(current.id, repeats + 1);
        setCards(previous => [...previous, current]);
        setCurrentIndex(currentIndex + 1);
      } else if (currentIndex < cards.length - 1) {
        setCurrentIndex(currentIndex + 1);
      } else setCompleted(true);
    } catch (error) {
      console.error('Unable to save review:', error);
      setRatingError('Unable to save your answer. Please try again.');
    } finally {
      ratingRef.current = false;
      setRatingBusy(false);
    }
  };

  const handleSignInAgain = () => {
    clearAuth();
    window.location.reload();
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchEndX.current = null;
    touchStartY.current = e.touches[0].clientY;
    touchEndY.current = null;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
    touchEndY.current = e.touches[0].clientY;
  };

  const onTouchEnd = () => {
    if (swipeCooldown.current || !showAnswer || ratingRef.current || loading) return;
    const start = touchStartX.current;
    const end = (typeof touchEndX.current === 'number' ? touchEndX.current : start);
    if (start == null) return;
    const dx = (end as number) - (start as number);
    const dy = (touchEndY.current ?? touchStartY.current ?? 0) - (touchStartY.current ?? 0);
    if (Math.abs(dx) <= Math.abs(dy) * 1.5) return;
    const SWIPE_THRESHOLD = 60;
    if (dx < -SWIPE_THRESHOLD) {
      swipeCooldown.current = true;
      handleRate('again').finally(() => {
        setTimeout(() => { swipeCooldown.current = false; }, 200);
      });
    } else if (dx > SWIPE_THRESHOLD) {
      swipeCooldown.current = true;
      handleRate('good').finally(() => {
        setTimeout(() => { swipeCooldown.current = false; }, 200);
      });
    }
  };

  const currentCard = cards[currentIndex];

  // Completion screen
  if (completed) {
    const stars = Math.min(5, Math.max(1, Math.floor(score / 2) + 1));
    return (
      <div className="review-session" style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--bg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200
      }}>
        <div style={{ 
          textAlign: 'center', 
          padding: 'var(--space-xl)',
          maxWidth: 360
        }}>
          <h2 style={{ 
            fontSize: 'var(--font-2xl)', 
            fontWeight: 600, 
            marginBottom: 'var(--space-md)',
            color: 'var(--text)'
          }}>
            {t('Session Complete')}
          </h2>
          <div style={{ marginBottom: 'var(--space-lg)' }}>
            <Stars count={stars} />
          </div>
          <p style={{ 
            color: 'var(--text-secondary)', 
            marginBottom: 'var(--space-xl)',
            fontSize: 'var(--font-sm)'
          }}>
            {t(practiceMode ? 'Great practice session!' : 'You reviewed all due cards.')}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            <button 
              className="btn btn-primary btn-lg btn-full" 
              onClick={() => { 
                setCompleted(false); 
                setCurrentIndex(0); 
                setShowAnswer(false); 
                setScore(0); 
                loadCards(); 
              }}
            >
              {t('Continue Learning')}
            </button>
            <button 
              className="btn btn-secondary btn-lg btn-full" 
              onClick={onNavigateHome ?? (() => {})}
            >
              {t(backLabel ?? 'Back to Home')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Loading state
  if (loading && !hasLoaded) {
    return (
      <div className="review-session" style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--bg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200
      }}>
        <div className="review-wait-state"><p role="status" style={{ color: 'var(--text-secondary)' }}>{t('Loading your cards...')}</p>{onNavigateHome && <button className="btn btn-secondary" onClick={onNavigateHome}>{t(backLabel ?? 'Back to home')}</button>}</div>
      </div>
    );
  }

  if (loadError && !hasLoaded) {
    return (
      <div className="review-session" style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--bg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200,
        padding: 'var(--space-xl)'
      }}>
        <div style={{ textAlign: 'center', maxWidth: 320 }}>
          <p role="alert" style={{ color: 'var(--danger)', marginBottom: 'var(--space-md)' }}>{t(loadError)}</p>
          {sessionExpired ? (
            <button className="btn btn-secondary" onClick={handleSignInAgain}>
              {t('Sign in again')}
            </button>
          ) : (
            <button className="btn btn-secondary" onClick={loadCards} disabled={loading}>
              {t('Retry')}
            </button>
          )}
          {onNavigateHome && <div style={{ marginTop: 'var(--space-md)' }}><button className="btn btn-secondary" onClick={onNavigateHome}>{t(backLabel ?? 'Back to home')}</button></div>}
        </div>
      </div>
    );
  }

  // No cards state
  if (!currentCard) {
    return (
      <div className="review-session" style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--bg)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 200
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'var(--space-lg)',
          borderBottom: '1px solid var(--border)'
        }}>
          <button 
            className="btn btn-subtle"
            aria-label={t('Close review')}
            onClick={onNavigateHome ?? (() => {})}
          >
            <X size={20} />
          </button>
          <select 
            value={direction} 
            aria-label={t('Review language direction')}
            disabled={ratingBusy}
            onChange={(e) => { 
              const val = e.target.value as ReviewDirection; 
              setDirection(val); 
              localStorage.setItem(`review.direction:${currentStudyOwner() || 'guest'}`, val);
            }}
            style={{ 
              padding: 'var(--space-sm) var(--space-md)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              background: 'var(--surface)',
              fontSize: 'var(--font-sm)'
            }}
          >
            {DIRECTIONS.map(d => (
              <option key={d.value} value={d.value}>{t(d.label)}</option>
            ))}
          </select>
        </div>

        {/* Empty state */}
        <div style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 'var(--space-xl)'
        }}>
          <div style={{ textAlign: 'center', maxWidth: 280 }}>
            {loadError ? (
              <>
                <p style={{ color: 'var(--danger)', fontSize: 'var(--font-sm)', marginBottom: 'var(--space-lg)' }}>
                  {t(loadError)}
                </p>
                {sessionExpired ? (
                  <button className="btn btn-secondary" onClick={handleSignInAgain}>
                    {t('Sign in again')}
                  </button>
                ) : (
                  <button className="btn btn-secondary" onClick={loadCards} disabled={loading}>
                    {t('Retry')}
                  </button>
                )}
              </>
            ) : loading ? (
              <p style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-sm)' }}>
                {t('Loading your cards...')}
              </p>
            ) : (
              <>
                <p style={{ 
                  fontSize: 'var(--font-lg)', 
                  fontWeight: 500, 
                  color: 'var(--text)',
                  marginBottom: 'var(--space-sm)'
                }}>
                  {t('All caught up!')}
                </p>
                <p style={{ 
                  color: 'var(--text-tertiary)', 
                  fontSize: 'var(--font-sm)',
                  marginBottom: 'var(--space-lg)'
                }}>
                  {t('No cards due for this direction right now.')}
                </p>
                <button
                  className="btn btn-secondary"
                  onClick={() => setPracticeMode(true)}
                >
                  {t('Practice Mode')}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const promptLang = currentCard.promptLang;
  const answerLang = currentCard.answerLang;
  const promptText = getCardTranslation(currentCard.card, promptLang) || getCardSourceText(currentCard.card) || '';
  const answerText = getCardTranslation(currentCard.card, answerLang) || getCardSourceText(currentCard.card) || '';
  const jaContent = currentCard.card.jaText || currentCard.card.translations?.ja || (currentCard.card.sourceLang==='ja'?currentCard.card.sourceText:undefined) || '';
  const enContent = currentCard.card.enText || currentCard.card.translations?.en || (currentCard.card.sourceLang==='en'?currentCard.card.sourceText:undefined) || '';
  const esContent = currentCard.card.esText || currentCard.card.translations?.es || (currentCard.card.sourceLang==='es'?currentCard.card.sourceText:undefined) || '';
  const progress = ((currentIndex + 1) / cards.length) * 100;

  return (
    <div className="review-session" style={{
      position: 'fixed',
      inset: 0,
      background: 'var(--bg)',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 200
    }}>
      {/* Header */}
      {loadError && (
        <div style={{
          padding: 'var(--space-sm) var(--space-lg)',
          background: 'var(--danger-light)',
          color: 'var(--danger)',
          fontSize: 'var(--font-sm)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-md)'
        }}>
          <span>{t(loadError)}</span>
          {sessionExpired ? (
            <button className="btn btn-secondary" onClick={handleSignInAgain}>
              {t('Sign in again')}
            </button>
          ) : (
            <button className="btn btn-secondary" onClick={loadCards} disabled={loading}>
              {t('Retry')}
            </button>
          )}
        </div>
      )}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 'var(--space-md) var(--space-lg)',
        borderBottom: '1px solid var(--border)',
        background: 'var(--surface)'
      }}>
        <button 
          className="btn btn-subtle"
          aria-label={t('Close review')}
          onClick={onNavigateHome ?? (() => {})}
          style={{ padding: 'var(--space-sm)' }}
        >
          <X size={20} />
        </button>
        
        <div className="review-header-controls" style={{
          display: 'flex', 
          alignItems: 'center', 
          gap: 'var(--space-md)' 
        }}>
          <span style={{ 
            fontSize: 'var(--font-sm)',
            whiteSpace: 'nowrap',
            color: 'var(--text-secondary)' 
          }}>
            <span style={{whiteSpace:'nowrap',fontVariantNumeric:'tabular-nums'}}>{currentIndex + 1} / {cards.length}</span>
          </span>
          
          <select 
            value={direction} 
            aria-label={t('Review language direction')}
            disabled={ratingBusy}
            onChange={(e) => { 
              const val = e.target.value as ReviewDirection; 
              setDirection(val); 
              localStorage.setItem(`review.direction:${currentStudyOwner() || 'guest'}`, val);
            }}
            style={{ 
              padding: 'var(--space-xs) var(--space-sm)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--surface)',
              fontSize: 'var(--font-xs)',
              color: 'var(--text-secondary)'
            }}
          >
            {DIRECTIONS.map(d => (
              <option key={d.value} value={d.value}>{t(d.label)}</option>
            ))}
          </select>

          <button
            className={`btn ${practiceMode ? 'btn-accent' : 'btn-subtle'}`}
            onClick={() => setPracticeMode(p => !p)}
            disabled={ratingBusy}
            aria-pressed={practiceMode}
            title={t('Practice Mode — does not change your review schedule')}
            style={{ padding: 'var(--space-xs) var(--space-sm)', fontSize: 'var(--font-xs)' }}
          >
            {t('Practice')}
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ 
        height: 2, 
        background: 'var(--border)',
        position: 'relative'
      }}>
        <div style={{
          position: 'absolute',
          left: 0,
          top: 0,
          height: '100%',
          width: '100%',
          transformOrigin: 'left',
          transform: `scaleX(${progress / 100})`,
          background: 'var(--accent)',
          transition: 'transform 0.3s ease'
        }} />
      </div>

      {/* Card area */}
      <div
        onClick={(event) => { if (!swipeCooldown.current && !ratingBusy && !loading && !(event.target as HTMLElement).closest('button, input, select, textarea, a')) setShowAnswer(value => !value); }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-start',
          minHeight: 0,
          padding: 'var(--space-xl)',
          cursor: 'pointer',
          touchAction: 'pan-y',
          overflowY: 'auto'
        }}
      >
        <div style={{ 
          maxWidth: 480,
          marginBlock: 'auto',
          flexShrink: 0,
          width: '100%',
          textAlign: 'center'
        }}>
          {/* Prompt */}
          <div style={{ marginBottom: showAnswer ? 'var(--space-xl)' : 0 }}>
            <span className="lang-badge" style={{ marginBottom: 'var(--space-md)', display: 'inline-block' }}>
              {promptLang.toUpperCase()}
            </span>
            <p lang={promptLang} style={{
              fontSize: 'clamp(1.5rem, 5vw, 2.5rem)',
              fontWeight: 500,
              color: 'var(--text)',
              lineHeight: 1.3,
              wordBreak: 'break-word'
            }}>
              {promptText}
            </p>
          </div>

          {/* Answer */}
          {showAnswer && (
            <div className="animate-fade-in" style={{ 
              paddingTop: 'var(--space-xl)',
              borderTop: '1px solid var(--border)'
            }}>
              <span className="lang-badge" style={{ marginBottom: 'var(--space-md)', display: 'inline-block' }}>
                {answerLang.toUpperCase()}
              </span>
              <p lang={answerLang} style={{
                fontSize: 'clamp(1.25rem, 4vw, 1.75rem)',
                color: 'var(--text-secondary)',
                lineHeight: 1.4,
                wordBreak: 'break-word'
              }}>
                {answerText}
              </p>

              <div style={{ 
                marginTop: 'var(--space-md)',
                display: 'flex',
                justifyContent: 'center'
              }}>
                <AudioControls
                  cardId={currentCard.card.id}
                  text={answerText}
                  lang={answerLang === 'en' ? 'en' : answerLang === 'es' ? 'es' : 'ja'}
                  showPractice={practiceMode}
                  jaContent={jaContent}
                  enContent={enContent}
                  esContent={esContent}
                />
              </div>

              {ordinaryTags(currentCard.card.tags).length > 0 && (
                <div style={{ 
                  marginTop: 'var(--space-lg)',
                  display: 'flex',
                  gap: 'var(--space-xs)',
                  justifyContent: 'center',
                  flexWrap: 'wrap'
                }}>
                  {ordinaryTags(currentCard.card.tags).map(tag => (
                    <span key={tag} className="tag">{tag}</span>
                  ))}
                </div>
              )}

              {onExplain && (
                <button
                  onClick={(e) => { e.stopPropagation(); onExplain(currentCard.card); }}
                  className="btn btn-subtle"
                  style={{ marginTop: 'var(--space-lg)' }}
                >
                  {t('Explain')}
                </button>
              )}
            </div>
          )}

          <button type="button" className="btn btn-secondary" style={{ marginTop: 'var(--space-xl)' }} aria-expanded={showAnswer} disabled={ratingBusy || loading} onClick={() => setShowAnswer(value => !value)}>{t(showAnswer ? 'Hide answer' : 'Tap to reveal')}</button>
        </div>
      </div>

      {/* Rating buttons */}
      {showAnswer && (
        <div 
          className="animate-fade-in"
          style={{ 
            padding: 'var(--space-lg)',
            borderTop: '1px solid var(--border)',
            background: 'var(--surface)'
          }}
        >
          {ratingError && <p role="alert" className="review-rating-error">{t(ratingError)}</p>}
          <div className="review-rating-buttons" style={{
            display: 'grid', 
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 'var(--space-sm)',
            maxWidth: 400,
            margin: '0 auto'
          }}>
            <button 
              className="btn btn-danger btn-lg" 
              disabled={ratingBusy || loading}
              onClick={(e) => { e.stopPropagation(); handleRate('again'); }}
            >
              <RotateCcw size={18} />
              {t('Again')}
            </button>
            <button 
              className="btn btn-warning btn-lg" 
              disabled={ratingBusy || loading}
              onClick={(e) => { e.stopPropagation(); handleRate('good'); }}
            >
              <Check size={18} />
              {t('Good')}
            </button>
            <button 
              className="btn btn-success btn-lg" 
              disabled={ratingBusy || loading}
              onClick={(e) => { e.stopPropagation(); handleRate('easy'); }}
            >
              <Zap size={18} />
              {t('Easy')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
