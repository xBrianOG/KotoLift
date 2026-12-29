import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { requireSession, authenticatedUserId } from '../services/sessionAuth.js';
const router = Router();
const lang = z.enum(['ja','en','es']);
const ms = z.number().int().min(0).max(4_102_444_800_000);
const cardId = z.string().min(1).max(256);
const directions = z.object({cardId, promptLang:lang, answerLang:lang});
const legacy = directions.extend({nextReviewAt:ms,updatedAt:ms,intervalDays:z.number().int().min(0).max(36500),easeFactor:z.number().min(1.3).max(10)}).refine(x=>x.promptLang!==x.answerLang);
const event = directions.extend({id:z.string().uuid(),rating:z.enum(['again','good','easy']),reviewedAt:ms,studyDay:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).refine(x=>x.promptLang!==x.answerLang && x.reviewedAt<=Date.now()+300000 && !Number.isNaN(Date.parse(x.studyDay)) && Math.abs(Date.parse(x.studyDay)-x.reviewedAt)<172800000);
const preference = z.discriminatedUnion('key',[
  z.object({key:z.literal('nativeLang'),value:lang,updatedAt:ms}),
  z.object({key:z.literal('secondaryLang'),value:lang,updatedAt:ms}),
  z.object({key:z.literal('preferredTTSLang'),value:z.enum(['auto','ja','en','es']),updatedAt:ms}),
  z.object({key:z.literal('learningMode'),value:z.enum(['active','passive','mixed']),updatedAt:ms}),
  z.object({key:z.literal('quizSize'),value:z.union([z.literal(5),z.literal(10),z.literal(15)]),updatedAt:ms}),
]);
const legacyProgress=z.object({id:z.string().uuid(),stars:z.number().int().min(0).max(1000000),days:z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>Number.isFinite(Date.parse(d))&&Date.parse(d)<=Date.now()+172800000)).max(3650)});
const schema=z.object({legacyProgress:legacyProgress.optional(),imports:z.array(legacy).max(1000).default([]),events:z.array(event).max(200).default([]),preferences:z.array(preference).max(5).default([])}).strict();
let testClient: {rpc: (name:string, body:Record<string,unknown>)=>PromiseLike<{data:unknown,error: {code?:string}|null}>}|undefined;
export function setStudyClientForTests(client:typeof testClient){testClient=client;}
router.use(requireSession);
router.post('/sync',async(req,res)=>{
  const parsed=schema.safeParse(req.body);if(!parsed.success){res.status(400).json({error:'Invalid study sync request'});return;}
  try{
    const client=testClient??createClient(process.env.SUPABASE_URL||'',process.env.SUPABASE_SERVICE_ROLE_KEY||'',{auth:{persistSession:false}});
    const {data,error}=await client.rpc('sync_study',{p_user_id:authenticatedUserId(req),p_imports:parsed.data.imports,p_events:parsed.data.events,p_preferences:parsed.data.preferences,p_legacy:parsed.data.legacyProgress??null});
    if(error){if(error.code==='23505'){res.status(409).json({error:'Review event conflict'});return;}throw error;}
    res.setHeader('Cache-Control','no-store');res.json({...data as Record<string,unknown>,userId:authenticatedUserId(req)});
  }catch{res.status(503).json({error:'Study sync is temporarily unavailable; local progress is retained.'});}
});
export default router;
