import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import { SignJWT } from 'jose';
import type { AddressInfo } from 'node:net';
import { setAccountStoreForTests } from '../src/services/accountStore.js';
import { fetchPronunciation, getPronunciationConfig, getStaticPronunciation, processOnePronunciation } from '../src/services/pronunciationWorker.js';
import pronunciationRouter from '../src/routes/pronunciation.js';
let db:PGlite, server:ReturnType<ReturnType<typeof express>['listen']>, base:string,aToken:string,bToken:string;
const jwtSecret='fixture-only-long-secret-not-production';
const config=getPronunciationConfig({PRONUNCIATION_ENABLED:'true',PRONUNCIATION_GENERATOR_ORIGIN:'https://fixture.invalid',PRONUNCIATION_GENERATOR_SECRET:'a'.repeat(43)})!;
const mp3=new Uint8Array(64);mp3.set([0x49,0x44,0x33]);
const objects=new Map<string,Uint8Array>();
const dbRpc=async(name:string,args:Record<string,unknown>={})=>{
  const keys=Object.keys(args);
  const x=await db.query<{value:any}>(`SELECT ${name}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) AS value`,Object.values(args));
  return x.rows[0].value;
};
const storeAdapter={
  rpc:async(name:string,args:Record<string,unknown>)=>{try{return {data:await dbRpc(name,args),error:null};}catch(error){return {data:null,error};}},
  storage:{from:(bucket:string)=>{
    expect(bucket).toBe('card-pronunciation-v1');
    return {upload:async(path:string,audio:Uint8Array,metadata:unknown)=>{expect(metadata).toEqual({contentType:'audio/mpeg',cacheControl:'0',upsert:false});if(objects.has(path))return {error:'duplicate'};objects.set(path,audio);return {error:null};},
      remove:async(paths:string[])=>{for(const path of paths)objects.delete(path);return {error:null};},
      createSignedUrl:async(path:string,seconds:number)=>{expect(seconds).toBe(900);return objects.has(path)?{data:{signedUrl:'https://fixture-storage.invalid/'+path},error:null}:{error:'missing'};}};
  }}
};
const status=(owner:string,card:string,language:string)=>dbRpc('pronunciation_status',{p_owner:owner,p_card:card,p_language:language});
const claim=()=>dbRpc('pronunciation_claim',{p_global_daily:40,p_global_monthly:600,p_owner_daily:20});
const complete=(job:any,ok=true)=>dbRpc('pronunciation_complete',{p_job:job.job_id,p_lease:job.lease_token,p_success:ok});
async function mint(sub:string){return new SignJWT({sub}).setProtectedHeader({alg:'HS256'}).setExpirationTime('1h').sign(new TextEncoder().encode(jwtSecret));}
async function request(path:string,token?:string,method='GET',body?:unknown){
 return fetch(base+'/api/pronunciation'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
}
beforeAll(async()=>{
 process.env.JWT_SECRET=jwtSecret;
 db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA storage;
 CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text);
 ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO anon,authenticated;
 GRANT USAGE ON SCHEMA storage TO anon,authenticated;
 CREATE POLICY wide_fixture_policy ON storage.objects FOR ALL TO anon,authenticated USING(true) WITH CHECK(true);
 CREATE TABLE public.user_flashcards(id text PRIMARY KEY,user_id text NOT NULL,en text,ja text,es text,notes text,tags text[]);
 INSERT INTO user_flashcards VALUES('old','alice','Fixture English','架空のテスト文',NULL,NULL,NULL);
 INSERT INTO user_flashcards VALUES('other','bob','Fixture English','架空のテスト文',NULL,NULL,NULL);
 INSERT INTO user_flashcards VALUES('long','alice',repeat('X',241),NULL,'Esta frase',NULL,NULL);`);
 await db.exec(await readFile(new URL('../migrations/007_pronunciation_cache.sql',import.meta.url),'utf8'));
 setAccountStoreForTests(storeAdapter as any);
 const app=express();app.use(express.json());app.use('/api/pronunciation',pronunciationRouter);
 server=await new Promise(resolve=>{const listening=app.listen(0,'127.0.0.1',()=>resolve(listening));});
 base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 aToken=await mint('alice');bToken=await mint('bob');
},30000);
afterAll(async()=>{setAccountStoreForTests(undefined);if(server)await new Promise<void>(r=>{server.close(()=>r());server.closeAllConnections();});await db?.close();delete process.env.JWT_SECRET;});
describe('durable private pronunciation jobs on isolated PostgreSQL',()=>{
 it('migrates existing sides, leaves text unchanged, and blocks direct anon/authenticated access',async()=>{
  expect((await db.query('SELECT count(*)::int AS n FROM card_pronunciation_jobs')).rows).toEqual([{n:4}]);
  expect((await db.query('SELECT en,ja FROM user_flashcards WHERE id=\'old\'')).rows).toEqual([{en:'Fixture English',ja:'架空のテスト文'}]);
  expect(await status('alice','long','en')).toEqual({status:'too_long',text:'X'.repeat(241)});
  expect(await status('alice','long','es')).toEqual({status:'unsupported',text:'Esta frase'});
  expect(await status('bob','old','en')).toBeNull();
  expect((await db.query('SELECT public FROM storage.buckets WHERE id=\'card-pronunciation-v1\'')).rows).toEqual([{public:false}]);
  await db.exec("INSERT INTO storage.objects(bucket_id,name) VALUES ('card-pronunciation-v1','private'),('other','public');");
  try{
    await db.exec('SET ROLE authenticated');
    expect((await db.query('SELECT name FROM storage.objects')).rows).toEqual([{name:'public'}]);
    await expect(db.query('SELECT * FROM card_pronunciation_jobs')).rejects.toThrow();
    await expect(db.query("SELECT pronunciation_status('alice','old','en')")).rejects.toThrow();
  }finally{await db.exec('RESET ROLE');}
 });
 it('leases a job once globally and refuses stale acknowledgement after a card side changes',async()=>{
  const first=await claim();expect(first).toHaveProperty('lease_token');
  expect(await claim()).toBeNull();
  const job=(await db.query<any>('SELECT owner_id,card_id,language FROM card_pronunciation_jobs WHERE job_id=$1',[first.job_id])).rows[0];
  const before=await db.query('SELECT job_id,language FROM card_pronunciation_jobs WHERE card_id=$1',[job.card_id]);
  await db.query('UPDATE user_flashcards SET '+job.language+'=$1 WHERE id=$2',['Updated exact phrase',job.card_id]);
  expect(await complete(first)).toBe(false);
  const after=await db.query('SELECT job_id,language FROM card_pronunciation_jobs WHERE card_id=$1',[job.card_id]);
  expect(after.rows).toHaveLength(2);
  expect(after.rows.filter((r:any)=>r.language!==job.language)).toEqual(before.rows.filter((r:any)=>r.language!==job.language));
  expect((await db.query('SELECT object_path FROM card_pronunciation_cleanup WHERE object_path=$1',[first.object_path])).rows).toEqual([{object_path:first.object_path}]);
 });
 it('generates only from server-owned rows and returns authenticated signed audio, with no cross-account duplicate reuse',async()=>{
  const synth=async(_config:any,job:any)=>{expect(['Fixture English','架空のテスト文','Updated exact phrase']).toContain(job.phrase);return mp3;};
  for(let i=0;i<4;i++)expect(await processOnePronunciation(config,synth)).toBe('ready');
  expect(await processOnePronunciation(config,synth)).toBe('idle');
  expect(objects.size).toBe(4);
  const own=await status('alice','old','en'),other=await status('bob','other','en');
  expect(own.status).toBe('ready');expect(other.object_path).not.toEqual(own.object_path);
  const denied=await request('/old/en');expect(denied.status).toBe(401);
  expect((await request('/old/en',bToken)).status).toBe(404);
  expect((await request('/old/en?user_id=bob',aToken)).status).toBe(403);
  const response=await request('/old/en',aToken);
  expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toBe('no-store');
  const json=await response.json();expect(json).toEqual({status:'ready',text:own.text,url:'https://fixture-storage.invalid/'+own.object_path,expiresIn:900});
 });
 it('reuses same-owner recordings and never retires shared paths still referenced',async()=>{
  const side=await status('alice','old','en');
  await db.query('INSERT INTO user_flashcards(id,user_id,en) VALUES($1,$2,$3)',['duplicate','alice',side.text]);
  expect(await claim()).toBeNull();
  expect((await status('alice','duplicate','en')).object_path).toBe(side.object_path);
  await db.exec("UPDATE user_flashcards SET notes='metadata only' WHERE id='old';");
  expect((await status('alice','old','en')).object_path).toBe(side.object_path);
  await db.exec("DELETE FROM user_flashcards WHERE id='old'; UPDATE card_pronunciation_cleanup SET delete_after=now()-interval '1 minute';");
  expect(await dbRpc('pronunciation_cleanup_batch')).not.toContain(side.object_path);
  await db.exec("DELETE FROM user_flashcards WHERE id='duplicate'; UPDATE card_pronunciation_cleanup SET delete_after=now()-interval '1 minute';");
  expect(await dbRpc('pronunciation_cleanup_batch')).toContain(side.object_path);
 });
 it('bounds retries, reclaims expired leases, and permits explicit own-error retry',async()=>{
  await db.exec("INSERT INTO user_flashcards(id,user_id,en) VALUES('failure','alice','Failed fixture');");
  for(let i=0;i<3;i++){const j=await claim();expect(j.phrase).toBe('Failed fixture');expect(await complete(j,false)).toBe(true);await db.exec("UPDATE card_pronunciation_jobs SET available_at=now()-interval '1 minute' WHERE card_id='failure';");}
  expect((await status('alice','failure','en')).status).toBe('error');expect(await claim()).toBeNull();
  expect(await dbRpc('pronunciation_retry',{p_owner:'bob',p_card:'failure',p_language:'en'})).toBe(false);
  expect(await dbRpc('pronunciation_retry',{p_owner:'alice',p_card:'failure',p_language:'en'})).toBe(true);
  const expired=await claim();await db.exec("UPDATE card_pronunciation_jobs SET lease_until=now()-interval '1 minute' WHERE card_id='failure';");
  const fresh=await claim();expect(fresh.lease_token).not.toEqual(expired.lease_token);expect(await complete(expired)).toBe(false);expect(await complete(fresh,true)).toBe(true);
  // Global limit is durable and bounded (minimum one).
  await db.exec("INSERT INTO user_flashcards(id,user_id,en) VALUES('quota','alice','quota fixture');");
  expect(await dbRpc('pronunciation_claim',{p_global_daily:1,p_global_monthly:600,p_owner_daily:20})).toBeNull();
  expect(await dbRpc('pronunciation_budget_available',{p_owner:'alice',p_global_daily:40,p_global_monthly:1,p_owner_daily:20})).toBe(false);
  expect(await dbRpc('pronunciation_budget_available',{p_owner:'bob',p_global_daily:40,p_global_monthly:100,p_owner_daily:20})).toBe(true);
  await dbRpc('pronunciation_prioritize',{p_owner:'bob',p_card:'quota',p_language:'en'});
  expect((await db.query("SELECT priority FROM card_pronunciation_jobs WHERE card_id='quota'")).rows).toEqual([{priority:1}]);
  await dbRpc('pronunciation_prioritize',{p_owner:'alice',p_card:'quota',p_language:'en'});
  expect((await db.query("SELECT priority FROM card_pronunciation_jobs WHERE card_id='quota'")).rows).toEqual([{priority:2}]);
 });
 it('enforces a rolling 720-hour ceiling, including attempts in a prior calendar month',async()=>{
  // At the turn of a month, a calendar reset would allow another generation.
  // The bound must survive any calendar boundary within the provider window.
  await db.exec("BEGIN; DELETE FROM card_pronunciation_attempts; UPDATE card_pronunciation_jobs SET status='error' WHERE status='pending'; INSERT INTO user_flashcards(id,user_id,en) VALUES('rolling','rolling-owner','Rolling quota fixture');");
  try{
   await db.exec("INSERT INTO card_pronunciation_attempts(lease_token,owner_id,started_at) VALUES(gen_random_uuid(),'previous-owner',now()-interval '719 hours'),(gen_random_uuid(),'expired-owner',now()-interval '721 hours');");
   // In late 31-day months the 719-hour-old fixture may not cross a calendar
   // boundary, but this assertion still verifies the actual rolling window.
   expect(await dbRpc('pronunciation_budget_available',{p_owner:'rolling-owner',p_global_daily:40,p_global_monthly:1,p_owner_daily:20})).toBe(false);
   expect(await dbRpc('pronunciation_claim',{p_global_daily:40,p_global_monthly:1,p_owner_daily:20})).toBeNull();
   expect((await db.query("SELECT owner_id FROM card_pronunciation_attempts ORDER BY started_at")).rows).toEqual([{owner_id:'previous-owner'}]);
   await db.exec("UPDATE card_pronunciation_attempts SET started_at=now()-interval '721 hours';");
   expect(await dbRpc('pronunciation_budget_available',{p_owner:'rolling-owner',p_global_daily:40,p_global_monthly:1,p_owner_daily:20})).toBe(true);
   const leased=await dbRpc('pronunciation_claim',{p_global_daily:40,p_global_monthly:1,p_owner_daily:20});
   expect(leased.phrase).toBe('Rolling quota fixture');
  }finally{await db.exec('ROLLBACK');}
 });
});
describe('generator contract',()=>{
 it('requires explicit HTTPS origin and selected secret',()=>{
  expect(config).toBeTruthy();expect(config.timeoutMs).toBe(150000);expect(getPronunciationConfig({})).toBeNull();
  expect(getPronunciationConfig({PRONUNCIATION_ENABLED:'true',PRONUNCIATION_GENERATOR_ORIGIN:'http://fixture.invalid',PRONUNCIATION_GENERATOR_SECRET:'a'.repeat(43)})).toBeNull();
  expect(getStaticPronunciation('もったいない','ja')).toBe('/assets/pronunciation-mottainai-v3.mp3');
 });
 it('uses the selected endpoint with original text; rejects non-MP3 responses',async()=>{
  const fixture={job_id:'fixture',lease_token:'test',object_path:'fixture',language:'ja' as const,phrase:' テストです。'};
  const fakeFetch=async(input:URL|string|Request,init?:RequestInit)=>{
    expect(String(input)).toBe('https://fixture.invalid/api/pronunciation-generate-ja');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer '+'a'.repeat(43));
    expect(JSON.parse(String(init?.body))).toEqual({text:fixture.phrase,language:'ja'});
    return new Response(mp3,{headers:{'Content-Type':'audio/mpeg','X-Pronunciation-Voice':'voicevox-nemo-male1-v3'}});
  };
  expect(await fetchPronunciation(config,fixture,fakeFetch as typeof fetch)).toEqual(mp3);
  for(const voice of [undefined,'kokoro-bella-v3','voicevox-nemo-female1-v3']) {
    await expect(fetchPronunciation(config,fixture,async()=>new Response(mp3,{headers:{'Content-Type':'audio/mpeg',...(voice?{'X-Pronunciation-Voice':voice}:{})}}))).rejects.toThrow('Invalid generator response');
  }
  expect(await fetchPronunciation(config,{...fixture,language:'en'},async()=>new Response(mp3,{headers:{'Content-Type':'audio/mpeg','X-Pronunciation-Voice':'kokoro-bella-v3'}}))).toEqual(mp3);
  await expect(fetchPronunciation(config,fixture,async()=>new Response('not audio',{headers:{'Content-Type':'audio/mpeg','X-Pronunciation-Voice':'voicevox-nemo-male1-v3'}}))).rejects.toThrow('Invalid MP3');
 });
});
