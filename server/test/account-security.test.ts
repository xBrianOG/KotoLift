import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import express from 'express';
import { SignJWT } from 'jose';
import type { AddressInfo } from 'node:net';
import { getJwtSigningSecret, requireSession, authenticatedUserId, verifyAuthenticatedSession } from '../src/services/sessionAuth.js';
import { authMiddleware } from '../src/middleware/auth.js';
import { privateAudioCacheKey } from '../src/services/privateAudioCache.js';
import { IMMERSION_PREVIEW_ORIGIN, makeGoogleState, verifyGoogleFlow, verifyGoogleState } from '../src/services/oauthState.js';
import { setAccountStoreForTests } from '../src/services/accountStore.js';
import flashcards from '../src/routes/flashcards.js';
import progress from '../src/routes/progress.js';
import categories from '../src/routes/categories.js';
import vocabulary from '../src/routes/vocabulary.js';
import video from '../src/routes/video.js';
import transcript from '../src/routes/transcript.js';
import transcribe from '../src/routes/transcribe.js';
import vercelVideoAnalyze from '../../api/video/analyze.js';
import vercelVideoTranslate from '../../api/video/translate.js';

const secret = 'fixture-only-not-a-production-credential-32bytes';
const key = new TextEncoder().encode(secret);
const A = 'fixture-account-a', B = 'fixture-account-b';
const fixtureCards = () => [{ id:'a-card',user_id:A,source_lang:'ja',ja:'A',en:'a',es:null,created_at:'2025-01-01' },{ id:'b-card',user_id:B,source_lang:'ja',ja:'B',en:'b',es:null,created_at:'2025-01-01' }];
let tables: Record<string, any[]>;
let base: string, aToken: string, bToken: string;
let server: ReturnType<ReturnType<typeof express>['listen']>;

