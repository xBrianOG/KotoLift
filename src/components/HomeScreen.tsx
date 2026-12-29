import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { useState, useEffect } from 'react';
import {DAILY_TITLE,LANGUAGE_NAME,type DailyPair} from '../content/dailyPhrases';
import { getStats } from '../services/stats';
import { BookOpen, Plus, Video, ArrowRight, Lightbulb } from 'lucide-react';

type HomeScreenProps = {
  onNavigate: (to: string) => void
  pair?: DailyPair
}

export function HomeScreen({ onNavigate, pair }: HomeScreenProps) {
  const { t } = useInterfaceLanguage();
  const [streak, setStreak] = useState(0);
  const [totalCards, setTotalCards] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<{message:string;count?:number}|null>(null);
  const [greeting, setGreeting] = useState('Good morning');

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good morning');
    else if (hour < 17) setGreeting('Good afternoon');
    else setGreeting('Good evening');

    getStats()
      .then(stats => {
        setStreak(stats.streak);
        setTotalCards(stats.totalCards);
        setSyncStatus(stats.discardedEvents ? {message:'{count} review(s) archived locally because the card is no longer available',count:stats.discardedEvents} : stats.syncPending ? {message:stats.syncPending===1?'{count} review saved on this device, waiting to sync':'{count} reviews saved on this device, waiting to sync',count:stats.syncPending} : stats.offline ? {message:'Offline study available from your downloaded cards'} : null);
      })
      .catch(err => {
        console.error('Failed to load stats:', err);
        setTotalCards(null);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="screen home-screen animate-fade-in" style={{
      display: 'flex', 
      flexDirection: 'column',
      paddingTop: 'var(--space-3xl)',
      maxWidth: 640
    }}>
      {/* Header */}
      <div style={{ marginBottom: 'var(--space-3xl)' }}>
        <p style={{ 
          fontSize: 'var(--font-sm)', 
          color: 'var(--text-secondary)',
          marginBottom: 'var(--space-sm)',
          fontWeight: 500
        }}>
          {t(greeting)}
        </p>
        <h1 style={{ 
          fontSize: 'var(--font-3xl)', 
          fontWeight: 600, 
          color: 'var(--text)',
          lineHeight: 1.2,
          letterSpacing: '-0.5px'
        }}>
          {t('Ready to learn?')}
        </h1>
      </div>

      {syncStatus && <p role="status" style={{fontSize:"var(--font-sm)",color:"var(--text-secondary)",marginBottom:"var(--space-md)"}}>{t(syncStatus.message, syncStatus.count !== undefined ? {count:syncStatus.count} : undefined)}</p>}
      {/* Primary Action */}
      <button
        onClick={() => onNavigate(totalCards === 0 ? 'add' : 'review')}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'var(--space-lg)',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          cursor: 'pointer',
          marginBottom: 'var(--space-lg)',
          transition: 'all 0.15s ease',
          width: '100%',
          textAlign: 'left'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = 'var(--accent)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = 'var(--border)';
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
          <div style={{
            width: 40,
            height: 40,
            borderRadius: 'var(--radius-md)',
            background: 'var(--accent-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent)'
          }}>
            <BookOpen size={20} />
          </div>
          <div>
            <div style={{ 
              fontSize: 'var(--font-base)', 
              fontWeight: 500, 
              color: 'var(--text)'
            }}>
              {t(totalCards === 0 ? 'Add your first card' : 'Start Review')}
            </div>
            <div style={{ 
              fontSize: 'var(--font-sm)', 
              color: 'var(--text-secondary)'
            }}>
              {t(totalCards === 0 ? 'Add cards to get started' : 'Review your flashcards')}
            </div>
          </div>
        </div>
        <ArrowRight size={20} style={{ color: 'var(--text-secondary)' }} />
      </button>

      {pair&&<button type="button" onClick={() => onNavigate('english')} style={{display:'flex',alignItems:'center',gap:12,justifyContent:'space-between',textAlign:'left',padding:16,background:'var(--accent-light)',border:'1px solid var(--border)',borderRadius:'var(--radius-lg)',marginBottom:'var(--space-lg)',minHeight:70}}>
        <div><p style={{fontWeight:600,color:'var(--text)'}}>{t(DAILY_TITLE[pair.target])}</p><p style={{fontSize:'var(--font-sm)',color:'var(--text-secondary)'}}>{pair.native==='ja'&&pair.target==='en'?t('Guided lessons · 5–10 min · Quick practice'):t('10 useful phrases • {target} & {native}',{target:t(LANGUAGE_NAME[pair.target]),native:t(LANGUAGE_NAME[pair.native])})}</p></div><ArrowRight size={20} style={{color:'var(--accent-hover)',flexShrink:0}}/>
      </button>}
      {/* Stats */}
      <div style={{ 
        display: 'flex', 
        gap: 'var(--space-md)',
        marginBottom: 'var(--space-3xl)'
      }}>
        <div style={{
          flex: 1,
          padding: 'var(--space-lg)',
          background: 'var(--surface)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border)'
        }}>
          <div style={{ 
            fontSize: 'var(--font-xs)', 
            color: 'var(--text-secondary)',
            marginBottom: 'var(--space-xs)'
          }}>
            {t('Total Cards')}
          </div>
          <div style={{ 
            fontSize: 'var(--font-2xl)', 
            fontWeight: 600, 
            color: 'var(--text)'
          }}>
            {loading ? '—' : totalCards ?? t('Unavailable')}
          </div>
        </div>
        
        <div style={{
          flex: 1,
          padding: 'var(--space-lg)',
          background: 'var(--surface)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border)'
        }}>
          <div style={{ 
            fontSize: 'var(--font-xs)', 
            color: 'var(--text-secondary)',
            marginBottom: 'var(--space-xs)'
          }}>
            {t('Day Streak')}
          </div>
          <div style={{ 
            fontSize: 'var(--font-2xl)', 
            fontWeight: 600, 
            color: 'var(--text)'
          }}>
            {loading ? '—' : streak}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div>
        <h2 style={{ 
          fontSize: 'var(--font-xs)', 
          fontWeight: 500, 
          color: 'var(--text-secondary)',
          marginBottom: 'var(--space-md)',
          textTransform: 'uppercase',
          letterSpacing: '0.5px'
        }}>
          {t('Quick Actions')}
        </h2>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xs)' }}>
          <button
            onClick={() => onNavigate('add')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-md)',
              padding: 'var(--space-md)',
              background: 'transparent',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.15s ease',
              width: '100%'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            <Plus size={18} style={{ color: 'var(--text-secondary)' }} />
            <span style={{ fontWeight: 500, color: 'var(--text)', fontSize: 'var(--font-sm)' }}>{t('Add New Card')}</span>
          </button>

          <button
            onClick={() => onNavigate('explain')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-md)',
              padding: 'var(--space-md)',
              background: 'transparent',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.15s ease',
              width: '100%'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--bg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            <Lightbulb size={18} style={{ color: 'var(--text-secondary)' }} />
            <span style={{ fontWeight: 500, color: 'var(--text)', fontSize: 'var(--font-sm)' }}>{t('Explain a Sentence')}</span>
          </button>

          <button
            type="button"
            disabled
            aria-disabled="true"
            aria-describedby="video-learning-unavailable"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-md)',
              padding: 'var(--space-md)',
              background: 'transparent',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              cursor: 'not-allowed',
              textAlign: 'left',
              transition: 'background 0.15s ease',
              width: '100%',
              opacity: 0.65
            }}
          >
            <Video size={18} style={{ color: 'var(--text-secondary)' }} />
            <span style={{ fontWeight: 500, color: 'var(--text)', fontSize: 'var(--font-sm)' }}>{t('Video learning — Coming soon')}</span>
            <span id="video-learning-unavailable" style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
              {t('Video learning is temporarily unavailable.')}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
