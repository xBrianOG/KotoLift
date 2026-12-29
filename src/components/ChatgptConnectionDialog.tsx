import { useEffect,useLayoutEffect,useState,useRef } from 'react';
import { createPortal } from 'react-dom';
import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { getStoredUser } from '../services/auth';
import { confirmChatgptConnection,previewChatgptConnection } from '../services/chatgptConnection';
import './chat-card-import.css';
export function ChatgptConnectionDialog({request,owner,onClose}:{request:string;owner:string;onClose:()=>void}){
  const {t}=useInterfaceLanguage();const [ready,setReady]=useState(false),[studyRead,setStudyRead]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);const title=useRef<HTMLHeadingElement>(null);const dialog=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;return()=>{if(previous?.isConnected)requestAnimationFrame(()=>previous.focus({preventScroll:true}));};},[]);
  useEffect(()=>{title.current?.focus();let active=true;void previewChatgptConnection(request,owner).then(ok=>{if(active){setReady(Boolean(ok));setStudyRead(ok?.studyRead===true);if(!ok)setError('This ChatGPT connection request expired. Start again in ChatGPT.');}}).catch(()=>{if(active)setError('Unable to verify the ChatGPT connection. Sign in again or reopen the link.');});return()=>{active=false;};},[request,owner]);
  const finish=async(approved:boolean)=>{if(lock.current||!ready||getStoredUser()?.id!==owner)return;lock.current=true;setBusy(true);setError('');try{const callback=await confirmChatgptConnection(request,owner,approved);if(getStoredUser()?.id!==owner)return;onClose();location.assign(callback);}catch{setError('Unable to complete the ChatGPT connection. Reopen the link and try again.');}finally{lock.current=false;setBusy(false);}};
  const user=getStoredUser();const label=user?.email||user?.name||t('Signed-in account');
  return createPortal(<div ref={dialog} onKeyDown={event=>{if(event.key!=='Tab')return;const buttons=Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);if(!buttons.length)return;const first=buttons[0],last=buttons[buttons.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}} role="dialog" aria-modal="true" aria-label={t('Connect ChatGPT')} className="chat-import-dialog"><div className="screen" style={{maxWidth:540}}>
      <h1 ref={title} tabIndex={-1}>{t('Connect ChatGPT')}</h1><p className="text-secondary mb-lg">{t(studyRead?'Allow ChatGPT to read your learning languages and synced study totals, and save new flashcards when you ask. It cannot read individual saved cards, edit or delete them, or change your account.':'Allow ChatGPT to save new flashcards when you ask it to. It cannot read, edit or delete your cards, or change your account.')}</p>
      <div className="chat-confirm-account"><strong>{t('Connect this account')}: </strong>{label}</div>
      {!ready&&!error&&<p role="status">{t('Checking connection…')}</p>}{error&&<p role="alert" className="text-danger">{t(error)}</p>}
      <p className="text-secondary text-sm mb-lg">{t('You can disconnect at any time in Settings. ChatGPT may still ask you to confirm individual saves.')}</p>
      <button className="btn btn-primary btn-full mb-lg" disabled={!ready||busy} onClick={()=>void finish(true)}>{t(busy?'Connecting…':studyRead?'Allow connection':'Allow flashcard saves')}</button>
      <button className="btn btn-secondary btn-full" disabled={busy} onClick={()=>ready?void finish(false):onClose()}>{t('Cancel')}</button>
    </div></div>,document.body);
}
