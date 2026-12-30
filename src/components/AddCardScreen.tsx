import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { getStoredUser, isLoggedIn } from '../services/auth';
import { isReservedChatTag, validateChatCardFields, type ChatCardDraft } from '../services/chatCardImport';
import { ChatCardImportPanel } from './ChatCardImportPanel';
import { createCard } from '../services/cards';
import { isCardSessionRejected } from '../services/cardRequestErrors';
import { ensureReviewStates } from '../services/review';
import { getLearningSettings } from '../services/settings';

type Language = 'ja' | 'en' | 'es';
const LANGS: Record<Language, {label:string;placeholder:string}> = {
  ja: {label:'Japanese',placeholder:'日本語の文'},
  en: {label:'English',placeholder:'English sentence'},
  es: {label:'Spanish',placeholder:'Oración en español'},
};

export function AddCardScreen({ onSave, onImportDraft, importedDraft, expectedOwner, onDismissDraft }: {
  onSave: () => void;
  onImportDraft?: (draft: ChatCardDraft) => void;
  importedDraft?: ChatCardDraft;
  expectedOwner?: string;
  onDismissDraft?: () => void;
}) {
  const { t } = useInterfaceLanguage();
  const [values,setValues] = useState<Record<Language,string>>(() => importedDraft ? {ja:importedDraft.ja,en:importedDraft.en,es:importedDraft.es} : { ja:'',en:'',es:'' });
  const [pair] = useState<Language[]>(() => {
    if (importedDraft) {
      const languages = Object.keys(LANGS) as Language[];
      return [importedDraft.front, languages.find(lang => lang !== importedDraft.front && importedDraft[lang])!];
    }
    const { nativeLang, secondaryLang } = getLearningSettings();
    const target = nativeLang === secondaryLang ? (nativeLang === 'en' ? 'ja' : 'en') : secondaryLang;
    return [nativeLang,target];
  });
  const [sourceLang,setSourceLang] = useState<Language>(importedDraft?.front ?? pair[1]);
  const [showOther,setShowOther] = useState(() => Boolean(importedDraft && (Object.keys(LANGS) as Language[]).every(lang=>importedDraft[lang])));
  const [tags,setTags] = useState(importedDraft?.tags.join(', ') ?? '');
  const [notes,setNotes] = useState(importedDraft?.notes ?? '');
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const saveLock = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const ownerAtMount = useRef(getStoredUser()?.id);
  useEffect(() => { if(importedDraft) titleRef.current?.focus(); }, [importedDraft]);
  useEffect(() => {
    if (!importedDraft || !onDismissDraft) return;
    const escape = (event: KeyboardEvent) => { if(event.key==='Escape' && !saveLock.current) { event.preventDefault(); onDismissDraft(); } };
    window.addEventListener('keydown',escape);
    return () => window.removeEventListener('keydown',escape);
  },[importedDraft,onDismissDraft]);
  const other = (Object.keys(LANGS) as Language[]).find(lang=>!pair.includes(lang))!;
  const filled = (Object.keys(LANGS) as Language[]).filter(lang=>values[lang].trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveLock.current) return;
    if (importedDraft && (!expectedOwner || getStoredUser()?.id !== expectedOwner || !isLoggedIn())) { setError('Your account changed. This draft cannot be saved. Reopen the link after signing in.'); return; }
    if (ownerAtMount.current && getStoredUser()?.id !== ownerAtMount.current) { setError('Your account changed. This draft cannot be saved. Reopen the link after signing in.'); return; }
    const text = { ja:values.ja.trim(),en:values.en.trim(),es:values.es.trim() };
    if (filled.length < 2) {setError('Enter the phrase and its translation in at least two languages.');return;}
    if (!text[sourceLang]) {setError('Enter {language} text or choose another front language.');return;}
    const tagList=[...new Set(tags.split(',').map(t=>t.trim().toLowerCase()).filter(Boolean))];
    if (tagList.some(isReservedChatTag)) { setError('Reserved library tags cannot be entered. Use a normal tag instead.');return; }
    if (importedDraft && !validateChatCardFields({front:sourceLang,...text,notes,tags}).ok) {setError('This draft exceeds the supported field limits. Shorten the text, notes or tags.');return;}
    saveLock.current=true;setSaving(true);setError('');
    try {
      const card=await createCard(text[sourceLang],text.en,text.es,tagList,notes.trim()||undefined,sourceLang,undefined,undefined,undefined,text.ja);
      // Do not seed review data or navigate on behalf of a different owner after a session change.
      if ((expectedOwner || ownerAtMount.current) && getStoredUser()?.id !== (expectedOwner || ownerAtMount.current)) return;
      // A server-confirmed card is saved even if the local scheduler is temporarily unavailable.
      // The next authenticated library refresh seeds any missing review directions.
      try { await ensureReviewStates(card); } catch { /* Retry on next review, never submit the saved card again. */ }
      if ((expectedOwner || ownerAtMount.current) && getStoredUser()?.id !== (expectedOwner || ownerAtMount.current)) return;
      setValues({ja:'',en:'',es:''});setTags('');setNotes('');onSave();
    } catch (failure) {
      setError((expectedOwner || ownerAtMount.current) && getStoredUser()?.id !== (expectedOwner || ownerAtMount.current)
        ? 'Your account changed. This draft cannot be saved. Reopen the link after signing in.'
        : isCardSessionRejected(failure) ? 'Your sign-in is no longer valid. Sign out and sign in again before saving this card.'
        : importedDraft ? 'Could not confirm the save. Your draft is still here. Check My Cards before retrying.' : 'Unable to save your card. Your text is still here; check your connection and try again.');
    }
    finally {saveLock.current=false;setSaving(false);}
  };
  const prefix=importedDraft?'chat-card':'card';
  const currentUser=getStoredUser();
  const accountLabel=currentUser?.email ? (currentUser.name ? currentUser.name+' · '+currentUser.email : currentUser.email) : currentUser?.name || t('Signed-in account');
  const field = (lang:Language,optional=false) => (
    <div key={lang} style={{marginBottom:'var(--space-lg)'}}>
      <label htmlFor={`${prefix}-text-${lang}`} className="font-semibold text-sm mb-xs block"><span className="lang-badge" style={{padding:'2px 6px',marginRight:8}}>{lang.toUpperCase()}</span>{t(LANGS[lang].label)}{optional?t(' (optional)'):''}</label>
      <textarea id={`${prefix}-text-${lang}`} lang={lang} value={values[lang]} onChange={e=>{setValues(v=>({...v,[lang]:e.target.value}));setError('');}} placeholder={t(LANGS[lang].placeholder)} rows={2} disabled={saving}/>
    </div>
  );
  return (
    <div className="screen animate-fade-in" style={{maxWidth:640}}>
      <div className={importedDraft?'chat-import-heading-row':undefined}>
        <h1 ref={titleRef} tabIndex={importedDraft?-1:undefined} style={{fontSize:'var(--font-2xl)',marginBottom:'var(--space-xs)'}}>{t(importedDraft?'Review ChatGPT draft':'Add a flashcard')}</h1>
        {importedDraft&&<button type="button" className="btn btn-subtle" aria-label={t('Discard draft')} onClick={onDismissDraft} disabled={saving}><X size={20}/></button>}
      </div>
      {importedDraft ? <>
        <p className="text-secondary text-sm">{t('This text came from a draft link. Edit it if needed; nothing has been saved yet.')}</p>
        <div className="chat-confirm-account"><strong>{t('Save to this account')}: </strong>{accountLabel}</div>
      </> : <p className="text-secondary text-sm" style={{marginBottom:'var(--space-lg)'}}>{t('Save a useful phrase and its translation. A third language is always optional.')}</p>}
      {!importedDraft&&onImportDraft&&<div className="mb-lg"><ChatCardImportPanel onDraft={onImportDraft}/></div>}
      <form onSubmit={handleSubmit} className="flex-col gap-lg">
        <div className="card">
          {pair.map(lang=>field(lang))}
          {showOther ? field(other,true) : <button type="button" className="btn btn-subtle btn-full" style={{marginBottom:'var(--space-lg)'}} onClick={()=>setShowOther(true)}>{t('+ Add {language} (optional)', {language:t(LANGS[other].label)})}</button>}
          <label htmlFor={`${prefix}-front-language`} className="font-semibold text-sm mb-xs block">{t('Original phrase language')}</label>
          <select id={`${prefix}-front-language`} className="mb-lg" value={sourceLang} disabled={saving} onChange={e=>setSourceLang(e.target.value as Language)}>
            {[...pair,...(showOther?[other]:[])].map(lang=><option key={lang} value={lang}>{t(LANGS[lang].label)}</option>)}
          </select>
          <label htmlFor={`${prefix}-tags`} className="font-semibold text-sm mb-xs block">{t('Tags (optional, comma separated)')}</label>
          <input id={`${prefix}-tags`} type="text" value={tags} onChange={e=>setTags(e.target.value)} placeholder={t('greeting, formal, business')} className="mb-lg" disabled={saving}/>
          <label htmlFor={`${prefix}-notes`} className="font-semibold text-sm mb-xs block">{t('Notes (optional)')}</label>
          <textarea id={`${prefix}-notes`} value={notes} onChange={e=>setNotes(e.target.value)} placeholder={t('Additional notes...')} rows={2} disabled={saving}/>
        </div>
        {error&&<p role="alert" style={{color:'var(--danger)',fontSize:'var(--font-sm)'}}>{t(error,{language:t(LANGS[sourceLang].label)})}</p>}
        <button type="submit" className="btn btn-primary btn-full" disabled={saving} aria-busy={saving}>{t(saving?'Saving...':importedDraft?'Confirm and save card':'Save Card')}</button>
        <p className="text-secondary text-sm" style={{textAlign:'center'}}>{t('English and Japanese pronunciation is prepared after saving. You can study while it is being generated.')}</p>
        {importedDraft ? <button type="button" className="btn btn-secondary btn-full" disabled={saving} onClick={onDismissDraft}>{t('Discard draft')}</button> : <>
          <button type="button" className="btn btn-secondary btn-full" disabled aria-disabled="true" aria-describedby="video-import-unavailable" style={{opacity:0.65,cursor:'not-allowed'}}>{t('Import from video — Coming soon')}</button>
          <p id="video-import-unavailable" className="text-secondary text-sm" style={{textAlign:'center'}}>{t('Video import is temporarily unavailable. Manual flashcards still work.')}</p>
        </>}
      </form>
    </div>
  );
}
