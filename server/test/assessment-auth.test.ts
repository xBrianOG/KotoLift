import {describe,it,expect,afterEach,beforeEach} from 'vitest';
import express from 'express';
import type {Server} from 'node:http';
import {SignJWT} from 'jose';
import assessment from '../src/routes/assessment';
const secret='synthetic-assessment-local-secret-key';let server:Server,base:string,token:string;
beforeEach(async()=>{process.env.JWT_SECRET=secret;const app=express();app.use(express.json({limit:'2mb'}));app.use('/assessment',assessment);server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',()=>r()));base=`http://127.0.0.1:${(server.address() as any).port}`;token=await new SignJWT({}).setProtectedHeader({alg:'HS256'}).setSubject('assessment-test').setExpirationTime('1h').sign(new TextEncoder().encode(secret));});
afterEach(async()=>{delete process.env.JWT_SECRET;server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));});
const post=(body:unknown,authenticated=true)=>fetch(base+'/assessment/submit',{method:'POST',headers:{'Content-Type':'application/json',...(authenticated?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)});
describe('assessment uses authenticated deterministic questions and matching grading',()=>{
 it('anonymous requests cannot access assessment, and no dynamic generation is needed',async()=>{expect((await fetch(base+'/assessment/quiz')).status).toBe(401);expect((await post({answers:[]},false)).status).toBe(401);});
 it('returns a consistent static quiz without answer spoilers, rejects invalid/duplicate answers and scores within natural bounds',async()=>{const headers={Authorization:`Bearer ${token}`};const a=await (await fetch(base+'/assessment/quiz',{headers})).json() as {questions:{id:number;question:string;options:string[];level:string;correctAnswer?:string}[]};const b=await (await fetch(base+'/assessment/quiz',{headers})).json();expect(a).toEqual(b);expect(a.questions).toHaveLength(10);expect(a.questions.every(q=>q.options.length===4&&new Set(q.options).size===4&&!('correctAnswer' in q))).toBe(true);const answers=a.questions.map(q=>({questionId:q.id,answer:q.options[0]}));expect((await post({answers:[]})).status).toBe(400);expect((await post({answers:answers.map(()=>answers[0])})).status).toBe(400);const r=await post({answers});expect(r.status).toBe(200);const j=await r.json() as {percentage:number;score:number;totalQuestions:number};expect(j.totalQuestions).toBe(10);expect(j.percentage).toBeGreaterThanOrEqual(0);expect(j.percentage).toBeLessThanOrEqual(100);});
});
