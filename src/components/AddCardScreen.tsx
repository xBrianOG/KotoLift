import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { useRef, useState } from 'react';
import { createCard } from '../services/cards';
import { ensureReviewStates } from '../services/review';
import { getLearningSettings } from '../services/settings';

type Language = 'ja' | 'en' | 'es';
const LANGS: Record<Language, {label:string;placeholder:string}> = {
  ja: {label:'Japanese',placeholder:'日本語の文'},
  en: {label:'English',placeholder:'English sentence'},
  es: {label:'Spanish',placeholder:'Oración en español'},
};

export function AddCardScreen({ onSave }: { onSave: () => void }) {
  const { t } = useInterfaceLanguage();
  const [values,setValues] = useState<Record<Language,string>>({ ja:'',en:'',es:'' });
  const [pair] = useState<Language[]>(() => {
    const { nativeLang, secondaryLang } = getLearningSettings();
    const target = nativeLang === secondaryLang ? (nativeLang === 'en' ? 'ja' : 'en') : secondaryLang;
    return [nativeLang,target];
  });
  const [sourceLang,setSourceLang] = useState<Language>(pair[1]);
  const [showOther,setShowOther] = useState(false);
  const [tags,setTags] = useState('');
  const [notes,setNotes] = useState('');
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const saveLock = useRef(false);
  const other = (Object.keys(LANGS) as Language[]).find(lang=>!pair.includes(lang))!;
  const filled = (Object.keys(LANGS) as Language[]).filter(lang=>values[lang].trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveLock.current) return;
    const text = { ja:values.ja.trim(),en:values.en.trim(),es:values.es.trim() };
    if (filled.length < 2) {setError('Enter the phrase and its translation in at least two languages.');return;}
    if (!text[sourceLang]) {setError('Enter {language} text or choose another front language.');return;}
    saveLock.current=true;setSaving(true);setError('');
    try {
      const tagList=[...new Set(tags.split(',').map(t=>t.trim().toLowerCase()).filter(Boolean))];
      const card=await createCard(text[sourceLang],text.en,text.es,tagList,notes.trim()||undefined,sourceLang,undefined,undefined,undefined,text.ja);
      // A server-confirmed card is saved even if the local scheduler is temporarily unavailable.
      // The next authenticated library refresh seeds any missing review directions.
      try { await ensureReviewStates(card); } catch { /* Retry on next review, never submit the saved card again. */ }
      setValues({ja:'',en:'',es:''});setTags('');setNotes('');onSave();
    } catch {setError('Unable to save your card. Your text is still here; check your connection and try again.');}
    finally {saveLock.current=false;setSaving(false);}
  };
  const field = (lang:Language,optional=false) => (
    <div key={lang} style={{marginBottom:'var(--space-lg)'}}>
      <label htmlFor={`card-text-${lang}`} className="font-semibold text-sm mb-xs block"><span className="lang-badge" style={{padding:'2px 6px',marginRight:8}}>{lang.toUpperCase()}</span>{t(LANGS[lang].label)}{optional?t(' (optional)'):''}</label>
      <textarea id={`card-text-${lang}`} lang={lang} value={values[lang]} onChange={e=>{setValues(v=>({...v,[lang]:e.target.value}));setError('');}} placeholder={t(LANGS[lang].placeholder)} rows={2} disabled={saving}/>
    </div>
  );
  return (
    <div className="screen animate-fade-in" style={{maxWidth:640}}>
      <h1 style={{fontSize:'var(--font-2xl)',marginBottom:'var(--space-xs)'}}>{t('Add a flashcard')}</h1>
      <p className="text-secondary text-sm" style={{marginBottom:'var(--space-lg)'}}>{t('Save a useful phrase and its translation. A third language is always optional.')}</p>
      <form onSubmit={handleSubmit} className="flex-col gap-lg">
        <div className="card">
          {pair.map(lang=>field(lang))}
          {showOther ? field(other,true) : <button type="button" className="btn btn-subtle btn-full" style={{marginBottom:'var(--space-lg)'}} onClick={()=>setShowOther(true)}>{t('+ Add {language} (optional)', {language:t(LANGS[other].label)})}</button>}
          <label htmlFor="card-front-language" className="font-semibold text-sm mb-xs block">{t('Original phrase language')}</label>
          <select id="card-front-language" className="mb-lg" value={sourceLang} disabled={saving} onChange={e=>setSourceLang(e.target.value as Language)}>
            {[...pair,...(showOther?[other]:[])].map(lang=><option key={lang} value={lang}>{t(LANGS[lang].label)}</option>)}
          </select>
          <label htmlFor="card-tags" className="font-semibold text-sm mb-xs block">{t('Tags (optional, comma separated)')}</label>
          <input id="card-tags" type="text" value={tags} onChange={e=>setTags(e.target.value)} placeholder={t('greeting, formal, business')} className="mb-lg" disabled={saving}/>
          <label htmlFor="card-notes" className="font-semibold text-sm mb-xs block">{t('Notes (optional)')}</label>
          <textarea id="card-notes" value={notes} onChange={e=>setNotes(e.target.value)} placeholder={t('Additional notes...')} rows={2} disabled={saving}/>
        </div>
        {error&&<p role="alert" style={{color:'var(--danger)',fontSize:'var(--font-sm)'}}>{t(error,{language:t(LANGS[sourceLang].label)})}</p>}
        <button type="submit" className="btn btn-primary btn-full" disabled={saving} aria-busy={saving}>{t(saving?'Saving...':'Save Card')}</button>
        <button type="button" className="btn btn-secondary btn-full" disabled aria-disabled="true" aria-describedby="video-import-unavailable" style={{opacity:0.65,cursor:'not-allowed'}}>{t('Import from video — Coming soon')}</button>
        <p id="video-import-unavailable" className="text-secondary text-sm" style={{textAlign:'center'}}>{t('Video import is temporarily unavailable. Manual flashcards still work.')}</p>
      </form>
    </div>
  );
}
