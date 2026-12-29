import { createPortal } from 'react-dom';
import { useLayoutEffect, useRef } from 'react';
import { AddCardScreen } from './AddCardScreen';
import { useInterfaceLanguage } from '../services/interfaceLanguage';
import type { ChatCardDraft } from '../services/chatCardImport';
import type { ChatImportNotice } from '../services/useChatCardImport';
import './chat-card-import.css';

export function ChatCardNotice({ notice, onClose, onViewCards, floating=false }: {notice:ChatImportNotice;onClose:()=>void;onViewCards?:()=>void;floating?:boolean}) {
  const {t}=useInterfaceLanguage();
  const content=<div className={`chat-import-notice ${notice.error?'chat-import-notice--error':''} ${floating?'chat-import-floating':''}`} role={notice.error?'alert':'status'}>
    <p>{t(notice.message)}</p>
    {notice.saved&&onViewCards&&<button type="button" className="btn btn-primary" onClick={onViewCards}>{t('View My Cards')}</button>}
    <button type="button" className="btn btn-subtle" onClick={onClose}>{t('Dismiss')}</button>
  </div>;
  return floating?createPortal(content,document.body):content;
}

export function ChatCardDraftDialog({draft,ownerId,onSave,onDismiss,notice,onCloseNotice}:{
  draft:ChatCardDraft;ownerId:string;onSave:()=>void;onDismiss:()=>void;notice:ChatImportNotice|null;onCloseNotice:()=>void;
}) {
  const {t}=useInterfaceLanguage();
  const dialogRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return ()=>{if(previous?.isConnected) requestAnimationFrame(()=>previous.focus({preventScroll:true}));};
  },[]);
  return createPortal(<div ref={dialogRef} onKeyDown={event=>{
    if(event.key!=='Tab')return;
    const elements=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), select:not(:disabled), [href]')??[]).filter(element=>element.getClientRects().length>0);
    if(!elements.length)return;
    const first=elements[0],last=elements[elements.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  }} className="chat-import-dialog" role="dialog" aria-modal="true" aria-label={t('Review ChatGPT draft')}>
    {notice&&<ChatCardNotice notice={notice} onClose={onCloseNotice}/>}
    <AddCardScreen importedDraft={draft} expectedOwner={ownerId} onSave={onSave} onDismissDraft={onDismiss}/>
  </div>,document.body);
}
