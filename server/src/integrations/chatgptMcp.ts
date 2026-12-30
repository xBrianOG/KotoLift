import { randomUUID, createHash } from 'node:crypto';
import express from 'express';
import { z } from 'zod/v4';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { toJsonSchemaCompat } from '@modelcontextprotocol/sdk/server/zod-json-schema-compat.js';
import { ServerError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/sdk/server/auth/router.js';
import { wakePronunciationWorker } from '../services/pronunciationWorker.js';
import { getAccountStore } from '../services/accountStore.js';
import { requireSession, authenticatedUserId } from '../services/sessionAuth.js';
import { ChatgptOAuthProvider, hashCredential } from './chatgptOAuth.js';
import { getChatgptConfig, FLASHCARD_SCOPE, STUDY_SCOPE, OFFLINE_SCOPE, type ChatgptConfig } from './chatgptConfig.js';

const languages=['ja','en','es'] as const;
const hasControl=(text:string)=>Array.from(text).some(c=>{const n=c.charCodeAt(0);return (n<32&&n!==9&&n!==10&&n!==13)||(n>=127&&n<160)||(c.length===1&&n>=0xd800&&n<=0xdfff);});
const text=(max:number)=>z.string().trim().max(max).refine(v=>!hasControl(v),'Use plain text');
const tag=text(80).refine(v=>v.length>0&&!v.includes(',')&&!/[\r\n\t]/.test(v)&&!v.toLowerCase().startsWith('__sumitomo_library_v1__'),'Use ordinary tags');
export const saveCardSchema=z.strictObject({
  request_id:z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/).describe('Unique ID for this explicit save. Reuse unchanged if retrying the same request.'),
  ja:text(500).optional().describe('Japanese translation or phrase'),
  en:text(500).optional().describe('English translation or phrase'),
  es:text(500).optional().describe('Spanish translation or phrase, only if useful'),
  explicit_language_override:z.boolean().optional().describe('Only true when the learner explicitly requests a different language pair from their account preferences.'),
  front:z.enum(languages).optional().describe('Omit to use the account’s learning language. Set only if the learner asks.'),
  notes:text(1200).optional().describe('Concise useful explanation, reading or example. Never include full conversations or personal information.'),
  tags:z.array(tag).max(12).optional().describe('Optional ordinary topical tags')
}).superRefine((v,ctx)=>{if(languages.filter(l=>Boolean(v[l])).length<2)ctx.addIssue({code:'custom',message:'Provide at least two nonempty language texts'});if(v.front&&!v[v.front])ctx.addIssue({code:'custom',message:'The selected front language needs text'});});
export const saveCardDescription='Save exactly one flashcard to the connected Sumitomo Benkyō account. Use only after the learner explicitly asks to save/add a word or phrase (e.g. "save this word in the app", 「この単語をアプリに保存して」). First call get_learning_profile to determine the native and learning languages, unless the learner explicitly requests a different pair. Include the native and learning language texts, with concise notes in the native language. Do not infer the learning language from the chat language. For normal translation or language questions, do not call save. Resolve ambiguous meanings before saving. Never send full conversation, account IDs, credentials or sensitive personal information. Reuse the same request_id and unchanged content on retry; report already_saved without duplicating. If the result is unsuccessful, do not claim it was saved. Respect ChatGPT permission and approval prompts.';
const annotation={readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const securitySchemes=[{type:'oauth2',scopes:[FLASHCARD_SCOPE]}];
const readAnnotation={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const studySecurity=[{type:'oauth2',scopes:[STUDY_SCOPE]}];
const readSchema=z.strictObject({});
const profileDefinition={title:'Get learning languages',description:'Read the connected learner’s current native and target language preferences (English, Japanese or Spanish). Use before personalized translations, explanations, practice, or explicit flashcard saves. If preferences_configured is false, confirm uncertain languages with the learner rather than treating defaults as their choice. Does not read card text or account identity.',inputSchema:readSchema,annotations:readAnnotation,_meta:{securitySchemes:studySecurity}};
const summaryDefinition={title:'Get study progress',description:'When the learner asks about their progress or how many cards are due, return only aggregate synced card counts and review counts for their own account, with both directions for their learning language. Device-only progress may not be synced. The tool does not read or return individual cards, dates, email or account IDs.',inputSchema:readSchema,annotations:readAnnotation,_meta:{securitySchemes:studySecurity}};
const definition={title:'Save flashcard',description:saveCardDescription,inputSchema:saveCardSchema,annotations:annotation,_meta:{securitySchemes}};

export function createChatgptMcpServer(config:ChatgptConfig, accessToken:string){
  const server=new McpServer({name:'Sumitomo Benkyō',version:'1.0.0'},{instructions:'Read current learning languages before personalized learning commands. Only save words explicitly requested by the user. Practice and explanations in chat do not change the app. Confirm actual saves in the conversation language.'});
  server.registerTool('save_flashcard',definition,async args=>{
    const parsed=saveCardSchema.safeParse(args);if(!parsed.success)return {isError:true,content:[{type:'text',text:'Enter at least two translations and a valid front language.'}]};
    const d=parsed.data;
    const card={explicit_language_override:d.explicit_language_override===true,ja:d.ja??'',en:d.en??'',es:d.es??'',front:d.front??null,notes:d.notes??'',tags:[...new Set((d.tags??[]).map(t=>t.toLowerCase()))]};
    const fingerprint=createHash('sha256').update(JSON.stringify(card)).digest('hex');
    try{
      const {data,error}=await getAccountStore().rpc('chatgpt_save_flashcard',{p_access_hash:hashCredential(accessToken),p_client_id:config.client.client_id,p_resource:config.resource.href,p_request_id:d.request_id,p_fingerprint:fingerprint,p_card_id:'fc-'+randomUUID(),p_card:card});
      if(error||!data)throw new Error('Save unavailable');
      if(data.status==='authorization_required')return {isError:true,content:[{type:'text',text:'Your connection expired or was disconnected. Reconnect your Sumitomo Benkyō account.'}]};
      if(data.status==='language_mismatch')return {isError:true,structuredContent:{status:'language_mismatch',native_language:data.native_language,learning_language:data.learning_language},content:[{type:'text',text:'Include both configured learning languages, or set explicit_language_override only if the learner requested a different pair.'}]};
      if(data.status==='request_conflict')return {isError:true,content:[{type:'text',text:'That save identifier belongs to a different card. Ask the learner before starting a new save.'}]};
      if(data.status==='rate_limited')return {isError:true,content:[{type:'text',text:'Too many saves this hour. Please try later.'}]};
      if(!['saved','already_saved'].includes(data.status)||!languages.includes(data.front_language))throw new Error('Save not confirmed');
      if(data.status==='saved')wakePronunciationWorker();
      const result={status:data.status,front_language:data.front_language,ja:card.ja,en:card.en,es:card.es,message:data.status==='saved'?'Saved to My Cards.':'Already in My Cards. No duplicate was created.'};
      return {structuredContent:result,content:[{type:'text',text:JSON.stringify(result)}]};
    }catch{return {isError:true,content:[{type:'text',text:'Could not confirm the save. Retry only with the same request ID and unchanged card content.'}]};}
  });
  const readStudy=async(summary:boolean)=>{
    try{
      const {data,error}=await getAccountStore().rpc('chatgpt_read_study',{p_access_hash:hashCredential(accessToken),p_client_id:config.client.client_id,p_resource:config.resource.href,p_summary:summary});
      if(error||!data)throw new Error('Study unavailable');
      if(data.status==='authorization_required')return {isError:true,content:[{type:'text' as const,text:'Reconnect and permit access to your learning languages and study totals.'}]};
      if(data.status!=='ok'||!languages.includes(data.native_language)||!languages.includes(data.learning_language)||typeof data.preferences_configured!=='boolean')throw new Error('Invalid profile');
      const result={status:'ok',native_language:data.native_language,learning_language:data.learning_language,preferences_configured:data.preferences_configured, ...(summary?{total_cards:data.total_cards,pair_cards:data.pair_cards,due_learning_to_native:data.due_learning_to_native,due_native_to_learning:data.due_native_to_learning,synced_review_count:data.synced_review_count,notice:'Counts reflect synced records only; offline review and unsynced learning preferences may differ. New matching cards are due in both directions.'}: {})};
      if(summary&&[data.total_cards,data.pair_cards,data.due_learning_to_native,data.due_native_to_learning,data.synced_review_count].some(v=>!Number.isSafeInteger(v)||v<0))throw new Error('Invalid study counts');
      return {structuredContent:result,content:[{type:'text' as const,text:JSON.stringify(result)}]};
    }catch{return {isError:true,content:[{type:'text' as const,text:'Study details are temporarily unavailable. Do not guess or claim zero progress.'}]};}
  };
  server.registerTool('get_learning_profile',profileDefinition,async()=>readStudy(false));
  server.registerTool('get_study_summary',summaryDefinition,async()=>readStudy(true));
  // Public app review scans require top-level securitySchemes. Keep the compatibility _meta as well.
  server.server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:[
    {name:'save_flashcard',title:definition.title,description:definition.description,inputSchema:toJsonSchemaCompat(saveCardSchema) as {type:'object'},annotations:annotation,securitySchemes,_meta:definition._meta},
    ...([['get_learning_profile',profileDefinition],['get_study_summary',summaryDefinition]] as const).map(([name,d])=>({name,title:d.title,description:d.description,inputSchema:toJsonSchemaCompat(readSchema) as {type:'object'},annotations:readAnnotation,securitySchemes:studySecurity,_meta:d._meta}))
  ]}));
  return server;
}

