import { createHash, randomBytes } from 'node:crypto';
import type { Response } from 'express';
import type { OAuthServerProvider, AuthorizationParams } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type { OAuthClientInformationFull, OAuthTokenRevocationRequest, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import { InvalidGrantError, InvalidScopeError, InvalidTargetError, InvalidRequestError, InvalidTokenError, ServerError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { getAccountStore } from '../services/accountStore.js';
import { ACCESS_TTL, FLASHCARD_SCOPE, STUDY_SCOPE, OFFLINE_SCOPE, REQUEST_TTL, type ChatgptConfig } from './chatgptConfig.js';

export const hashCredential=(v:string)=>createHash('sha256').update(v).digest('hex');
const secret=()=>randomBytes(32).toString('base64url');
const validCredential=(v:unknown):v is string=>typeof v==='string' && /^[A-Za-z0-9_-]{43}$/.test(v);
const now=()=>new Date().toISOString();
const isoAfter=(seconds:number)=>new Date(Date.now()+seconds*1000).toISOString();
const isScopes=(scopes:string[])=>scopes.length>=1&&scopes.length<=3&&new Set(scopes).size===scopes.length&&scopes.includes(FLASHCARD_SCOPE)&&scopes.every(s=>s===FLASHCARD_SCOPE||s===STUDY_SCOPE||s===OFFLINE_SCOPE);
// State is an opaque client-generated value. OpenAI sends longer signed state values.
const MAX_OAUTH_STATE_LENGTH=4096;
const store=()=>getAccountStore();
function noError<T>(data:T,error:unknown):T { if(error)throw new ServerError('Authorization service temporarily unavailable');return data; }
function resourceMatch(config:ChatgptConfig, resource:URL|undefined) { if(!resource||resource.href!==config.resource.href)throw new InvalidTargetError('Invalid resource'); }
function ensureClient(config:ChatgptConfig, client:OAuthClientInformationFull) { if(client.client_id!==config.client.client_id)throw new InvalidGrantError('Invalid client'); }
function exactCallback(config:ChatgptConfig, redirect?:string) { if(redirect!==config.client.redirect_uris[0])throw new InvalidGrantError('Invalid redirect'); }

export class ChatgptOAuthProvider implements OAuthServerProvider {
  constructor(readonly config:ChatgptConfig){}
  get clientsStore(){return {getClient:(id:string)=>id===this.config.client.client_id?this.config.client:undefined};}
  async authorize(client:OAuthClientInformationFull, params:AuthorizationParams, res:Response) {
    ensureClient(this.config,client);resourceMatch(this.config,params.resource);exactCallback(this.config,params.redirectUri);
    if(!params.scopes||!isScopes(params.scopes))throw new InvalidScopeError('Unsupported scope; reconnect with the requested permissions');
    if(!params.state||params.state.length>MAX_OAUTH_STATE_LENGTH||!params.codeChallenge.match(/^[A-Za-z0-9_-]{43}$/))throw new InvalidRequestError('Invalid authorization state or PKCE challenge');
    // Bounded retention: expired handoff requests and unused codes never remain active.
    for(const table of ['chatgpt_oauth_requests','chatgpt_oauth_codes']){const expired=await store().from(table).delete().lt('expires_at',now());noError(null,expired.error);}
    const requestId=secret();
    const {error}=await store().from('chatgpt_oauth_requests').insert({request_hash:hashCredential(requestId),client_id:client.client_id,redirect_uri:params.redirectUri,code_challenge:params.codeChallenge,state:params.state,scopes:params.scopes,resource:this.config.resource.href,expires_at:isoAfter(REQUEST_TTL)});
    noError(null,error);
    const consent=new URL(this.config.app.href);consent.hash='connect-chatgpt?request='+requestId;
    res.setHeader('Referrer-Policy','no-referrer');res.redirect(302,consent.href);
  }
  async challengeForAuthorizationCode(client:OAuthClientInformationFull,code:string){
    ensureClient(this.config,client);if(!validCredential(code))throw new InvalidGrantError('Invalid authorization code');
    const {data,error}=await store().from('chatgpt_oauth_codes').select('code_challenge').eq('code_hash',hashCredential(code)).eq('client_id',client.client_id).eq('resource',this.config.resource.href).gt('expires_at',now()).maybeSingle();
    const row=noError(data,error);if(!row)throw new InvalidGrantError('Authorization code expired or used');return row.code_challenge as string;
  }
  async exchangeAuthorizationCode(client:OAuthClientInformationFull,code:string,_verifier?:string,redirectUri?:string,resource?:URL):Promise<OAuthTokens>{
    // SDK validates PKCE S256 (skipLocalPkceValidation defaults to false), then this method atomically consumes the code.
    ensureClient(this.config,client);resourceMatch(this.config,resource);exactCallback(this.config,redirectUri);
    if(!validCredential(code))throw new InvalidGrantError('Invalid authorization code');
    const access=secret(),refresh=secret();
    const {data,error}=await store().rpc('chatgpt_exchange_code',{p_code_hash:hashCredential(code),p_client_id:client.client_id,p_redirect_uri:redirectUri,p_resource:resource!.href,p_access_hash:hashCredential(access),p_refresh_hash:hashCredential(refresh)});
    const row=noError(data,error);if(!row||!isScopes(row.scopes))throw new InvalidGrantError('Authorization code expired or used');
    return {access_token:access,token_type:'Bearer',expires_in:ACCESS_TTL,scope:row.scopes.join(' '),...(row.scopes.includes(OFFLINE_SCOPE)?{refresh_token:refresh}:{})};
  }
  async exchangeRefreshToken(client:OAuthClientInformationFull,refreshToken:string,scopes?:string[],resource?:URL):Promise<OAuthTokens>{
    ensureClient(this.config,client);resourceMatch(this.config,resource);
    if(!validCredential(refreshToken))throw new InvalidGrantError('Invalid refresh token');
    // Refresh must not broaden or silently change the original consent.
    if(scopes){
      if(!isScopes(scopes))throw new InvalidScopeError('Reconnect to change scopes');
      const existing=await store().from('chatgpt_oauth_grants').select('scopes').eq('refresh_hash',hashCredential(refreshToken)).eq('client_id',client.client_id).eq('resource',this.config.resource.href).gt('refresh_expires_at',now()).maybeSingle();
      const grant=noError(existing.data,existing.error);
      if(!grant||!isScopes(grant.scopes)||grant.scopes.length!==scopes.length||!scopes.every(s=>grant.scopes.includes(s)))throw new InvalidScopeError('Reconnect to change scopes');
    }
    const access=secret(),refresh=secret();
    const {data,error}=await store().rpc('chatgpt_rotate_grant',{p_refresh_hash:hashCredential(refreshToken),p_client_id:client.client_id,p_resource:resource!.href,p_access_hash:hashCredential(access),p_new_refresh_hash:hashCredential(refresh)});
    const row=noError(data,error);if(!row||!isScopes(row.scopes)||!row.scopes.includes(OFFLINE_SCOPE))throw new InvalidGrantError('Refresh denied; reconnect your account');
    return {access_token:access,token_type:'Bearer',expires_in:ACCESS_TTL,scope:row.scopes.join(' '),refresh_token:refresh};
  }
  async verifyAccessToken(token:string):Promise<AuthInfo> {
    if(!validCredential(token))throw new InvalidTokenError('Invalid token');
    const {data,error}=await store().from('chatgpt_oauth_grants').select('user_id,client_id,scopes,resource,access_expires_at').eq('access_hash',hashCredential(token)).eq('client_id',this.config.client.client_id).eq('resource',this.config.resource.href).gt('access_expires_at',now()).maybeSingle();
    const row=noError(data,error);
    if(!row||!isScopes(row.scopes)||typeof row.user_id!=='string')throw new InvalidTokenError('Expired or revoked token');
    return {token,clientId:row.client_id,scopes:row.scopes,expiresAt:Math.floor(Date.parse(row.access_expires_at)/1000),resource:this.config.resource,extra:{ownerId:row.user_id}};
  }
  async revokeToken(client:OAuthClientInformationFull,request:OAuthTokenRevocationRequest){
    ensureClient(this.config,client);if(!validCredential(request.token))return;
    const hash=hashCredential(request.token);
    for(const column of ['access_hash','refresh_hash']){
      const {error}=await store().from('chatgpt_oauth_grants').delete().eq('client_id',client.client_id).eq('resource',this.config.resource.href).eq(column,hash);
      noError(null,error);
    }
  }
  async previewRequest(requestId:string){
    if(!validCredential(requestId))return false;
    const {data,error}=await store().from('chatgpt_oauth_requests').select('scopes').eq('request_hash',hashCredential(requestId)).eq('client_id',this.config.client.client_id).eq('resource',this.config.resource.href).gt('expires_at',now()).maybeSingle();
    const row=noError(data,error);return row&&isScopes(row.scopes)?row.scopes as string[]:null;
  }
  async previewProfile(userId:string){
    const [native,target]=await Promise.all(['nativeLang','secondaryLang'].map(key=>store().from('study_preferences').select('value').eq('user_id',userId).eq('key',key).maybeSingle()));
    const value=(row:{value?:unknown}|null)=>typeof row?.value==='string'&&['ja','en','es'].includes(row.value)?row.value:null;
    return {native_language:value(noError(native.data,native.error)),learning_language:value(noError(target.data,target.error))};
  }
  async finishRequest(requestId:string,userId:string,approved:boolean,profile?:{native_language:string;learning_language:string}){
    if(!validCredential(requestId))return null;
    const code=approved?secret():null;
    const {data,error}=await store().rpc('chatgpt_finish_authorization',{p_request_hash:hashCredential(requestId),p_user_id:userId,p_code_hash:code?hashCredential(code):null,p_client_id:this.config.client.client_id,p_resource:this.config.resource.href,p_native_lang:approved?profile?.native_language??null:null,p_learning_lang:approved?profile?.learning_language??null:null});
    const row=noError(data,error);if(!row)return null;
    exactCallback(this.config,row.redirect_uri);if(typeof row.state!=='string')throw new ServerError('Invalid authorization state');
    const callback=new URL(row.redirect_uri);callback.searchParams.set('state',row.state);
    if(code)callback.searchParams.set('code',code);else callback.searchParams.set('error','access_denied');
    return callback.href;
  }
  async connectionStatus(userId:string){
    const {data,error}=await store().from('chatgpt_oauth_grants').select('linked_at,access_expires_at,refresh_expires_at').eq('user_id',userId).eq('client_id',this.config.client.client_id).eq('resource',this.config.resource.href).maybeSingle();
    const row=noError(data,error);return Boolean(row&&(Date.parse(row.access_expires_at)>Date.now()||Date.parse(row.refresh_expires_at)>Date.now()));
  }
  async disconnect(userId:string){
    const result=await store().rpc('chatgpt_disconnect',{p_user_id:userId,p_client_id:this.config.client.client_id,p_resource:this.config.resource.href});noError(null,result.error);
  }
}
