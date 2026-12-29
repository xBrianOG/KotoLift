import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getStoredUser, isLoggedIn } from './auth';
import { CHAT_DRAFT_TTL_MS, clearGuestChatDraft, isChatCardFragment, parseChatCardFragment, readGuestChatDraft, saveGuestChatDraft, type ChatCardDraft } from './chatCardImport';

type PendingChatDraft = { draft: ChatCardDraft; ownerId: string | null; createdAt: number };
export type ChatImportNotice = { message: string; error?: boolean; saved?: boolean };
const signedInOwner = () => isLoggedIn() ? getStoredUser()?.id ?? null : null;
const INVALID_LINK = 'This card link is invalid or too long. Ask ChatGPT for a new draft link.';

/** Keep authenticated drafts in component memory. Only the unbound, expiring guest
 * draft crosses an OAuth redirect in sessionStorage. All mutation happens in AddCard
 * after explicit account-bound confirmation. */
export function useChatCardImport(onAccountChanged: () => void) {
  const [pending,setPending] = useState<PendingChatDraft|null>(null);
  const pendingRef = useRef<PendingChatDraft|null>(null);
  const [notice,setNotice] = useState<ChatImportNotice|null>(null);
  const clearNotice = useCallback(()=>setNotice(null),[]);
  const storePending = useCallback((next:PendingChatDraft|null)=>{
    pendingRef.current=next;
    setPending(next);
    if (!next || next.ownerId) clearGuestChatDraft();
  },[]);
  const discard = useCallback(()=>{storePending(null);setNotice(null);},[storePending]);
  const verifyBoundOwner = useCallback(()=>{
    const bound=pendingRef.current?.ownerId;
    if(bound && signedInOwner()!==bound) {
      storePending(null);
      setNotice({message:'Your account changed. The imported draft was discarded. Reopen the link if you still want it.',error:true});
      onAccountChanged();
    }
  },[storePending,onAccountChanged]);
  const acceptDraft = useCallback((draft:ChatCardDraft,createdAt=Date.now())=>{
    verifyBoundOwner();
    if(pendingRef.current) {
      setNotice({message:'Another draft link arrived. Finish or discard the current draft, then reopen the new link.',error:true});
      return;
    }
    const ownerId=signedInOwner();
    storePending({draft,ownerId,createdAt});
    if(!ownerId&&!saveGuestChatDraft(draft,createdAt)) {
      setNotice({message:'This browser cannot keep the draft through a redirect. Sign in with email or reopen the link after login.',error:true});
    } else setNotice(null);
  },[storePending,verifyBoundOwner]);

  useLayoutEffect(()=>{
    // Restore only the guest draft in this tab, never an authenticated account draft.
    const restored=readGuestChatDraft();
    if(restored&&!pendingRef.current) acceptDraft(restored.draft,restored.createdAt);
    const consumeHash=()=>{
      const hash=window.location.hash;
      if(!isChatCardFragment(hash)) return;
      // Fragments are not sent in HTTP; also remove this import from the address/history entry
      // before considering any draft. Do not touch the separate Google auth callback format.
      try { window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search); }
      catch { setNotice({message:'This browser could not clear the draft link from the address. Use the pasted-link option instead.',error:true}); return; }
      const result=parseChatCardFragment(hash);
      if(!result.ok) {setNotice({message:INVALID_LINK,error:true});return;}
      acceptDraft(result.draft);
    };
    consumeHash();
    window.addEventListener('hashchange',consumeHash);
    return ()=>window.removeEventListener('hashchange',consumeHash);
  },[acceptDraft]);

  useEffect(()=>{
    const storage=(event: StorageEvent)=>{if(event.key===null||event.key==='auth.user'||event.key==='auth.token')verifyBoundOwner();};
    window.addEventListener('storage',storage);
    window.addEventListener('focus',verifyBoundOwner);
    return ()=>{window.removeEventListener('storage',storage);window.removeEventListener('focus',verifyBoundOwner);};
  },[verifyBoundOwner]);

  useEffect(()=>{
    if(!pending||pending.ownerId)return;
    const timeout=setTimeout(()=>{
      if(pendingRef.current===pending) {storePending(null);setNotice({message:'This card draft expired. Open the link again after signing in.',error:true});}
    },Math.max(0,pending.createdAt+CHAT_DRAFT_TTL_MS-Date.now()));
    return ()=>clearTimeout(timeout);
  },[pending,storePending]);

  const bindAfterLogin=useCallback(()=>{
    const current=pendingRef.current;
    if(!current)return;
    const ownerId=signedInOwner();
    if(!ownerId)return;
    if(current.ownerId&&current.ownerId!==ownerId){verifyBoundOwner();return;}
    if(!current.ownerId&&Date.now()-current.createdAt>=CHAT_DRAFT_TTL_MS){
      storePending(null);setNotice({message:'This card draft expired. Open the link again after signing in.',error:true});return;
    }
    storePending({...current,ownerId});
    setNotice(null);
  },[storePending,verifyBoundOwner]);

  const markSaved=useCallback((ownerId:string)=>{
    if(pendingRef.current?.ownerId!==ownerId||signedInOwner()!==ownerId)return;
    storePending(null);
    setNotice({message:'ChatGPT card saved to My Cards.',saved:true});
  },[storePending]);

  return {pending,notice,acceptDraft,bindAfterLogin,markSaved,discard,clearNotice};
}
