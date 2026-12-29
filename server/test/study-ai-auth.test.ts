import {describe,it,expect,afterEach,beforeEach} from 'vitest';
import express from 'express';
import type {Server} from 'node:http';
import {SignJWT} from 'jose';
import explain from '../src/routes/explain';
import regenerate from '../src/routes/regenerateExamples';
const secret='synthetic-study-ai-local-secret-key-only';let server:Server,base:string;
beforeEach(async()=>{process.env.JWT_SECRET=secret;const app=express();app.use(express.json());app.use('/explain',explain);app.use('/regenerate',regenerate);server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',()=>r()));base=`http://127.0.0.1:${(server.address() as any).port}`;});
afterEach(async()=>{delete process.env.JWT_SECRET;server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));});
async function post(path:string,body:unknown,token?:string){return fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)});}
describe('study AI endpoints require verified account',()=>{
 it('anonymous explanation and regeneration cannot enter provider route',async()=>{expect((await post('/explain',{sentence:'fixture'})).status).toBe(401);expect((await post('/regenerate',{sentence:'fixture',detected_language:'en'})).status).toBe(401);});
 it('authenticated invalid/oversized requests rejected before provider usage',async()=>{const token=await new SignJWT({}).setProtectedHeader({alg:'HS256'}).setSubject('fixture-ai').setExpirationTime('1h').sign(new TextEncoder().encode(secret));expect((await post('/explain',{sentence:'x'.repeat(501)},token)).status).toBe(400);expect((await post('/regenerate',{sentence:'x'.repeat(501),detected_language:'en'},token)).status).toBe(400);});
});
