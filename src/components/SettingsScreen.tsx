import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { useState, useEffect, useRef } from 'react'
import {
  initSettings,
  getLearningSettings,
  setNativeLang,
  setSecondaryLang,
  setLearningMode,
  setQuizSize,
  setDailyReminder,
  setCustomBackground,
  setGlassEnabled,
  setPreferredTTSLang,
  type NativeLanguage,
  type LearningMode,
  type TTSLanguage,
  type LearningSettings,
} from '../services/settings'
import { getAllCards, createCard } from '../services/cards'
import { remindersSupported,requestNotificationPermission,scheduleDailyNotification,cancelDailyNotification } from '../services/notifications'
import './settings-controls.css'
import { LegalLinks } from './LegalLinks'
import { ChatgptConnectionSettings } from './ChatgptConnectionSettings'
import { legacyDeviceAvailable, restoreLegacyDeviceProgress } from '../services/legacyStudy'

const PRESET_BACKGROUNDS = [
  { id: 'preset-1', name: 'Purple Dream', class: 'bg-preset-1' },
  { id: 'preset-2', name: 'Sunset', class: 'bg-preset-2' },
  { id: 'preset-3', name: 'Ocean', class: 'bg-preset-3' },
  { id: 'preset-4', name: 'Forest', class: 'bg-preset-4' },
  { id: 'preset-5', name: 'Sunrise', class: 'bg-preset-5' },
  { id: 'preset-6', name: 'Peach', class: 'bg-preset-6' },
]

