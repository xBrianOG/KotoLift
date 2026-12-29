import { getAuthHeaders, getStoredUser, isLoggedIn } from './auth';
const API_BASE=import.meta.env.VITE_API_BASE||'https://kotolift.onrender.com';
export const CONNECTION_KEY='sumitomo.chatgpt-consent.v1';
export const CONNECTION_TTL=10*60_000;
export const validConnectionId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
export function parseConnectionHash(hash:string):string|null {
  const match=/^#connect-chatgpt\?request=([A-Za-z0-9_-]{43})$/.exec(hash);return match?.[1]??null;
}
export function clearPendingConnection(){try{sessionStorage.removeItem(CONNECTION_KEY);}catch{/* no storage */}}
export function storePendingConnection(request:string,createdAt:number){try{sessionStorage.setItem(CONNECTION_KEY,JSON.stringify({request,createdAt}));}catch{/* reopen the link if redirect loses it */}}
export function restorePendingConnection(now=Date.now()):{request:string;createdAt:number}|null{
  try{const parsed=JSON.parse(sessionStorage.getItem(CONNECTION_KEY)||'null');if(parsed&&validConnectionId(parsed.request)&&typeof parsed.createdAt==='number'&&Number.isFinite(parsed.createdAt)&&parsed.createdAt<=now&&now-parsed.createdAt<CONNECTION_TTL)return parsed;}catch{/* invalid */}clearPendingConnection();return null;
}
export function validChatgptCallback(raw:unknown):raw is string {
  if(typeof raw!=='string')return false;
  try{const url=new URL(raw);return url.origin==='https://chatgpt.com'&&!url.username&&!url.password&&!url.hash&&/^\/connector\/oauth\/[A-Za-z0-9_-]+$/.test(url.pathname)&&url.searchParams.has('state')&&[...url.searchParams.keys()].every(k=>['code','state','error'].includes(k))&&(url.searchParams.has('code')!==url.searchParams.has('error'))&&[...new Set(url.searchParams.keys())].every(k=>url.searchParams.getAll(k).length===1);}catch{return false;}
}
async function request(path:string,owner:string,options:RequestInit={}){
  if(!isLoggedIn()||getStoredUser()?.id!==owner)throw new Error('Account changed');
  const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),75_000);
  try{const result=await fetch(`${API_BASE}/api/chatgpt${path}`,{...options,signal:controller.signal,cache:'no-store',headers:{...getAuthHeaders(),...(options.body?{'Content-Type':'application/json'}:{})}});
    if(getStoredUser()?.id!==owner||!isLoggedIn())throw new Error('Account changed');
    if(!result.ok)throw new Error(result.status===401?'Sign-in expired':result.status===400?'Connection request expired':'Connection unavailable');
    return await result.json();
  }finally{window.clearTimeout(timeout);}
}
export type ConnectionLanguage='en'|'ja'|'es';
export type ConnectionProfile={native_language:ConnectionLanguage;learning_language:ConnectionLanguage};
const language=(v:unknown):ConnectionLanguage|null=>v==='en'||v==='ja'||v==='es'?v:null;
export async function previewChatgptConnection(requestId:string,owner:string){
  const d=await request('/preview',owner,{method:'POST',body:JSON.stringify({request:requestId,user_id:owner})});
  const scopes=Array.isArray(d.scopes)?d.scopes:[d.scope];
  if(d.valid!==true||!scopes.includes('flashcards:write')||scopes.some((s:unknown)=>!['flashcards:write','study:read','offline_access'].includes(String(s))))return null;
  return {studyRead:scopes.includes('study:read'),nativeLanguage:language(d.profile?.native_language),learningLanguage:language(d.profile?.learning_language)};
}
export async function confirmChatgptConnection(requestId:string,owner:string,approved:boolean,profile?:ConnectionProfile){
  const d=await request('/authorize',owner,{method:'POST',body:JSON.stringify({request:requestId,approved,user_id:owner,...(approved&&profile?{profile}:{})})});
  if(!validChatgptCallback(d.redirect))throw new Error('Invalid callback');
  return d.redirect;
}
export async function getChatgptConnectionStatus(owner:string){const d=await request('/status?user_id='+encodeURIComponent(owner),owner);return {configured:d.configured===true,linked:d.linked===true};}
export async function disconnectChatgpt(owner:string){const d=await request('/connection?user_id='+encodeURIComponent(owner),owner,{method:'DELETE'});return d.linked===false;}
