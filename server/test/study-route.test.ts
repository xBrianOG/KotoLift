import { afterEach,beforeEach,describe,it,expect,vi } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import { SignJWT } from 'jose';
import studyRouter,{setStudyClientForTests} from '../src/routes/study';
const secret='local-test-only-study-signing-key-with-adequate-length';let server:Server,base:string;const rpc=vi.fn();
const token=(sub:string)=>new SignJWT({}).setProtectedHeader({alg:'HS256'}).setSubject(sub).setExpirationTime('1h').sign(new TextEncoder().encode(secret));
beforeEach(async()=>{process.env.JWT_SECRET=secret;rpc.mockReset().mockResolvedValue({data:{states:[],preferences:[],accepted:[],discarded:[],stats:{days:[],points:0}},error:null});setStudyClientForTests({rpc});const app=express();app.use(express.json());app.use('/api/study',studyRouter);server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',()=>r()));base=`http://127.0.0.1:${(server.address() as any).port}/api/study/sync`;});
afterEach(async()=>{setStudyClientForTests(undefined);delete process.env.JWT_SECRET;server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));});
async function post(body:unknown,auth?:string){return fetch(base,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:`Bearer ${auth}`}:{})},body:JSON.stringify(body)});}
describe('study sync HTTP boundary',()=>{
 it('rejects unauthenticated calls before DB',async()=>{expect((await post({})).status).toBe(401);expect(rpc).not.toHaveBeenCalled();});
 it('uses verified JWT account, returns owner and no-store',async()=>{const r=await post({},await token('alice'));expect(r.status).toBe(200);expect(await r.json()).toMatchObject({userId:'alice'});expect(r.headers.get('cache-control')).toBe('no-store');expect(rpc).toHaveBeenCalledWith('sync_study',expect.objectContaining({p_user_id:'alice'}));});
 it('rejects supplied other owner and invalid direction',async()=>{const t=await token('bob');expect((await post({user_id:'alice'},t)).status).toBe(403);expect((await post({events:[{id:'00000000-0000-4000-8000-000000000022',cardId:'a',promptLang:'ja',answerLang:'ja',rating:'good',reviewedAt:Date.now(),studyDay:new Date().toISOString().slice(0,10)}]},t)).status).toBe(400);expect(rpc).not.toHaveBeenCalled();});
 it('backend failure preserves queue by returning 503',async()=>{rpc.mockResolvedValueOnce({data:null,error:{code:'PGRST202'}});expect((await post({},await token('alice'))).status).toBe(503);});
});
