import { useCallback,useEffect,useLayoutEffect,useRef,useState } from 'react';
import { getStoredUser,isLoggedIn } from './auth';
import { clearPendingConnection,CONNECTION_TTL,parseConnectionHash,restorePendingConnection,storePendingConnection } from './chatgptConnection';
type Pending={request:string;createdAt:number;ownerId:string|null};
const owner=()=>isLoggedIn()?getStoredUser()?.id??null:null;
export function useChatgptConnection(){
  const [pending,setPending]=useState<Pending|null>(null),[notice,setNotice]=useState('');const ref=useRef<Pending|null>(null);
  const set=useCallback((value:Pending|null)=>{ref.current=value;setPending(value);if(!value||value.ownerId)clearPendingConnection();},[]);
  const clear=useCallback(()=>{set(null);setNotice('');},[set]);
  const checkOwner=useCallback(()=>{if(ref.current?.ownerId&&ref.current.ownerId!==owner()){clear();setNotice('Your account changed. Start the ChatGPT connection again.');}},[clear]);
  const bind=useCallback(()=>{const v=ref.current, id=owner();if(!v||!id)return;if(v.ownerId&&v.ownerId!==id){checkOwner();return;}if(Date.now()-v.createdAt>=CONNECTION_TTL){clear();setNotice('This ChatGPT connection request expired. Start again in ChatGPT.');return;}set({...v,ownerId:id});},[checkOwner,clear,set]);
  useLayoutEffect(()=>{
    const accept=(request:string,createdAt:number)=>{checkOwner();if(ref.current){setNotice('Finish the existing ChatGPT connection before starting another.');return;}const id=owner();set({request,createdAt,ownerId:id});if(!id)storePendingConnection(request,createdAt);};
    const saved=restorePendingConnection();if(saved&&!ref.current)accept(saved.request,saved.createdAt);
    const consume=()=>{const hash=location.hash;if(!hash.startsWith('#connect-chatgpt'))return;try{history.replaceState(history.state,'',location.pathname+location.search);}catch{setNotice('Unable to open the ChatGPT connection. Try again.');return;}const req=parseConnectionHash(hash);if(!req){setNotice('This ChatGPT connection request is invalid. Start again in ChatGPT.');return;}accept(req,Date.now());};
    consume();window.addEventListener('hashchange',consume);return()=>window.removeEventListener('hashchange',consume);
  },[checkOwner,set]);
  useEffect(()=>{window.addEventListener('storage',checkOwner);window.addEventListener('focus',checkOwner);return()=>{window.removeEventListener('storage',checkOwner);window.removeEventListener('focus',checkOwner);};},[checkOwner]);
  useEffect(()=>{if(!pending)return;const t=window.setTimeout(()=>{if(ref.current===pending){clear();setNotice('This ChatGPT connection request expired. Start again in ChatGPT.');}},Math.max(0,pending.createdAt+CONNECTION_TTL-Date.now()));return()=>window.clearTimeout(t);},[pending,clear]);
  return {pending,notice,bind,clear};
}