export function SettingsScreen({ onBack, onSignOut, settings: initialSettings }: { onBack?: () => void; onSignOut?: () => void; settings?: LearningSettings | null; userName?: string } = {}) {
  const { language, setLanguage, t } = useInterfaceLanguage();
  const [settings, setSettings] = useState<LearningSettings | null>(initialSettings ?? getLearningSettings())
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [reminderMessage,setReminderMessage]=useState('')
  const [reminderBusy,setReminderBusy]=useState(false)
  const nativeReminders=remindersSupported()

  useEffect(() => {
    if (initialSettings) {
      setSettings(initialSettings)
    } else {
      initSettings().then(setSettings)
    }
  }, [initialSettings])

  if (!settings) {
    return <div className="screen flex-center" style={{ minHeight: '60vh' }}><p className="text-secondary">{t('Loading settings…')}</p></div>
  }

  const handleQuizSizeChange = async (size: number) => {
    await setQuizSize(size)
    setSettings(s => s ? { ...s, quizSize: size } : s)
  }

  const handleNativeLangChange = async (lang: NativeLanguage) => {
    await setNativeLang(lang)
    setSettings(getLearningSettings())
  }

  const handleLearningModeChange = async (mode: LearningMode) => {
    await setLearningMode(mode)
    setSettings(s => s ? { ...s, learningMode: mode } : s)
  }

  const handlePreferredTTSLangChange = async (lang: TTSLanguage) => {
    await setPreferredTTSLang(lang)
    setSettings(s => s ? { ...s, preferredTTSLang: lang } : s)
  }

  const handleReminderToggle = async () => {
    if(!nativeReminders||reminderBusy)return;setReminderBusy(true);setReminderMessage('');
    const next=!settings.dailyReminderEnabled;const [h,m]=settings.dailyReminderTime.split(':').map(Number);
    try{const ok=next?(await requestNotificationPermission())&&(await scheduleDailyNotification(h,m)):await cancelDailyNotification();if(!ok){setReminderMessage('Could not update the reminder. Check notification permissions and try again.');return;}await setDailyReminder(next,settings.dailyReminderTime);setSettings(s=>s?{...s,dailyReminderEnabled:next}:s);}finally{setReminderBusy(false);}
  }

  const handleReminderTimeChange = async (time: string) => {
    if(!nativeReminders||reminderBusy||!/^\d{2}:\d{2}$/.test(time))return;setReminderBusy(true);setReminderMessage('');const [h,m]=time.split(':').map(Number);
    try{if(settings.dailyReminderEnabled&&!(await scheduleDailyNotification(h,m))){setReminderMessage('Could not change the reminder time.');return;}await setDailyReminder(settings.dailyReminderEnabled,time);setSettings(s=>s?{...s,dailyReminderTime:time}:s);}finally{setReminderBusy(false);}
  }

  const handleBackgroundSelect = async (background: string | null) => {
    await setCustomBackground(background)
    setSettings(s => s ? { ...s, customBackground: background } : s)
  }

  const handleGlassToggle = async () => {
    const next = !settings.glassEnabled
    await setGlassEnabled(next)
    setSettings(s => s ? { ...s, glassEnabled: next } : s)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Convert to base64
    const reader = new FileReader()
    reader.onload = async () => {
      const base64 = reader.result as string
      await setCustomBackground(base64)
      setSettings(s => s ? { ...s, customBackground: base64 } : s)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="screen settings-screen animate-fade-in" style={{ paddingBottom: '120px' }}>
      {/* Header */}
      <div className="flex-center mb-xl" style={{ justifyContent: 'flex-start' }}>
        {onBack && (
          <button
            onClick={onBack}
            className="btn-subtle"
            style={{
              padding: 'var(--space-sm) var(--space-md)',
              marginRight: 'var(--space-sm)',
              borderRadius: 'var(--radius-round)'
            }}
          >
            {t('← Back')}
          </button>
        )}
        <h1 className="text-2xl font-bold">{t('Settings')}</h1>
      </div>

      <section className="card mb-xl" aria-label={t('Interface language')}>
        <div className="flex-between"><label htmlFor="interface-language" className="font-medium">{t('Interface language / 表示言語')}</label><select id="interface-language" aria-label={t('Interface language')} value={language} onChange={event=>setLanguage(event.target.value==='ja'?'ja':'en')}><option value="en" lang="en">English</option><option value="ja" lang="ja">日本語</option></select></div>
        <p className="settings-note">{t('The interface language is saved on this device. Your learning languages stay unchanged.')}</p>
      </section>

      <ChatgptConnectionSettings/>
      {/* Reminders Section */}
      <div className="card mb-xl p-0 overflow-hidden">
        <div className="px-md py-sm bg-surface font-semibold text-sm text-secondary border-b border-border">{t('Reminders')}</div>
        <div className="flex-col divide-y divide-border">
          <div className="flex-between p-md">
            <span className="font-medium">{t('Daily Reminder')}</span>
            <button type="button" role="switch" aria-label={t('Daily reminder')} aria-checked={nativeReminders&&settings.dailyReminderEnabled} onClick={handleReminderToggle} className="settings-toggle" disabled={!nativeReminders||reminderBusy}><span/></button>
          </div>
          {!nativeReminders&&<p className="settings-note">{t('Daily notifications require the installed native app. Web reminders are not available.')}</p>}
          {reminderMessage&&<p role="alert" className="settings-note">{t(reminderMessage)}</p>}
          {nativeReminders&&settings.dailyReminderEnabled && (
            <div className="flex-between p-md animate-slide-down">
              <span className="font-medium text-secondary">{t('Reminder Time')}</span>
              <input
                type="time" aria-label={t('Reminder time')} disabled={reminderBusy}
                value={settings.dailyReminderTime}
                onChange={(e) => handleReminderTimeChange(e.target.value)}
                className="bg-transparent border-none text-secondary font-medium cursor-pointer outline-none text-right"
              />
            </div>
          )}
        </div>
      </div>

      {/* Quiz Section */}
      <div className="card mb-xl p-0 overflow-hidden">
        <div className="px-md py-sm bg-surface font-semibold text-sm text-secondary border-b border-border">{t('Quiz')}</div>
        <div className="flex-col divide-y divide-border">
          <div className="flex-between p-md">
            <span className="font-medium">{t('Questions per session')}</span>
            <div className="flex-center gap-xs">
              {[5, 10, 15].map(size => (
                <button
                  key={size}
                  onClick={() => handleQuizSizeChange(size)}
                  className="settings-choice" aria-pressed={settings.quizSize===size}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Learning Section */}
      <div className="card mb-xl p-0 overflow-hidden">
        <div className="px-md py-sm bg-surface font-semibold text-sm text-secondary border-b border-border">{t('Learning')}</div>
        <div className="flex-col divide-y divide-border">
          <div className="flex-between p-md">
            <label htmlFor="native-language" className="font-medium">{t('My Language / 母語')}</label>
            <select id="native-language"
              value={settings.nativeLang}
              onChange={(e) => handleNativeLangChange(e.target.value as NativeLanguage)}
              className="bg-transparent border-none text-secondary text-right font-medium cursor-pointer outline-none"
            >
              <option value="en">{t('English')}</option>
              <option value="es">Español</option>
              <option value="ja">日本語</option>
            </select>
          </div>
          <div className="flex-between p-md"><label htmlFor="target-language" className="font-medium">{t('Learning language / 学習する言語')}</label><select id="target-language" value={settings.secondaryLang===settings.nativeLang?(settings.nativeLang==='en'?'ja':'en'):settings.secondaryLang} onChange={async e=>{await setSecondaryLang(e.target.value as NativeLanguage);setSettings(getLearningSettings());}}>{(['en','ja','es'] as const).filter(l=>l!==settings.nativeLang).map(l=><option key={l} value={l}>{l==='en'?'English':l==='ja'?'日本語':'Español'}</option>)}</select></div>
          <div className="flex-between p-md">
            <span className="font-medium">{t('Learning Mode')}</span>
            <select
              value={settings.learningMode}
              onChange={(e) => handleLearningModeChange(e.target.value as LearningMode)}
              className="bg-transparent border-none text-secondary text-right font-medium cursor-pointer outline-none"
            >
              <option value="passive">{t('Source → Native')}</option>
              <option value="active">{t('Native → Source')}</option>
              <option value="mixed">{t('Mixed')}</option>
            </select>
          </div>
          <div className="flex-between p-md" style={{ opacity: 0.65 }}>
            <div>
              <span className="font-medium">{t('Video transcription — Coming soon')}</span>
              <p className="text-xs text-secondary mt-xs">{t('Video learning is temporarily unavailable.')}</p>
            </div>
            <select
              value={settings.preferWhisper ? 'whisper' : 'captions'}
              disabled
              aria-disabled="true"
              className="bg-transparent border-none text-secondary text-right font-medium outline-none"
              style={{ cursor: 'not-allowed' }}
            >
              <option value="captions">{t('Prefer YouTube Captions')}</option>
              <option value="whisper">{t('Always use Whisper')}</option>
            </select>
          </div>
          <div className="flex-between p-md">
            <div>
              <span className="font-medium">{t('TTS Voice')}</span>
              <p className="text-xs text-secondary mt-xs">{t("Auto speaks the card's target language")}</p>
            </div>
            <select
              value={settings.preferredTTSLang}
              onChange={(e) => handlePreferredTTSLangChange(e.target.value as TTSLanguage)}
              className="bg-transparent border-none text-secondary text-right font-medium cursor-pointer outline-none"
            >
              <option value="auto">{t('Auto')}</option>
              <option value="en">{t('English')}</option>
              <option value="ja">{t('Japanese')}</option>
              <option value="es">{t('Spanish')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Background Section */}
      <div className="card mb-xl p-0 overflow-hidden">
        <div className="px-md py-sm bg-surface font-semibold text-sm text-secondary border-b border-border">{t('Custom Background')}</div>
        <div className="p-md flex-col gap-md">
          {/* Preview */}
          <div 
            className={`rounded-xl p-lg flex-center ${settings.customBackground?.startsWith('bg-')?settings.customBackground:''} ${settings.customBackground ? (settings.glassEnabled ? 'glass' : 'bg-surface') : 'bg-surface'}`}
            style={{ 
              minHeight: '100px',
              background: settings.customBackground 
                ? (settings.customBackground.startsWith('bg-') 
                  ? undefined 
                  : `url(${settings.customBackground}) center/cover`)
                : undefined,
              border: settings.customBackground ? '2px solid var(--accent)' : '2px dashed var(--border)'
            }}
          >
            {settings.customBackground ? (
              <span className="font-semibold" style={{ color: settings.glassEnabled ? 'var(--text)' : 'var(--text)' }}>
                {t('Background Active')}
              </span>
            ) : (
              <span className="text-secondary">{t('No background selected')}</span>
            )}
          </div>

          {/* Glass Toggle */}
          <div className="flex-between items-center">
            <div>
              <span className="font-medium">{t('Glass Effect')}</span>
              <p className="text-xs text-secondary mt-xs">{t('Frosted glass on cards')}</p>
            </div>
            <button type="button" role="switch" aria-label={t('Glass effect')} aria-checked={settings.glassEnabled} onClick={handleGlassToggle} className="settings-toggle"><span/></button>
          </div>

          {/* Preset Backgrounds */}
          <div>
            <span className="font-medium block mb-sm">{t('Presets')}</span>
            <div className="settings-preset-grid">
              {PRESET_BACKGROUNDS.map(preset => (
                <button
                  key={preset.id}
                  onClick={() => handleBackgroundSelect(preset.class)}
                  className={`settings-preset ${preset.class}`} aria-label={t(preset.name)} aria-pressed={settings.customBackground===preset.class} title={t(preset.name)}
                >

                </button>
              ))}
            </div>
          </div>

          {/* Upload Custom Image */}
          <div>
            <span className="font-medium block mb-sm">{t('Custom')}</span>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              onChange={handleFileUpload}
              style={{display:'none'}}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="btn btn-secondary btn-full"
            >
              {t('Choose from Device')}
            </button>
            {settings.customBackground && !settings.customBackground.startsWith('bg-') && (
              <button
                onClick={() => handleBackgroundSelect(null)}
                className="btn btn-subtle btn-full mt-sm"
              >
                {t('Remove')}
              </button>
            )}
          </div>

          {/* None / Default */}
          <button
            onClick={() => handleBackgroundSelect(null)}
            className={`btn w-full ${!settings.customBackground ? 'bg-accent text-white' : 'bg-surface text-secondary'}`}
          >
            {t('No Background')}
          </button>
        </div>
      </div>

      {/* Data Section */}
      <DataSection />
      <LegacyDeviceSection />

      {/* Sign Out */}
      <div className="mt-xl">
        <button
          onClick={() => onSignOut ? onSignOut() : (() => { localStorage.removeItem('auth.token'); localStorage.removeItem('auth.user'); window.location.reload() })()}
          className="btn btn-secondary btn-full"
          style={{ borderColor: 'var(--danger-hover)', color: 'var(--danger)' }}
        >
          {t('Sign Out')}
        </button>
      </div>
      <LegalLinks />
    </div>
  )
}

function DataSection() {
  const { t } = useInterfaceLanguage();
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importMsg, setImportMsg] = useState<string | null>(null)

  const handleExport = async () => {
    setExporting(true)
    try {
      const cards = await getAllCards()
      const json = JSON.stringify(cards, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `kotolift-cards-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    setImportMsg(null)
    try {
      const text = await file.text()
      const cards = JSON.parse(text)
      if (!Array.isArray(cards)) throw new Error('Invalid format')
      const { ensureReviewStates } = await import('../services/review')
      let added = 0
      for (const card of cards) {
        try {
          const savedCard = await createCard(
            card.sourceText || card.jaText || '',
            card.translations?.en || card.enText || '',
            card.translations?.es || card.esText || '',
            card.tags || [],
            card.notes,
            card.sourceLang,
            card.sourceUrl,
            card.startMs,
            card.endMs,
            card.translations?.ja || card.jaText
          )
          await ensureReviewStates(savedCard)
          added++
        } catch (err) {
          console.error('Failed to import card:', err)
        }
      }
      setImportMsg(t('✓ Imported {count} new cards',{count:added}))
    } catch (err) {
      setImportMsg(`✗ ${t(err instanceof Error ? err.message : 'Import failed')}`)
    } finally {
      setImporting(false)
      e.target.value = ''
    }
  }

  return (
    <div className="card mb-xl p-0 overflow-hidden">
      <div className="px-md py-sm bg-surface font-semibold text-sm text-secondary border-b border-border">{t('Data')}</div>
      <div className="flex-col divide-y divide-border">
        <div className="flex-between p-md">
          <span className="font-medium">{t('Export Cards')}</span>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="text-sm font-semibold text-accent cursor-pointer bg-transparent border-none"
          >
            {t(exporting ? 'Exporting…' : 'Export JSON')}
          </button>
        </div>
        <div className="flex-col p-md gap-xs">
          <div className="flex-between">
            <span className="font-medium">{t('Import Cards')}</span>
            <label className="text-sm font-semibold text-accent cursor-pointer" style={{ opacity: importing ? 0.5 : 1 }}>
              {t(importing ? 'Importing…' : 'Choose File')}
              <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImport} disabled={importing} />
            </label>
          </div>
          {importMsg && <p className="text-sm text-secondary">{importMsg}</p>}
        </div>
      </div>
    </div>
  )
}

function LegacyDeviceSection(){
  const { t } = useInterfaceLanguage();
  const [available,setAvailable]=useState(false);const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  useEffect(()=>{void legacyDeviceAvailable().then(setAvailable).catch(()=>undefined)},[]);
  if(!available&&!message)return null;
  return <section className="card mb-xl"><h2 className="font-semibold mb-sm">{t('Previous device progress')}</h2>{available&&<><p className="text-secondary text-sm mb-md">{t('This device has older locally saved streak, stars or learning preferences that were not assigned to an account. Restore only if they belong to the account you are signed into. The original archive is retained.')}</p><button className="btn btn-secondary btn-full" disabled={busy} onClick={async()=>{if(!window.confirm(t('Are these older device settings and study statistics yours? Restore them to this account?')))return;setBusy(true);try{await restoreLegacyDeviceProgress();setAvailable(false);setMessage('Saved for sync. Your original device archive is preserved.');}catch(e){setMessage(e instanceof Error?e.message:'Could not restore the archive.');}finally{setBusy(false);}}}>{t(busy?'Restoring…':'Restore my previous progress')}</button></>}{message&&<p role="status" className="text-secondary text-sm mt-sm">{t(message)}</p>}</section>
}
