import { expect,it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
it('reserves the hard daily and owner budget for saved or requested audio rather than backfill',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
   CREATE SCHEMA storage;
   CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text);
   ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
   CREATE TABLE public.user_flashcards(id text PRIMARY KEY,user_id text NOT NULL,en text,ja text,es text);
   INSERT INTO user_flashcards VALUES('old','alice','old one','古い一',NULL),('older','alice','old two','古い二',NULL);`);
  for(const name of ['007_pronunciation_cache.sql','008_pronunciation_reserve.sql']) await db.exec(await readFile(new URL('../migrations/'+name,import.meta.url),'utf8'));
  const claim=async()=> (await db.query<{job:any}>('SELECT pronunciation_claim(4,10,4) AS job')).rows[0].job;
  const finish=async(job:any)=>db.query('SELECT pronunciation_complete($1,$2,true)',[job.job_id,job.lease_token]);
  expect((await db.query('SELECT DISTINCT priority FROM card_pronunciation_jobs')).rows).toEqual([{priority:0}]);
  await finish(await claim());await finish(await claim());expect(await claim()).toBeNull();
  await db.exec("INSERT INTO user_flashcards VALUES('new','alice','new phrase',NULL,NULL)");
  const fresh=await claim();expect(fresh.phrase).toBe('new phrase');await finish(fresh);
  expect(await claim()).toBeNull();
  const waiting=(await db.query<{card_id:string,language:string}>("SELECT card_id,language FROM card_pronunciation_jobs WHERE status='pending' LIMIT 1")).rows[0];
  await db.query("SELECT pronunciation_prioritize('alice',$1,$2)",[waiting.card_id,waiting.language]);
  await finish(await claim());expect(await claim()).toBeNull();
  expect((await db.query("SELECT count(*)::int AS n FROM card_pronunciation_attempts")).rows).toEqual([{n:4}]);
  expect((await db.query("SELECT count(*)::int AS n FROM user_flashcards")).rows).toEqual([{n:3}]);
  await db.exec('SET ROLE authenticated');
  await expect(db.query('SELECT pronunciation_claim(4,10,4)')).rejects.toThrow();
 } finally {await db.close();}
},30000);