export function createChatgptPluginRouter(config:ChatgptConfig=getChatgptConfig()!):express.Router {
  const router=express.Router();
  router.get('/.well-known/openai-apps-challenge',(_req,res)=>{const challenge=process.env.CHATGPT_PLUGIN_DOMAIN_CHALLENGE;if(!challenge||!/^[A-Za-z0-9._-]{8,512}$/.test(challenge)){res.status(404).end();return;}res.type('text/plain').send(challenge);});
  if(!config){
    router.all('/mcp',(_req,res)=>{res.status(503).json({error:'ChatGPT plugin is not enabled'});});
    router.get('/api/chatgpt/status',requireSession,(_req,res)=>{res.json({configured:false,linked:false});});
    return router;
  }
  const provider=new ChatgptOAuthProvider(config);
  const noCache:express.RequestHandler=(_req,res,next)=>{res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');next();};
  // Maintained SDK handles client authentication, mandatory S256 PKCE, OAuth HTTP semantics and rate limits.
  router.use(mcpAuthRouter({provider,issuerUrl:config.issuer,resourceServerUrl:config.resource,resourceName:'Sumitomo Benkyō',scopesSupported:[FLASHCARD_SCOPE,STUDY_SCOPE,OFFLINE_SCOPE],serviceDocumentationUrl:new URL('/chatgpt-plugin',config.app)}));
  router.post('/mcp',noCache,express.json({limit:'16kb'}),async(req,res)=>{
    const origin=req.headers.origin;
    if(req.headers.host!==config.resource.host||(origin&&origin!=='https://chatgpt.com'&&origin!==config.resource.origin)){res.status(403).json({error:'Untrusted MCP request'});return;}
    let token:string;
    try{
      token=req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1]??'';
      await provider.verifyAccessToken(token);
    }catch(error){
      if(error instanceof ServerError){res.status(503).json({error:'Authorization service temporarily unavailable'});return;}
      res.setHeader('WWW-Authenticate',`Bearer resource_metadata="${getOAuthProtectedResourceMetadataUrl(config.resource)}", scope="${FLASHCARD_SCOPE} ${STUDY_SCOPE}"`);
      res.status(401).json({error:'Connect Sumitomo Benkyō to save flashcards'});return;
    }
    const server=createChatgptMcpServer(config,token);const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
    res.on('close',()=>{void transport.close();void server.close();});
    try{await server.connect(transport);await transport.handleRequest(req,res,req.body);}catch{if(!res.headersSent)res.status(500).json({error:'MCP request failed'});}
  });
  router.all('/mcp',noCache,(_req,res)=>{res.setHeader('Allow','POST');res.status(405).end();});
  const account=express.Router();account.use(noCache,express.json({limit:'2kb'}),requireSession);
  account.use((req,res,next)=>{if(req.headers.origin&&req.headers.origin!==config.app.origin){res.status(403).json({error:'Untrusted origin'});return;}next();});
  const reqSchema=z.strictObject({request:z.string().regex(/^[A-Za-z0-9_-]{43}$/),user_id:z.string().min(1).max(255)}); // requireSession verifies this display-account hint against the JWT subject
  account.post('/preview',async(req,res)=>{
    const p=reqSchema.safeParse(req.body);if(!p.success){res.status(400).json({error:'Invalid request'});return;}
    try{const scopes=await provider.previewRequest(p.data.request);if(!scopes){res.status(400).json({error:'Connection request expired'});return;}res.json({valid:true,scope:FLASHCARD_SCOPE,scopes, ...(scopes.includes(STUDY_SCOPE)?{profile:await provider.previewProfile(authenticatedUserId(req))}:{})});}catch{res.status(503).json({error:'Connection temporarily unavailable'});}
  });
  account.post('/authorize',async(req,res)=>{
    const p=reqSchema.extend({approved:z.boolean(),profile:z.strictObject({native_language:z.enum(languages),learning_language:z.enum(languages)}).refine(p=>p.native_language!==p.learning_language).optional()}).safeParse(req.body);if(!p.success){res.status(400).json({error:'Invalid request'});return;}
    try{if(p.data.approved&&!p.data.profile&&(await provider.previewRequest(p.data.request)||[]).includes(STUDY_SCOPE)){res.status(400).json({error:'Confirm your native and learning languages'});return;}const redirect=await provider.finishRequest(p.data.request,authenticatedUserId(req),p.data.approved,p.data.profile);if(!redirect){res.status(400).json({error:'Connection request expired or already used'});return;}res.json({redirect});}catch{res.status(503).json({error:'Connection temporarily unavailable'});}
  });
  account.get('/status',async(req,res)=>{try{res.json({configured:true,linked:await provider.connectionStatus(authenticatedUserId(req))});}catch{res.status(503).json({error:'Connection status unavailable'});}});
  account.delete('/connection',async(req,res)=>{try{await provider.disconnect(authenticatedUserId(req));res.json({linked:false});}catch{res.status(503).json({error:'Unable to disconnect. Try again.'});}});
  router.use('/api/chatgpt',account);
  return router;
}
