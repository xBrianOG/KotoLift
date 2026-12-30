import { useEffect,useRef,useState } from 'react';
import { getAuthHeaders,getStoredUser } from './auth';
const API_BASE=import.meta.env.VITE_API_BASE||'https://kotolift.onrender.com';
type State='pending'|'queued'|'quota'|'ready'|'error'|'unavailable'|'unsupported'|'too_long'|'empty'|'stale'|'auth'|'offline';
interface Status {state:State;url?:string}
function safeAudioUrl(url:unknown):url is string {
  if(typeof url!=='string')return false;
  if(/^\/assets\/pronunciation-(mottainai-v3\.mp3|v3\/(ja|en)\/[a-zA-Z0-9._-]+\.mp3)$/.test(url))return true;
  try { const parsed=new URL(url);return parsed.protocol==='https:'&&!parsed.username&&!parsed.password; } catch{return false;}
}
const allowedStates=new Set(['pending','queued','quota','ready','error','unavailable','unsupported','too_long','empty']);
function route(cardId:string,language:string){return API_BASE+'/api/pronunciation/'+encodeURIComponent(cardId)+'/'+encodeURIComponent(language)}
const wait=4000;
export function useCardPronunciation(cardId:string|undefined,language:string,text:string,catalogUrl?:string){
  const owner=getStoredUser()?.id;
  const key=JSON.stringify([owner,cardId,language,text,catalogUrl]);
  const [snapshot,setSnapshot]=useState<{key:string;status:Status}>({key,status:{state:'pending'}});
  const [refresh,setRefresh]=useState(0);
  const [retrying,setRetrying]=useState<string|null>(null);
  const activeKey=useRef(key);
  activeKey.current=key;
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const current=snapshot.key===key?snapshot.status:{state:'pending' as const};
  const fixedStatus:Status|undefined=!cardId?undefined:catalogUrl?{state:'ready',url:catalogUrl}:!['ja','en'].includes(language)?{state:'unsupported'}:[...text].length>240?{state:'too_long'}:!owner?{state:'auth'}:!text.trim()?{state:'empty'}:undefined;

  useEffect(()=>{
    // Static authored clips have no network dependency beyond loading the file.
    if(!cardId||catalogUrl||!owner||!['ja','en'].includes(language)||!text.trim()||[...text].length>240)return;
    const controller=new AbortController();
    const headers=getAuthHeaders();
    let timer:ReturnType<typeof setTimeout>|undefined;
    let active=true,inFlight=false,polls=0;
    const set=(status:Status)=>{
      if(active&&!controller.signal.aborted&&getStoredUser()?.id===owner)setSnapshot({key,status});
    };
    const cancelTimer=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined;}};
    const schedule=(ms:number)=>{cancelTimer();if(active)timer=setTimeout(()=>void load(),ms);};
    async function load(){
      if(!active||inFlight||getStoredUser()?.id!==owner)return;
      if(document.hidden)return;
      if(!navigator.onLine){set({state:'offline'});return;}
      inFlight=true;
      const requestController=new AbortController();
      const abort=()=>requestController.abort();
      controller.signal.addEventListener('abort',abort,{once:true});
      const requestTimeout=setTimeout(abort,30000);
      try{
        const response=await fetch(route(cardId!,language),{headers,signal:requestController.signal,cache:'no-store'});
        if(!active||getStoredUser()?.id!==owner)return;
        if(response.status===401||response.status===403){set({state:'auth'});return;}
        if(response.status===404){set({state:'stale'});return;}
        if(!response.ok){set({state:'unavailable'});return;}
        const data=await response.json();
        if(data.text!==text){set({state:'stale'});return;}
        if(!allowedStates.has(data.status)){set({state:'unavailable'});return;}
        if(data.status==='ready'){
          if(!safeAudioUrl(data.url)){set({state:'unavailable'});return;}
          set({state:'ready',url:data.url});
          // Keep the signed URL fresh while this card is open. Do not write it
          // to persistent client storage or fetch its private audio via SW.
          if(typeof data.expiresIn==='number'&&Number.isFinite(data.expiresIn))schedule(Math.max(wait,Math.min(600000,(data.expiresIn-60)*1000)));
        }else{
          if(data.status==='pending'){
            polls++;set({state:polls>15?'queued':'pending'});
            if(polls<27)schedule(polls<=15?wait:15000);
          }else set({state:data.status});
        }
      }catch{if(active)set({state:navigator.onLine?'unavailable':'offline'});}
      finally{clearTimeout(requestTimeout);controller.signal.removeEventListener('abort',abort);inFlight=false;}
    }
    const resume=()=>{if(!document.hidden){cancelTimer();void load();}};
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',resume);
    void load();
    return ()=>{active=false;controller.abort();cancelTimer();document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
  },[cardId,language,text,catalogUrl,owner,key,refresh]);

  const reload=()=>{setSnapshot({key,status:{state:'pending'}});setRefresh(n=>n+1);};
  const retry=async()=>{
    if(!cardId||!owner||retrying===key)return;
    if(current.state!=='error'){reload();return;}
    setRetrying(key);
    const headers=getAuthHeaders();
    try{
      const response=await fetch(route(cardId,language)+'/retry',{method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(30000)});
      if(!mounted.current||activeKey.current!==key||getStoredUser()?.id!==owner)return;
      if(response.status===401||response.status===403){setSnapshot({key,status:{state:'auth'}});return;}
      if(response.status===404){setSnapshot({key,status:{state:'stale'}});return;}
      if(!response.ok){setSnapshot({key,status:{state:'unavailable'}});return;}
      reload();
    }catch{if(mounted.current&&activeKey.current===key&&getStoredUser()?.id===owner)setSnapshot({key,status:{state:'unavailable'}});}
    finally{if(mounted.current)setRetrying(value=>value===key?null:value);}
  };
  return {status:fixedStatus??current,reload,retry,retrying:retrying===key};
}
