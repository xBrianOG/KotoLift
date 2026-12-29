import { useEffect,useLayoutEffect,useState,useRef } from 'react';
import { createPortal } from 'react-dom';
import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { getStoredUser } from '../services/auth';
import { getLearningSettings,initSettings } from '../services/settings';
import { confirmChatgptConnection,previewChatgptConnection,type ConnectionLanguage } from '../services/chatgptConnection';
import './chat-card-import.css';
const labels:Record<ConnectionLanguage,string>={en:'English',ja:'Japanese',es:'Spanish'};
const langs:ConnectionLanguage[]=['en','ja','es'];
export function ChatgptConnectionDialog({request,owner,onClose}:{request:string;owner:string;onClose:()=>void}){
  const {t}=useInterfaceLanguage();
  const [ready,setReady]=useState(false),[studyRead,setStudyRead]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [native,setNative]=useState<ConnectionLanguage>('en'),[target,setTarget]=useState<ConnectionLanguage>('ja');
  const lock=useRef(false);const title=useRef<HTMLHeadingElement>(null);const dialog=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;return()=>{if(previous?.isConnected)requestAnimationFrame(()=>previous.focus({preventScroll:true}));};},[]);
  useEffect(()=>{
    title.current?.focus();let active=true;
    void Promise.all([previewChatgptConnection(request,owner),initSettings().catch(()=>getLearningSettings())]).then(([preview,local])=>{
      if(!active||getStoredUser()?.id!==owner)return;
      if(!preview){setError('This ChatGPT connection request expired. Start again in ChatGPT.');return;}
      const n=preview.nativeLanguage??local.nativeLang;
      const l=preview.learningLanguage??local.secondaryLang;
      setNative(n);setTarget(l===n?(n==='en'?'ja':'en'):l);
      setStudyRead(preview.studyRead);setReady(true);
    }).catch(()=>{if(active)setError('Unable to verify the ChatGPT connection. Sign in again or reopen the link.');});
    return()=>{active=false;};
  },[request,owner]);
  const chooseNative=(value:ConnectionLanguage)=>{setNative(value);if(target===value)setTarget(native===value?(value==='en'?'ja':'en'):native);};
  const finish=async(approved:boolean)=>{
    if(lock.current||!ready||getStoredUser()?.id!==owner||(approved&&studyRead&&native===target))return;
    lock.current=true;setBusy(true);setError('');
    try{
      const callback=await confirmChatgptConnection(request,owner,approved,approved&&studyRead?{native_language:native,learning_language:target}:undefined);
      if(getStoredUser()?.id!==owner)return;
      onClose();location.assign(callback);
    }catch{setError('Unable to complete the ChatGPT connection. Reopen the link and try again.');}
    finally{lock.current=false;setBusy(false);}
  };
  const user=getStoredUser();const label=user?.email||user?.name||t('Signed-in account');
  return createPortal(<div ref={dialog} onKeyDown={event=>{
    if(event.key!=='Tab')return;
    const controls=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled)')??[]);
    if(!controls.length)return;
    const first=controls[0],last=controls[controls.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }} role="dialog" aria-modal="true" aria-label={t('Connect ChatGPT')} className="chat-import-dialog"><div className="screen" style={{maxWidth:540}}>
      <h1 ref={title} tabIndex={-1}>{t('Connect ChatGPT')}</h1>
      <p className="text-secondary mb-lg">{t(studyRead?'Allow ChatGPT to read your learning languages and synced study totals, and save new flashcards when you ask. It cannot read individual saved cards, edit or delete them, or change your account.':'Allow ChatGPT to save new flashcards when you ask it to. It cannot read, edit or delete your cards, or change your account.')}</p>
      <div className="chat-confirm-account"><strong>{t('Connect this account')}: </strong>{label}</div>
      {!ready&&!error&&<p role="status">{t('Checking connection…')}</p>}{error&&<p role="alert" className="text-danger">{t(error)}</p>}
      {ready&&studyRead&&<fieldset className="chat-connect-languages">
        <legend>{t('Confirm your study languages')}</legend>
        <p className="text-secondary text-sm">{t('These are saved to your Sumitomo settings only when you allow the connection.')}</p>
        <div className="chat-connect-language-grid">
          <label><span>{t('My native language')}</span><select value={native} disabled={busy} onChange={event=>chooseNative(event.target.value as ConnectionLanguage)}>{langs.map(l=><option key={l} value={l}>{t(labels[l])}</option>)}</select></label>
          <label><span>{t('I am learning')}</span><select value={target} disabled={busy} onChange={event=>setTarget(event.target.value as ConnectionLanguage)}>{langs.filter(l=>l!==native).map(l=><option key={l} value={l}>{t(labels[l])}</option>)}</select></label>
        </div>
      </fieldset>}
      <p className="text-secondary text-sm mb-lg">{t('You can disconnect at any time in Settings. ChatGPT may still ask you to confirm individual saves.')}</p>
      <button className="btn btn-primary btn-full mb-lg" disabled={!ready||busy} onClick={()=>void finish(true)}>{t(busy?'Connecting…':studyRead?'Allow connection':'Allow flashcard saves')}</button>
      <button className="btn btn-secondary btn-full" disabled={busy} onClick={()=>ready?void finish(false):onClose()}>{t('Cancel')}</button>
    </div></div>,document.body);
}
