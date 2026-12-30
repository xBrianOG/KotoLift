import { Router } from 'express';
import { getAccountStore } from '../services/accountStore.js';
import { authenticatedUserId, requireSession } from '../services/sessionAuth.js';
import { getPronunciationConfig, PRONUNCIATION_BUCKET, wakePronunciationWorker } from '../services/pronunciationWorker.js';
const router=Router();
router.use(requireSession);
const valid=(id:string,language:string)=>id.length>0&&id.length<=255&&['ja','en','es'].includes(language);

router.get('/:id/:language',async(req,res)=>{
  const {id,language}=req.params;
  if(!valid(id,language))return res.status(400).json({error:'Invalid card or language'});
  try{
    const db=getAccountStore();
    const {data,error}=await db.rpc('pronunciation_status',{p_owner:authenticatedUserId(req),p_card:id,p_language:language});
    if(error)throw Error('Status unavailable');
    if(!data)return res.status(404).json({error:'Card not found'});
    const {status,text,processing,object_path,static_url}=data;
    if(status==='ready'){
      const {data:signed,error:signError}=await db.storage.from(PRONUNCIATION_BUCKET).createSignedUrl(object_path,900);
      if(signError||!signed?.signedUrl)throw Error('Audio unavailable');
      return res.json({status:'ready',text,url:signed.signedUrl,expiresIn:900});
    }
    if(status==='static')return res.json({status:'ready',text,url:static_url,expiresIn:null});
    if(status==='pending'){
      // A prepared migration may precede the generator configuration. Never
      // promise audio that cannot actually be produced yet.
      const config=getPronunciationConfig();
      if(!config)return res.json({status:'unavailable',text});
      if(processing)return res.json({status:'pending',text});
      const owner=authenticatedUserId(req);
      const budget=await db.rpc('pronunciation_budget_available',{p_owner:owner,p_global_daily:config.globalDaily,p_global_monthly:config.globalMonthly,p_owner_daily:config.ownerDaily});
      if(budget.error)throw Error('Budget unavailable');
      if(!budget.data){wakePronunciationWorker();return res.json({status:'quota',text});}
      const prioritized=await db.rpc('pronunciation_prioritize',{p_owner:owner,p_card:id,p_language:language});
      if(prioritized.error)throw Error('Priority unavailable');
      wakePronunciationWorker();
    }
    return res.json({status,text});
  }catch{
    res.status(503).json({error:'Pronunciation is temporarily unavailable'});
  }
});
router.post('/:id/:language/retry',async(req,res)=>{
  const {id,language}=req.params;
  if(!valid(id,language))return res.status(400).json({error:'Invalid card or language'});
  if(!getPronunciationConfig())return res.status(503).json({error:'Pronunciation is temporarily unavailable'});
  try{
    const db=getAccountStore(),owner=authenticatedUserId(req);
    const {data,error}=await db.rpc('pronunciation_status',{p_owner:owner,p_card:id,p_language:language});
    if(error)throw Error('Status unavailable');
    if(!data)return res.status(404).json({error:'Card not found'});
    // Only failed current jobs can be retried, with the same global/account
    // attempt budgets as every new job. No client-controlled text or owner.
    if(data.status==='error'){
      const retried=await db.rpc('pronunciation_retry',{p_owner:owner,p_card:id,p_language:language});
      if(retried.error)throw Error('Retry unavailable');
    }
    wakePronunciationWorker();
    return res.status(202).json({status:'accepted'});
  }catch{res.status(503).json({error:'Pronunciation is temporarily unavailable'});}
});
export default router;