// Deterministic Supabase fixture; no real URI, token, or credentials are loaded.
function fakeStore() {
  const query = (table: string) => {
    const rows = tables[table] || (tables[table]=[]), predicates: Array<(r:any)=>boolean> = [];
    let action='select', values: any, low=0, high=Infinity, single=false, allowMissing=false;
    const execute = () => {
      let result = rows.filter(r=>predicates.every(p=>p(r)));
      if (action==='insert') { const row={...(table==='email_users' ? {id:'new-fixture-account'}:{}),...values}; rows.push(row); result=[row]; }
      if (action==='update') { result.forEach(r=>Object.assign(r,values)); }
      if (action==='delete') { for (const row of result) rows.splice(rows.indexOf(row),1); if(table==='study_categories')tables.study_vocabulary_categories=tables.study_vocabulary_categories.filter(r=>!result.some(c=>c.id===r.category_id&&c.owner_id===r.owner_id)); }
      if (action==='upsert') { const row={...values}; const prior=rows.find(r=>r.owner_id===row.owner_id&&r.category_id===row.category_id&&r.vocabulary_id===row.vocabulary_id); if(!prior) rows.push(row); result=[prior||row]; }
      result=result.slice(low,high+1).map(r=>({...r}));
      return {data:single?(result[0]??null):result,error:single&&!allowMissing&&!result.length?{code:'PGRST116'}:null};
    };
    const q:any = { select:()=>q, eq:(k:string,v:any)=>{predicates.push(r=>r[k]===v);return q;}, not:(k:string,_op:string,v:any)=>{predicates.push(r=>r[k]!==v);return q;}, order:()=>q, range:(a:number,b:number)=>{low=a;high=b;return q;}, insert:(v:any)=>{action='insert'; values=v;return q;}, update:(v:any)=>{action='update'; values=v;return q;}, delete:()=>{action='delete';return q;}, upsert:(v:any)=>{action='upsert';values=v;return q;}, single:()=>{single=true;return q;},maybeSingle:()=>{single=true;allowMissing=true;return q;},then:(resolve:any,reject:any)=>Promise.resolve(execute()).then(resolve,reject)};
    return q;
  };
  const word = (owner:string|null,id:string) => {const w=tables.vocabulary.find(x=>x.id===id); if(!w)return null;return {...w,categories:tables.study_categories.filter(c=>c.owner_id===owner&&tables.study_vocabulary_categories.some(a=>a.owner_id===owner&&a.vocabulary_id===id&&a.category_id===c.id)).map(c=>c.name)};};
  return {from:query,rpc:async (name:string,p:any)=>({error:null,data:name==='account_vocabulary_word'?word(p.p_owner,p.p_word_id):tables.vocabulary.map(v=>word(p.p_owner,v.id)).filter(v=>!p.p_category||v.categories.includes(p.p_category))})};
}
async function tokenFor(sub: string, options: { expired?: boolean; noExp?:boolean; badSecret?:boolean; algorithm?:string } = {}) {
  let builder = new SignJWT({ sub }).setProtectedHeader({ alg: options.algorithm || 'HS256' }).setIssuedAt();
  if (!options.noExp) builder = builder.setExpirationTime(options.expired ? Math.floor(Date.now()/1000)-30 : '2h');
  return builder.sign(options.badSecret ? new TextEncoder().encode('fake-other-signature-not-a-real-key') : key);
}
async function request(path:string, token?:string, method='GET', body?:unknown) {
  const headers: Record<string,string> = {}; if(token)headers.Authorization=`Bearer ${token}`; if(body!==undefined)headers['Content-Type']='application/json';
  const r=await fetch(`${base}${path}`,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}); return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};
}
beforeEach(async()=>{
  vi.stubEnv('JWT_SECRET',secret);
  vi.stubEnv('SUPABASE_URL','https://fixture.invalid'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fixture-service-role');
  vi.stubEnv('GOOGLE_CLIENT_ID','fixture-google-id'); vi.stubEnv('GOOGLE_CLIENT_SECRET','fixture-google-secret');
  vi.stubEnv('GOOGLE_REDIRECT_URI','https://fixture.invalid/api/auth/google/callback'); vi.stubEnv('APP_URL','https://fixture-app.invalid');
  aToken=await tokenFor(A);bToken=await tokenFor(B);
  tables={email_users:[{id:A,email:'fixture-a@example.invalid',google_id:'fixture-subject-a',name:'A'},{id:B,email:'fixture-b@example.invalid',google_id:null,name:'B',password_hash:'fake-hash'}],user_flashcards:fixtureCards(),user_progress:[{id:'p-a',user_id:A,lesson_id:'l1',completed_at:'2026-01-01T00:00:00Z',xp_earned:20},{id:'p-b',user_id:B,lesson_id:'l1',completed_at:'2026-01-01T00:00:00Z',xp_earned:90}],study_categories:[],study_vocabulary_categories:[],vocabulary:[{id:'w1',word:'fixture',categories:['old global private label']}]};
  setAccountStoreForTests(fakeStore() as any);
  const app=express();app.use(express.json());const authRouter=(await import('../src/routes/auth.js')).default;app.use('/auth',authRouter);app.get('/legacy-session',authMiddleware,(req:any,res)=>{res.json({userId:req.userId});});app.get('/session',requireSession,(req,res)=>{res.json({userId:authenticatedUserId(req)});});app.use('/cards',flashcards);app.use('/progress',progress);app.use('/categories',categories);app.use('/vocabulary',vocabulary);app.use('/video',video);app.use('/transcript',transcript);app.use('/transcribe',transcribe);
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async()=>{ await new Promise<void>(resolve=>{server.close(()=>resolve());server.closeAllConnections();});setAccountStoreForTests(undefined);vi.restoreAllMocks();vi.unstubAllEnvs(); });

describe('Verified bearer sessions',()=>{
  it('rejects missing, invalid, expired, missing expiration, forged and wrong algorithm tokens',async()=>{
    const tokens=[undefined,'junk',await tokenFor(A,{expired:true}),await tokenFor(A,{noExp:true}),await tokenFor(A,{badSecret:true}),await tokenFor(A,{algorithm:'HS384'}),await tokenFor('')];
    for (const token of tokens) expect((await request('/session',token)).status).toBe(401);
  });
  it('fails closed without explicit secret or with published legacy default',async()=>{
    vi.stubEnv('JWT_SECRET','');expect(()=>getJwtSigningSecret()).toThrow();expect((await request('/session',aToken)).status).toBe(503);
    vi.stubEnv('JWT_SECRET','kotolift-dev-secret-change-in-prod');expect((await request('/session',aToken)).status).toBe(503);
  });
  it('blocks disabled video routes and shared admin operations even for valid accounts',async()=>{
    const routes=[['/video/analyze','POST'],['/video/translate','POST'],['/transcript/fixture','GET'],['/transcript/cookies','POST'],['/transcript/cookies/status','GET'],['/transcript/cookies','DELETE'],['/transcript/cache/clear','POST'],['/transcribe/fixture','GET']];
    for (const [path,method] of routes) {
      expect((await request(path,undefined,method)).status).toBe(503);
      expect((await request(path,aToken,method)).status).toBe(503);
    }
    for(const handler of [vercelVideoAnalyze,vercelVideoTranslate]) {
      const res:any={setHeader:vi.fn(),status:vi.fn(),json:vi.fn()};res.status.mockReturnValue(res);await handler({method:'POST',body:{}},res);expect(res.status).toHaveBeenCalledWith(503);
    }
  });
  it('only accepts its verified account and prevents sensitive responses from being cached',async()=>{
    expect(await request('/session',aToken)).toMatchObject({status:200,body:{userId:A},cache:'no-store'});
    expect((await request('/session?user_id='+B,aToken)).status).toBe(403);
  });
  it('denies the old unconditional dev bypass on legacy usage routes',async()=>{
    for (const token of [undefined,'dev-token-123','invalid']) expect((await request('/legacy-session',token)).status).toBe(401);
    expect((await request('/legacy-session',bToken)).body.userId).toBe(B);
  });
  it('isolates private audio cache keys across accounts and requests',()=>{
    const a=privateAudioCacheKey(A,'same fixture text','ja:auto',0.9,'tts-1');
    expect(a).toMatch(/^[a-f0-9]{64}$/);expect(privateAudioCacheKey(B,'same fixture text','ja:auto',0.9,'tts-1')).not.toBe(a);
    expect(privateAudioCacheKey(A,'other fixture text','ja:auto',0.9,'tts-1')).not.toBe(a);expect(privateAudioCacheKey(A,'same fixture text','ja:voice',0.9,'tts-1')).not.toBe(a);
  });
  it('uses short-lived signed OAuth state, never as an app bearer',async()=>{
    const nonce='a'.repeat(64), state=await makeGoogleState(nonce);
    expect(await verifyGoogleState(state)).toBe(nonce);expect(await verifyAuthenticatedSession(state)).toBeNull();
    expect(await verifyGoogleState(undefined)).toBeNull();expect(await verifyGoogleState(state.slice(0,-2)+'xx')).toBeNull();
    const expired=await new SignJWT({nonce,purpose:'google-oauth-callback'}).setProtectedHeader({alg:'HS256'}).setIssuer('sumitomo-benkyou').setAudience('google-oauth-callback').setIssuedAt(Math.floor(Date.now()/1000)-700).setExpirationTime(Math.floor(Date.now()/1000)-100).sign(key);
    expect(await verifyGoogleState(expired)).toBeNull();expect(await verifyGoogleState(aToken)).toBeNull();
  });
});
describe('Two-account HTTP route isolation',()=>{
  it('denies no-token requests and spoofed ownership for cards, progress, categories and word mutations',async()=>{
    for(const [path,method,body] of [['/cards','GET'],['/progress','GET'],['/categories','GET'],['/vocabulary/w1/categories','POST',{category:'x'}]] as [string,string,unknown?][])expect((await request(path,undefined,method,body)).status).toBe(401);
    expect((await request('/cards?user_id='+B,aToken)).status).toBe(403);
    expect((await request('/cards',aToken,'POST',{user_id:B,ja:'x',en:'x'})).status).toBe(403);
    expect((await request('/progress?user_id='+B,aToken)).status).toBe(403);
  });
  it('lists, creates, reads, changes and deletes only owned cards; labels collection identity',async()=>{
    expect(await request('/cards',aToken)).toMatchObject({status:200,body:{userId:A,flashcards:[{id:'a-card'}]}});
    const created=await request('/cards',aToken,'POST',{ja:'fixture',en:'word',source_lang:'ja'});expect(created.status).toBe(200);const id=created.body.flashcard.id;expect(created.body.flashcard.user_id).toBe(A);
    expect((await request('/cards/'+id,aToken)).status).toBe(200);expect((await request('/cards/'+id,bToken)).status).toBe(404);
    expect((await request('/cards/'+id,bToken,'PUT',{ja:'unauthorized'})).status).toBe(404);expect((await request('/cards/'+id,bToken,'DELETE')).status).toBe(404);
    expect((await request('/cards/'+id,aToken,'PUT',{ja:'updated'})).body.flashcard.ja).toBe('updated');expect((await request('/cards/'+id,aToken,'DELETE')).status).toBe(200);expect(tables.user_flashcards.some(r=>r.id==='b-card')).toBe(true);
  });
  it('reads legacy lesson progress by owner and disables unsupported writes without changing either account',async()=>{
    expect((await request('/progress',aToken)).body.progress.map((r:any)=>r.id)).toEqual(['p-a']);
    expect((await request('/progress/stats',aToken)).body.stats).toEqual({lessonsCompleted:1,totalXp:20,vocabularyLearned:0});
    expect((await request('/progress/stats',bToken)).body.stats.totalXp).toBe(90);
    expect((await request('/progress/lesson/l1',aToken,'POST',{status:'completed',xp_earned:30})).status).toBe(503);
    expect((await request('/progress/vocabulary/w1',aToken,'POST',{learned:true})).status).toBe(503);
    expect((await request('/progress/vocabulary/learned',aToken)).status).toBe(503);
    expect(tables.user_progress.map(r=>r.xp_earned)).toEqual([20,90]);
  });
  it('isolates category names, assignments, public dictionary responses and category deletes',async()=>{
    const a=await request('/categories',aToken,'POST',{name:'Private A'}),b=await request('/categories',bToken,'POST',{name:'Private B'});expect(a.status).toBe(200);expect(b.status).toBe(200);
    const aId=a.body.category.id;
    expect((await request('/categories',aToken)).body.categories.map((x:any)=>x.name)).toEqual(['Private A']);
    expect((await request('/categories/'+aId,bToken,'PUT',{name:'wrong'})).status).toBe(404);expect((await request('/categories/'+aId,bToken,'DELETE')).status).toBe(404);
    expect((await request('/vocabulary/w1/categories',bToken,'POST',{category:'Private A'})).status).toBe(404);
    expect((await request('/vocabulary/w1/categories',aToken,'POST',{category:'Private A'})).body.vocabulary.categories).toEqual(['Private A']);
    expect((await request('/vocabulary/w1/categories',bToken,'POST',{category:'Private B'})).body.vocabulary.categories).toEqual(['Private B']);
    expect((await request('/vocabulary/w1')).body.vocabulary.categories).toEqual([]);
    expect((await request('/vocabulary?category=Private%20A',bToken)).body.vocabulary).toEqual([]);
    expect((await request('/vocabulary/w1/categories/Private%20A',aToken,'DELETE')).body.vocabulary.categories).toEqual([]);
    expect((await request('/categories/'+aId,aToken,'DELETE')).status).toBe(200);
    expect((await request('/vocabulary/w1',bToken)).body.vocabulary.categories).toEqual(['Private B']);
  });
});


describe('Google provider callback on isolated HTTP server',()=>{
  it('requires a valid initiation nonce and rejects missing/tampered callback state before provider requests', async()=>{
    expect((await request('/auth/google',undefined,'POST',{})).status).toBe(400);
    const nonce='a'.repeat(64),result=await request('/auth/google',undefined,'POST',{nonce});
    expect(result.status).toBe(200);expect(result.body.stateBound).toBe(true);
    const authUrl=new URL(result.body.authUrl);expect(authUrl.hostname).toBe('accounts.google.com');expect(await verifyGoogleState(authUrl.searchParams.get('state'))).toBe(nonce);
    for (const query of ['code=fixture-code','state=bad&code=fixture-code']) {
      const callback=await fetch(`${base}/auth/google/callback?${query}`,{redirect:'manual'});
      expect(callback.status).toBe(302);expect(new URLSearchParams(new URL(callback.headers.get('location')!).hash.slice(1)).get('auth_error')).toBe('invalid_state');
    }
    const state=await makeGoogleState(nonce),cancel=await fetch(`${base}/auth/google/callback?state=${encodeURIComponent(state)}&error=access_denied`,{redirect:'manual'});const fragment=new URLSearchParams(new URL(cancel.headers.get('location')!).hash.slice(1));expect(fragment.get('auth_error')).toBe('access_denied');expect(fragment.get('auth_state')).toBe(nonce);
  });
  it.each([IMMERSION_PREVIEW_ORIGIN, 'https://fixture-app.invalid', 'https://evil.vercel.app', IMMERSION_PREVIEW_ORIGIN + '.evil.invalid'])('binds only the exact preview origin in the real initiation and cancellation flow (%s)', async(origin)=>{
    const nonce='d'.repeat(64);
    const started=await fetch(base+'/auth/google',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({nonce,redirectTo:'https://evil.invalid'})});
    expect(started.status).toBe(200);
    const result=await started.json();
    const state=new URL(result.authUrl).searchParams.get('state')!;
    const expected=origin===IMMERSION_PREVIEW_ORIGIN?IMMERSION_PREVIEW_ORIGIN:'https://fixture-app.invalid';
    expect((await verifyGoogleFlow(state))?.previewOrigin).toBe(origin===IMMERSION_PREVIEW_ORIGIN?origin:undefined);
    const canceled=await fetch(base+'/auth/google/callback?state='+encodeURIComponent(state)+'&error=access_denied&redirectTo=https://evil.invalid',{redirect:'manual'});
    const url=new URL(canceled.headers.get('location')!);
    expect(url.origin).toBe(expected);
    expect(url.search).toBe('');
    expect(new URLSearchParams(url.hash.slice(1)).get('auth_state')).toBe(nonce);
  });
  it('returns a verified account token only to the signed preview destination', async()=>{
    const realFetch=globalThis.fetch;
    vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
      const url=String(input);if(url==='https://oauth2.googleapis.com/token')return new Response(JSON.stringify({access_token:'fixture-provider-token'}));
      if(url==='https://www.googleapis.com/oauth2/v2/userinfo')return new Response(JSON.stringify({id:'fixture-subject-a',email:'fixture-a@example.invalid',verified_email:true,name:'Provider A'}));
      if(!url.startsWith(base))throw Error('Unexpected non-fixture request');return realFetch(input,init);
    });
    const nonce='e'.repeat(64);
    const started=await fetch(base+'/auth/google',{method:'POST',headers:{'Content-Type':'application/json',Origin:IMMERSION_PREVIEW_ORIGIN},body:JSON.stringify({nonce})});
    const result=await started.json();
    const state=new URL(result.authUrl).searchParams.get('state')!;
    const r=await fetch(base+'/auth/google/callback?state='+encodeURIComponent(state)+'&code=fixture-code',{redirect:'manual'});
    const url=new URL(r.headers.get('location')!);
    expect(url.origin).toBe(IMMERSION_PREVIEW_ORIGIN);expect(url.search).toBe('');
    const fragment=new URLSearchParams(url.hash.slice(1));
    expect(fragment.get('auth_state')).toBe(nonce);
    expect((await verifyAuthenticatedSession(fragment.get('auth_token')!))?.sub).toBe(A);
    const forged=await new SignJWT({nonce,purpose:'google-oauth-callback',previewOrigin:'https://evil.invalid'}).setProtectedHeader({alg:'HS256'}).setIssuer('sumitomo-benkyou').setAudience('google-oauth-callback').setIssuedAt().setExpirationTime('10m').sign(key);
    const rejected=await fetch(base+'/auth/google/callback?state='+encodeURIComponent(forged)+'&code=fixture-code',{redirect:'manual'});
    const bad=new URL(rejected.headers.get('location')!);
    expect(bad.origin).toBe('https://fixture-app.invalid');expect(new URLSearchParams(bad.hash.slice(1)).has('auth_token')).toBe(false);
  });
  it('keeps linked provider subject and app ID, returns only a fragment token, and verifies via bearer without echo', async()=>{
    const realFetch=globalThis.fetch;vi.spyOn(globalThis,'fetch').mockImplementation(async (input,init)=>{
      const url=String(input);if(url==='https://oauth2.googleapis.com/token')return new Response(JSON.stringify({access_token:'fixture-provider-token'}));
      if(url==='https://www.googleapis.com/oauth2/v2/userinfo')return new Response(JSON.stringify({id:'fixture-subject-a',email:'changed@example.invalid',verified_email:true,name:'Provider A'}));
      if(!url.startsWith(base))throw Error('Unexpected non-fixture request');return realFetch(input,init);
    });
    const nonce='b'.repeat(64),state=await makeGoogleState(nonce);const r=await fetch(`${base}/auth/google/callback?state=${encodeURIComponent(state)}&code=fixture-code`,{redirect:'manual'});
    expect(r.status).toBe(302);const url=new URL(r.headers.get('location')!);expect(url.search).toBe('');const f=new URLSearchParams(url.hash.slice(1));expect(f.get('auth_state')).toBe(nonce);const token=f.get('auth_token')!;
    expect((await verifyAuthenticatedSession(token))?.sub).toBe(A);expect(tables.email_users.find(x=>x.id===A).email).toBe('fixture-a@example.invalid');
    const verified=await request('/auth/google/verify',token);expect(verified.body.user.id).toBe(A);expect(verified.body.token).toBeUndefined();
  });
  it.each([{id:'attacker-provider',email:'fixture-a@example.invalid',verified_email:true,expected:'link_required'}, {id:'new-provider',email:'fixture-b@example.invalid',verified_email:true,expected:'link_required'}, {id:'new-provider',email:'new@example.invalid',verified_email:false,expected:'auth_failed'}])('never autolinks an unverified/mismatched identity',async(provider)=>{
    const realFetch=globalThis.fetch;vi.spyOn(globalThis,'fetch').mockImplementation(async(input,init)=>{
      const url=String(input);if(url==='https://oauth2.googleapis.com/token')return new Response(JSON.stringify({access_token:'fixture-provider-token'}));
      if(url==='https://www.googleapis.com/oauth2/v2/userinfo')return new Response(JSON.stringify(provider));
      if(!url.startsWith(base))throw Error('Unexpected non-fixture request');return realFetch(input,init);
    });
    const old=JSON.stringify(tables.email_users);const state=await makeGoogleState('c'.repeat(64));
    const r=await fetch(`${base}/auth/google/callback?state=${encodeURIComponent(state)}&code=fixture-code`,{redirect:'manual'});const f=new URLSearchParams(new URL(r.headers.get('location')!).hash.slice(1));expect(f.get('auth_error')).toBe(provider.expected);expect(f.has('auth_token')).toBe(false);expect(JSON.stringify(tables.email_users)).toBe(old);
  });
});
