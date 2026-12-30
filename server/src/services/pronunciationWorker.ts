import { getAccountStore } from './accountStore.js';
import { createRequire } from 'node:module';
import type manifest from './pronunciationBankIndex.json';

export const PRONUNCIATION_BUCKET = 'card-pronunciation-v1';
export const PRONUNCIATION_MAX_BYTES = 2 * 1024 * 1024;
type Language = 'ja'|'en';
interface Claim {job_id:string; lease_token:string; object_path:string; language:Language; phrase:string;}
interface GeneratorConfig { origin: URL; secret: string; timeoutMs: number; globalDaily: number; globalMonthly: number; ownerDaily: number; }
const readNumber=(value:string|undefined,fallback:number,min:number,max:number)=> {
  const num=Number(value); return value&&Number.isInteger(num)?Math.max(min,Math.min(max,num)):fallback;
};
export function getPronunciationConfig(env=process.env):GeneratorConfig|null {
  try {
    if(env.PRONUNCIATION_ENABLED!=='true')return null;
    const origin=new URL(env.PRONUNCIATION_GENERATOR_ORIGIN||'');
    if(origin.protocol!=='https:'||origin.username||origin.password||origin.search||origin.hash||origin.pathname!=='/')return null;
    const secret=env.PRONUNCIATION_GENERATOR_SECRET||'';
    if(secret.length<32||/\s/.test(secret))return null;
    return {origin,secret,timeoutMs:readNumber(env.PRONUNCIATION_TIMEOUT_MS,150000,5000,180000),
      globalDaily:readNumber(env.PRONUNCIATION_DAILY_LIMIT,40,1,100),globalMonthly:readNumber(env.PRONUNCIATION_MONTHLY_LIMIT,100,1,600),
      ownerDaily:readNumber(env.PRONUNCIATION_OWNER_DAILY_LIMIT,20,1,60)};
  }catch{return null;}
}
// Exact authored public text only: punctuation, casing and spacing are not altered
// before synthesis. A separate static catalogue may reuse known authored recordings.
const require=createRequire(import.meta.url);
let bank:typeof manifest|undefined;
export function getStaticPronunciation(phrase:string,lang:Language):string|undefined {
  try{
    bank??=require('./pronunciationBankIndex.json');
    const entries:Record<string,Record<string,string>>|undefined=bank;
    if(lang==='ja'&&phrase==='もったいない') return '/assets/pronunciation-mottainai-v3.mp3';
    if(Object.hasOwn(entries?.[lang]??{},phrase)){
      const name=entries![lang][phrase];
      if(/^[a-zA-Z0-9._-]+\.mp3$/.test(name))return '/assets/pronunciation-v3/'+lang+'/'+name;
    }
  }catch{/* A missing manifest cannot break generation; generate instead. */}
  return undefined;
}
export async function fetchPronunciation(config:GeneratorConfig,job:Claim,request=fetch):Promise<Uint8Array> {
  if(!['en','ja'].includes(job.language)||!job.phrase.trim()||[...job.phrase].length>240)throw Error('Unsupported request');
  const response=await request(new URL('/api/pronunciation-generate-'+job.language,config.origin),{
    method:'POST',redirect:'error',headers:{Authorization:'Bearer '+config.secret,'Content-Type':'application/json','Accept':'audio/mpeg'},
    body:JSON.stringify({text:job.phrase,language:job.language}),signal:AbortSignal.timeout(config.timeoutMs)
  });
  const length=Number(response.headers.get('content-length')||0);
  const expectedVoice=job.language==='ja'?'voicevox-nemo-male1-v3':'kokoro-bella-v3';
  if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='audio/mpeg'||response.headers.get('x-pronunciation-voice')!==expectedVoice||length>PRONUNCIATION_MAX_BYTES||!response.body){
    await response.body?.cancel().catch(()=>{});
    throw Error('Invalid generator response');
  }
  const reader=response.body.getReader(), chunks:Uint8Array[]=[];let total=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>PRONUNCIATION_MAX_BYTES)throw Error('Audio response too large');
      chunks.push(value);
    }
  }finally{await reader.cancel().catch(()=>{});}
  const audio=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){audio.set(chunk,offset);offset+=chunk.byteLength;}
  // Basic MP3 signature, not just a MIME claim; no model HTML/errors are stored.
  if(audio.length<32||!((audio[0]===0x49&&audio[1]===0x44&&audio[2]===0x33)||(audio[0]===0xff&&(audio[1]&0xe0)===0xe0)))throw Error('Invalid MP3');
  return audio;
}
async function cleanRetiredAudio(){
  const db=getAccountStore();
  const {data,error}=await db.rpc('pronunciation_cleanup_batch');
  if(error)throw Error('Cleanup list unavailable');
  if(!Array.isArray(data)||!data.length)return;
  // Paths have no live references; each stale lease is unique and never reused.
  const paths=data.filter(x=>typeof x==='string'&&/^[a-f0-9]{32}\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.mp3$/.test(x));
  if(!paths.length)return;
  const removed=await db.storage.from(PRONUNCIATION_BUCKET).remove(paths);
  if(removed.error)throw Error('Cleanup unavailable');
  const deleted=await db.from('card_pronunciation_cleanup').delete().in('object_path',paths);
  if(deleted.error)throw Error('Cleanup acknowledgement unavailable');
}
export async function processOnePronunciation(config:GeneratorConfig,generate=fetchPronunciation):Promise<'idle'|'ready'|'failed'> {
  const db=getAccountStore();
  const {data,error}=await db.rpc('pronunciation_claim',{p_global_daily:config.globalDaily,p_global_monthly:config.globalMonthly,p_owner_daily:config.ownerDaily});
  if(error)throw Error('Claim unavailable');
  if(!data)return 'idle';
  const job=data as Claim;
  const finish=async(success:boolean,staticUrl?:string)=>{
    const completed=await db.rpc('pronunciation_complete',{p_job:job.job_id,p_lease:job.lease_token,p_success:success,p_static_url:staticUrl??null});
    if(completed.error)throw Error('Completion unavailable');
    return completed.data===true;
  };
  try{
    const staticUrl=getStaticPronunciation(job.phrase,job.language);
    if(staticUrl){await finish(true,staticUrl);return 'ready';}
    const audio=await generate(config,job);
    // No browser can write this service-role-only bucket. Lease-specific paths
    // prevent stale uploads and do not contain the phrase or raw account ID.
    const stored=await db.storage.from(PRONUNCIATION_BUCKET).upload(job.object_path,audio,{contentType:'audio/mpeg',cacheControl:'0',upsert:false});
    if(stored.error)throw Error('Storage write unavailable');
    if(!await finish(true)) {
      // Card was edited/deleted or lease expired while generation was in flight.
      // SQL retirement queue provides a second cleanup attempt if this fails.
      await db.storage.from(PRONUNCIATION_BUCKET).remove([job.object_path]);
    }
    return 'ready';
  }catch{
    // Do not log request content, signed URLs, credentials or provider responses.
    try{await finish(false);}catch{/* Lease expiry restores a durable job. */}
    return 'failed';
  }
}
let running=false;
let nextRun=0;
let retryTimer:ReturnType<typeof setTimeout>|undefined;
// An opportunistic bounded worker: no continuous poller. Startup, a new save,
// and authenticated status requests wake it; jobs survive process sleep/restart.
export function wakePronunciationWorker(){
  const config=getPronunciationConfig();
  if(!config||running||Date.now()<nextRun)return;
  running=true;
  const run=async()=>{
    let retry=false;
    try{
      try{await cleanRetiredAudio();}catch{console.warn('Pronunciation cleanup deferred');}
      const stopAt=Date.now()+3*60_000;
      for(let n=0;n<20&&Date.now()<stopAt;n++){
        const result=await processOnePronunciation(config);
        if(result==='idle')break;
        if(result==='failed')retry=true;
      }
    }catch{console.warn('Pronunciation worker deferred');}
    finally{
      running=false;nextRun=Date.now()+4000;
      // One delayed wake for a transient failure. The persistent queue handles
      // the remainder on the next genuine app request or server startup.
      if(retry&&!retryTimer){
        retryTimer=setTimeout(()=>{retryTimer=undefined;wakePronunciationWorker();},45000);
        retryTimer.unref?.();
      }
    }
  };
  void run();
}
