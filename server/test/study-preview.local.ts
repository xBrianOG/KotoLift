// Local-only, fictional fixture for the actual study route and disposable PostgreSQL RPC.
import express from 'express';
import cors from 'cors';
import pg from 'pg';
import { SignJWT } from 'jose';
import { randomBytes } from 'node:crypto';
import studyRouter,{setStudyClientForTests} from '../src/routes/study.js';
import {requireSession,authenticatedUserId} from '../src/services/sessionAuth.js';
const socket=process.env.SYNTHETIC_STUDY_DB_SOCKET;if(!socket?.startsWith('/private/tmp/sumi-study-pg.'))throw Error('Requires disposable local fixture socket');
process.env.JWT_SECRET=randomBytes(32).toString('hex');
const pool=new pg.Pool({host:socket,port:55493,database:'postgres'});
setStudyClientForTests({rpc:async(_name,args)=>{const c=await pool.connect();try{await c.query('BEGIN');await c.query('SET LOCAL ROLE service_role');const result=await c.query('SELECT public.sync_study($1,$2::jsonb,$3::jsonb,$4::jsonb,$5::jsonb) AS data',[args.p_user_id,JSON.stringify(args.p_imports),JSON.stringify(args.p_events),JSON.stringify(args.p_preferences),JSON.stringify(args.p_legacy)]);await c.query('COMMIT');return {data:result.rows[0].data,error:null};}catch(e:any){await c.query('ROLLBACK');console.error('Fixture RPC:',e.message);return {data:null,error:{code:e.code}};}finally{c.release();}}});
const app=express();app.use(cors());app.use(express.json());app.get('/api/health',(_req,res)=>{res.json({ok:true});});
app.post('/api/auth/login',async(req,res)=>{const name=req.body.email==='alice@example.invalid'?'alice':req.body.email==='bob@example.invalid'?'bob':null;if(!name||req.body.password!=='synthetic-password'){res.status(401).json({error:'Invalid fixture login'});return;}const token=await new SignJWT({name}).setProtectedHeader({alg:'HS256'}).setSubject(name).setExpirationTime('1h').sign(new TextEncoder().encode(process.env.JWT_SECRET!));res.json({token,user:{id:name,name,email:`${name}@example.invalid`}});});
app.get('/api/flashcards',requireSession,(req,res)=>{const id=authenticatedUserId(req);const ja=id==='alice'?'猫':'犬',en=id==='alice'?'cat':'dog',es=id==='alice'?'gato':'perro';res.json({userId:id,flashcards:[{id:id==='alice'?'card-a':'card-b',front:ja,source_lang:'ja',ja,en,es,back:JSON.stringify({ja,en,es}),tags:[],created_at:'2026-12-29T00:00:00Z'}]});});
app.use('/api/study',studyRouter);app.listen(4786,'127.0.0.1',()=>console.log('Synthetic study API on localhost:4786'));
