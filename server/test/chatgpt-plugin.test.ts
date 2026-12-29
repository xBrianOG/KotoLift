import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import express from 'express';
import { readFile } from 'node:fs/promises';
import { createHash,randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { SignJWT } from 'jose';
import { PGlite } from '@electric-sql/pglite';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createChatgptPluginRouter,saveCardSchema } from '../src/integrations/chatgptMcp.js';
import { getChatgptConfig,FLASHCARD_SCOPE,OFFLINE_SCOPE,CHATGPT_CLIENT_ID,type ChatgptConfig } from '../src/integrations/chatgptConfig.js';
import { setAccountStoreForTests } from '../src/services/accountStore.js';
import { hashCredential } from '../src/integrations/chatgptOAuth.js';
const secret='fixture-only-long-secret-not-production';
const clientSecret='a'.repeat(43);
const A='fixture-a',B='fixture-b';
const registeredRedirect='https://chatgpt.com/connector/oauth/fixture-only';
let db:PGlite,server:ReturnType<ReturnType<typeof express>['listen']>,base:string,config:ChatgptConfig,aToken:string,bToken:string;
const buf=()=>randomBytes(32).toString('base64url');
async function mint(sub:string){return new SignJWT({sub}).setProtectedHeader({alg:'HS256'}).setExpirationTime('1h').sign(new TextEncoder().encode(secret));}
// Tiny test-only PostgREST adapter backed by real isolated PostgreSQL (no hosted data or credentials).
function storeAdapter(){
  function from(table:string){let operation='select',fields='*',values:Record<string,unknown>={},single=false;const where:string[]=[],params:unknown[]=[];const param=(x:unknown)=>{params.push(x);return `$${params.length}`;};
    const q={select:(f='*')=>{fields=f;return q;},insert:(v:Record<string,unknown>)=>{operation='insert';values=v;return q;},delete:()=>{operation='delete';return q;},eq:(k:string,v:unknown)=>{where.push(`${k}=${param(v)}`);return q;},gt:(k:string,v:unknown)=>{where.push(`${k}>${param(v)}`);return q;},lt:(k:string,v:unknown)=>{where.push(`${k}<${param(v)}`);return q;},maybeSingle:()=>{single=true;return q;},then:(resolve:(v:unknown)=>void,reject:(e:unknown)=>void)=>{
      const filter=where.length?' WHERE '+where.join(' AND '):'';let sql=`SELECT ${fields} FROM ${table}${filter}`;
      if(operation==='insert'){sql=`INSERT INTO ${table} (${Object.keys(values).join(',')}) VALUES (${Object.values(values).map(v=>param(v)).join(',')}) RETURNING *`;}
      if(operation==='delete')sql=`DELETE FROM ${table}${filter} RETURNING *`;
      db.query(sql,params).then(v=>resolve({data:single?v.rows[0]??null:v.rows,error:null})).catch(e=>resolve({data:null,error:e})).catch(reject);
    }};return q;
  }
  return {from,rpc:async(name:string,args:Record<string,unknown>)=>{try{const keys=Object.keys(args);const result=await db.query(`SELECT ${name}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) AS value`,Object.values(args).map((v)=>typeof v==='object'&&v!==null&&!Array.isArray(v)?JSON.stringify(v):v));return {data:(result.rows[0] as {value:unknown})?.value,error:null};}catch(error){return {data:null,error};}}};
}
async function http(path:string,options:RequestInit={}) {return fetch(base+path,{redirect:'manual',...options});}
async function userRequest(path:string,token:string,method='GET',body?:unknown){return http('/api/chatgpt'+path,{method,headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});}
async function tokenRequest(params:Record<string,string>){return http('/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:config.client.client_id,client_secret:clientSecret,...params})});}
async function authorize(ownerToken:string,approve=true){
  const consentOwner=ownerToken===aToken?A:B;
  const verifier=buf(),challenge=createHash('sha256').update(verifier).digest('base64url'),state=buf();
  const init=await http('/authorize?'+new URLSearchParams({response_type:'code',client_id:config.client.client_id,redirect_uri:registeredRedirect,scope:`${FLASHCARD_SCOPE} ${OFFLINE_SCOPE}`,state,code_challenge:challenge,code_challenge_method:'S256',resource:config.resource.href}));
  expect(init.status).toBe(302);const uri=new URL(init.headers.get('location')!);expect(uri.origin).toBe('https://fixture-app.invalid');expect(uri.hash.startsWith('#connect-chatgpt?request=')).toBe(true);const request=new URLSearchParams(uri.hash.split('?')[1]).get('request')!;
  expect((await userRequest('/preview',ownerToken,'POST',{request,user_id:consentOwner})).status).toBe(200);
  expect((await userRequest('/authorize',ownerToken,'POST',{request,approved:approve,user_id:ownerToken===aToken?B:A})).status).toBe(403);
  const finish=await userRequest('/authorize',ownerToken,'POST',{request,approved:approve,user_id:consentOwner});expect(finish.status).toBe(200);const callback=new URL((await finish.json()).redirect);expect(callback.origin).toBe('https://chatgpt.com');expect(callback.searchParams.get('state')).toBe(state);
  expect((await userRequest('/authorize',ownerToken,'POST',{request,approved:true,user_id:consentOwner})).status).toBe(400);
  return {verifier,code:callback.searchParams.get('code'),error:callback.searchParams.get('error'),request};
}
async function exchange(code:string,verifier:string){return tokenRequest({grant_type:'authorization_code',code,code_verifier:verifier,redirect_uri:registeredRedirect,resource:config.resource.href});}
async function clientFor(token:string){const client=new Client({name:'fixture',version:'1.0.0'});await client.connect(new StreamableHTTPClientTransport(config.resource,{requestInit:{headers:{Authorization:'Bearer '+token}}}));return client;}
let accessA:string,refreshA:string,accessB:string;
beforeAll(async()=>{
  process.env.JWT_SECRET=secret;
  db=new PGlite();await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE TABLE public.email_users(id text PRIMARY KEY); INSERT INTO email_users VALUES ('${A}'),('${B}'); CREATE TABLE public.user_flashcards(id text PRIMARY KEY,user_id text NOT NULL,front text,back text,ja text,en text,es text,source_lang text,notes text,tags text[],category text,created_at timestamptz NOT NULL DEFAULT now()); CREATE TABLE public.study_preferences(user_id text,key text,value jsonb,PRIMARY KEY(user_id,key)); INSERT INTO study_preferences VALUES ('${A}','secondaryLang','"ja"'),('${B}','secondaryLang','"en"'); INSERT INTO user_flashcards(id,user_id,front,ja,en,source_lang) VALUES('existing-b','${B}','Secret phrase','秘密','Secret phrase','en');`);
  await db.exec(await readFile(new URL('../migrations/006_chatgpt_plugin.sql',import.meta.url),'utf8'));
  setAccountStoreForTests(storeAdapter() as any);
  const app=express();server=await new Promise(resolve=>{const listening=app.listen(0,'127.0.0.1',()=>resolve(listening));});base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  config={issuer:new URL(base+'/'),resource:new URL(base+'/mcp'),app:new URL('https://fixture-app.invalid/'),client:{client_id:CHATGPT_CLIENT_ID,client_secret:clientSecret,redirect_uris:[registeredRedirect],client_name:'ChatGPT',token_endpoint_auth_method:'client_secret_post',grant_types:['authorization_code','refresh_token'],response_types:['code']}};
  app.use(createChatgptPluginRouter(config));aToken=await mint(A);bToken=await mint(B);
},30000);
afterAll(async()=>{setAccountStoreForTests(undefined);if(server)await new Promise<void>(r=>{server.close(()=>r());server.closeAllConnections();});await db?.close();delete process.env.JWT_SECRET;});
describe('direct ChatGPT plugin with real isolated database and official MCP client',()=>{
  it('fails closed until enabled with valid exact redirect and a long random secret',()=>{expect(getChatgptConfig({})).toBeNull();expect(getChatgptConfig({CHATGPT_PLUGIN_ENABLED:'true',CHATGPT_PLUGIN_ISSUER:'https://example.invalid/',CHATGPT_PLUGIN_REDIRECT_URI:'https://evil.invalid/',CHATGPT_PLUGIN_CLIENT_SECRET:clientSecret})).toBeNull();expect(getChatgptConfig({CHATGPT_PLUGIN_ENABLED:'true',CHATGPT_PLUGIN_ISSUER:'https://example.invalid/',CHATGPT_PLUGIN_REDIRECT_URI:registeredRedirect,CHATGPT_PLUGIN_CLIENT_SECRET:clientSecret})).not.toBeNull();});
  it('publishes metadata, denies unauthorized/ordinary app tokens, and rejects invalid redirect',async()=>{
    const meta=await(await http('/.well-known/oauth-protected-resource/mcp')).json();expect(meta.resource).toBe(config.resource.href);
    const oauth=await(await http('/.well-known/oauth-authorization-server')).json();expect(oauth.code_challenge_methods_supported).toEqual(['S256']);expect(oauth.registration_endpoint).toBeUndefined();
    const bad=await http('/authorize?'+new URLSearchParams({client_id:CHATGPT_CLIENT_ID,redirect_uri:'https://evil.invalid',response_type:'code'}));expect(bad.status).toBe(400);expect(bad.headers.get('location')).toBeNull();
    for(const token of ['',aToken]){const r=await http('/mcp',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});expect(r.status).toBe(401);expect(r.headers.get('www-authenticate')).toContain('resource_metadata');}
    expect((await http('/api/chatgpt/status')).status).toBe(401);
  });
  it('requires explicit app consent, rejects forged ownership and wrong PKCE, consumes code once',async()=>{
    const cancelled=await authorize(aToken,false);expect(cancelled.error).toBe('access_denied');expect(cancelled.code).toBeNull();expect((await db.query('SELECT count(*)::int AS n FROM chatgpt_oauth_grants')).rows).toEqual([{n:0}]);
    const a=await authorize(aToken);expect(a.code).toBeTruthy();expect((await exchange(a.code!,buf())).status).toBe(400);
    const wrongResource=await tokenRequest({grant_type:'authorization_code',code:a.code!,code_verifier:a.verifier,redirect_uri:registeredRedirect,resource:'https://other.invalid/mcp'});expect(wrongResource.status).toBe(400);
    const response=await exchange(a.code!,a.verifier);expect(response.status).toBe(200);const auth=await response.json();accessA=auth.access_token;refreshA=auth.refresh_token;expect((await exchange(a.code!,a.verifier)).status).toBe(400);
    const b=await authorize(bToken);const tokens=await(await exchange(b.code!,b.verifier)).json();accessB=tokens.access_token;
    const grant=(await db.query('SELECT access_hash,refresh_hash FROM chatgpt_oauth_grants WHERE user_id=$1',[A])).rows[0];expect(grant).toEqual({access_hash:hashCredential(accessA),refresh_hash:hashCredential(refreshA)});
  });
  it('exposes only the write action, saves correct default front into each owner, and is replay-safe',async()=>{
    const raw=await http('/mcp',{method:'POST',headers:{Authorization:'Bearer '+accessA,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:19,method:'tools/list',params:{}})});expect(raw.status).toBe(200);const wire=(await raw.json()).result.tools[0];expect(wire.securitySchemes??wire._meta.securitySchemes).toEqual([{type:'oauth2',scopes:[FLASHCARD_SCOPE]}]);
    const a=await clientFor(accessA),b=await clientFor(accessB);
    try{const tools=(await a.listTools()).tools;expect(tools.map(t=>t.name)).toEqual(['save_flashcard']);expect(tools[0].annotations).toMatchObject({readOnlyHint:false,destructiveHint:false,idempotentHint:true});
      const card={request_id:'first',ja:'猫',en:'cat',notes:'fixture explanation',tags:['animals']};
      const result=await a.callTool({name:'save_flashcard',arguments:card});expect(result.structuredContent).toMatchObject({status:'saved',front_language:'ja'});
      const replay=await a.callTool({name:'save_flashcard',arguments:card});expect(replay.structuredContent).toMatchObject({status:'saved',front_language:'ja'});
      const conflict=await a.callTool({name:'save_flashcard',arguments:{...card,en:'different'}});expect(conflict.isError).toBe(true);
      const duplicate=await a.callTool({name:'save_flashcard',arguments:{...card,request_id:'second'}});expect(duplicate.structuredContent).toMatchObject({status:'already_saved'});
      const savedB=await b.callTool({name:'save_flashcard',arguments:card});expect(savedB.structuredContent).toMatchObject({status:'saved',front_language:'en'});
      const other=await a.callTool({name:'save_flashcard',arguments:{...card,request_id:'forged',user_id:B}});expect(other.isError).toBe(true);
      const reserved=await a.callTool({name:'save_flashcard',arguments:{...card,request_id:'badtag',tags:['__sumitomo_library_v1__favorite']}});expect(reserved.isError).toBe(true);
      expect(saveCardSchema.safeParse({request_id:'empty',en:'only one'}).success).toBe(false);
      expect((await db.query("SELECT user_id,source_lang,notes FROM user_flashcards WHERE ja='猫' ORDER BY user_id")).rows).toEqual([{user_id:A,source_lang:'ja',notes:'fixture explanation'},{user_id:B,source_lang:'en',notes:'fixture explanation'}]);
      expect((await db.query("SELECT count(*)::int AS n FROM user_flashcards WHERE id='existing-b'")).rows).toEqual([{n:1}]);
    }finally{await a.close();await b.close();}
  });
  it('rotates refresh tokens, rejects replay/expired/revoked access, disconnect is owner-only',async()=>{
    const params={grant_type:'refresh_token',refresh_token:refreshA,resource:config.resource.href};const r=await tokenRequest(params);expect(r.status).toBe(200);const refreshed=await r.json();expect(refreshed.access_token).not.toBe(accessA);expect((await tokenRequest(params)).status).toBe(400);
    const invalid=await http('/mcp',{method:'POST',headers:{Authorization:'Bearer '+accessA,'Content-Type':'application/json'},body:'{}'});expect(invalid.status).toBe(401);
    expect((await userRequest('/status',aToken)).status).toBe(200);expect(await(await userRequest('/status',aToken)).json()).toMatchObject({linked:true});
    expect((await userRequest('/connection',aToken,'DELETE')).status).toBe(200);
    expect(await(await userRequest('/status',aToken)).json()).toMatchObject({linked:false});expect(await(await userRequest('/status',bToken)).json()).toMatchObject({linked:true});
    expect((await tokenRequest({...params,refresh_token:refreshed.refresh_token})).status).toBe(400);
    expect((await db.query("SELECT count(*)::int AS n FROM user_flashcards WHERE ja='猫'")).rows).toEqual([{n:2}]);
  });
  it('denies access to plugin tables and RPCs for anonymous and authenticated database roles',async()=>{
    for(const role of ['anon','authenticated']){await db.exec('SET ROLE '+role);try{await expect(db.query('SELECT * FROM chatgpt_oauth_grants')).rejects.toThrow();await expect(db.query("SELECT chatgpt_disconnect('fixture-b','x','y')")).rejects.toThrow();}finally{await db.exec('RESET ROLE');}}
  });
});
