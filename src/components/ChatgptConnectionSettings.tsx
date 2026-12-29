import { useEffect,useState } from 'react';
import { useInterfaceLanguage } from '../services/interfaceLanguage';
import { getStoredUser } from '../services/auth';
import { getChatgptConnectionStatus,disconnectChatgpt } from '../services/chatgptConnection';
export function ChatgptConnectionSettings(){
  const {t}=useInterfaceLanguage(),owner=getStoredUser()?.id;
  const [status,setStatus]=useState<{configured:boolean;linked:boolean}|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{if(!owner)return;let active=true;void getChatgptConnectionStatus(owner).then(s=>{if(active)setStatus(s);}).catch(()=>{/* hidden if integration is not configured */});return()=>{active=false;};},[owner]);
  if(!owner||!status?.configured)return null;
  const disconnect=async()=>{if(busy)return;setBusy(true);setMessage('');try{if(await disconnectChatgpt(owner)){setStatus({configured:true,linked:false});setMessage('ChatGPT disconnected. Existing cards stay saved.');}}catch{setMessage('Could not disconnect ChatGPT. Try again.');}finally{setBusy(false);}};
  return <section className="card mb-xl" aria-label={t('ChatGPT connection')}><h2 className="font-semibold mb-xs">{t('ChatGPT connection')}</h2><p className="text-secondary text-sm mb-lg">{t(status.linked?'Connected: can save cards and, with permission, read learning languages and study totals.':'Not connected. Connect Sumitomo Benkyō from ChatGPT to enable saving.')}</p>{status.linked&&<button className="btn btn-secondary btn-full" disabled={busy} onClick={()=>void disconnect()}>{t('Disconnect ChatGPT')}</button>}{message&&<p role="status" className="text-sm">{t(message)}</p>}</section>;
}
