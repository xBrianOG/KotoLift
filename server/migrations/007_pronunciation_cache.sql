-- Private, durable pronunciation queue. Existing cards and plugin schemas are unchanged.
-- Deployment: backup first; verify the project and bucket name; apply before enabling the worker.
BEGIN;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('card-pronunciation-v1','card-pronunciation-v1',false,2097152,ARRAY['audio/mpeg'])
ON CONFLICT(id) DO NOTHING;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM storage.buckets WHERE id='card-pronunciation-v1' AND
  (public IS DISTINCT FROM false OR file_size_limit IS DISTINCT FROM 2097152::bigint OR allowed_mime_types IS DISTINCT FROM ARRAY['audio/mpeg'])) THEN
   RAISE EXCEPTION 'Existing pronunciation bucket has unexpected settings';
 END IF;
END $$;
-- Restrictive policies also protect this bucket against any other permissive storage policy.
DROP POLICY IF EXISTS private_card_pronunciation_bucket ON storage.objects;
CREATE POLICY private_card_pronunciation_bucket ON storage.objects AS RESTRICTIVE
 FOR ALL TO anon,authenticated USING (bucket_id <> 'card-pronunciation-v1')
 WITH CHECK (bucket_id <> 'card-pronunciation-v1');

CREATE TABLE IF NOT EXISTS public.card_pronunciation_jobs (
 job_id uuid NOT NULL DEFAULT gen_random_uuid(),
 owner_id text NOT NULL,
 card_id text NOT NULL,
 language text NOT NULL CHECK(language IN ('en','ja')),
 phrase text NOT NULL CHECK(char_length(phrase) BETWEEN 1 AND 240),
 voice_version text NOT NULL DEFAULT 'selected-v1' CHECK(voice_version='selected-v1'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','ready','static','error')),
 priority smallint NOT NULL DEFAULT 1 CHECK(priority BETWEEN 0 AND 2),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 available_at timestamptz NOT NULL DEFAULT now(),
 requested_at timestamptz NOT NULL DEFAULT now(),
 lease_token uuid,
 lease_until timestamptz,
 object_path text,
 static_url text,
 PRIMARY KEY (job_id),
 UNIQUE(owner_id,card_id,language)
);
-- An old lease always has its own unique object path, so cleanup never deletes a newer recording.
CREATE TABLE IF NOT EXISTS public.card_pronunciation_cleanup (
 object_path text PRIMARY KEY, delete_after timestamptz NOT NULL
);
-- Attempt ledger gives a shared, durable hard ceiling even with concurrent worker instances.
CREATE TABLE IF NOT EXISTS public.card_pronunciation_attempts (
 lease_token uuid PRIMARY KEY, owner_id text NOT NULL,
 started_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pronunciation_jobs_pending ON public.card_pronunciation_jobs(status,available_at,requested_at);
CREATE INDEX IF NOT EXISTS pronunciation_attempts_owner_started ON public.card_pronunciation_attempts(owner_id,started_at);
CREATE INDEX IF NOT EXISTS pronunciation_attempts_started ON public.card_pronunciation_attempts(started_at);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['card_pronunciation_jobs','card_pronunciation_cleanup','card_pronunciation_attempts'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO service_role',t);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.pronunciation_retire_path(p_path text)
 RETURNS void LANGUAGE sql SET search_path=public,pg_temp AS $$
 INSERT INTO public.card_pronunciation_cleanup(object_path,delete_after)
 SELECT p_path,now()+interval '20 minutes' WHERE p_path IS NOT NULL
 ON CONFLICT(object_path) DO UPDATE SET delete_after=greatest(card_pronunciation_cleanup.delete_after,excluded.delete_after)
$$;

CREATE OR REPLACE FUNCTION public.pronunciation_sync_side(p_owner text,p_card text,p_language text,p_phrase text)
RETURNS void LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE j public.card_pronunciation_jobs;
BEGIN
 -- Compare exact text (no punctuation stripping, no transliteration).
 SELECT * INTO j FROM public.card_pronunciation_jobs WHERE owner_id=p_owner AND card_id=p_card AND language=p_language FOR UPDATE;
 IF FOUND THEN
   IF j.phrase IS NOT DISTINCT FROM p_phrase THEN RETURN; END IF;
   PERFORM public.pronunciation_retire_path(j.object_path);
   DELETE FROM public.card_pronunciation_jobs WHERE job_id=j.job_id;
 END IF;
 -- Unsupported/empty or over-limit phrases are not submitted to the model.
 IF p_owner IS NOT NULL AND btrim(p_owner)<>'' AND p_card IS NOT NULL AND p_phrase IS NOT NULL AND btrim(p_phrase)<>'' AND char_length(p_phrase)<=240 THEN
   INSERT INTO public.card_pronunciation_jobs(owner_id,card_id,language,phrase)
   VALUES(p_owner,p_card,p_language,p_phrase) ON CONFLICT(owner_id,card_id,language) DO NOTHING;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.pronunciation_sync_card()
RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE j public.card_pronunciation_jobs;
BEGIN
 IF TG_OP='DELETE' THEN
  FOR j IN SELECT * FROM public.card_pronunciation_jobs WHERE owner_id=OLD.user_id::text AND card_id=OLD.id::text FOR UPDATE LOOP
   PERFORM public.pronunciation_retire_path(j.object_path);
   DELETE FROM public.card_pronunciation_jobs WHERE job_id=j.job_id;
  END LOOP;
  RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' AND (OLD.id IS DISTINCT FROM NEW.id OR OLD.user_id IS DISTINCT FROM NEW.user_id) THEN
  FOR j IN SELECT * FROM public.card_pronunciation_jobs WHERE owner_id=OLD.user_id::text AND card_id=OLD.id::text FOR UPDATE LOOP
   PERFORM public.pronunciation_retire_path(j.object_path);
   DELETE FROM public.card_pronunciation_jobs WHERE job_id=j.job_id;
  END LOOP;
 END IF;
 PERFORM public.pronunciation_sync_side(NEW.user_id::text,NEW.id::text,'en',NEW.en);
 PERFORM public.pronunciation_sync_side(NEW.user_id::text,NEW.id::text,'ja',NEW.ja);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sync_card_pronunciation ON public.user_flashcards;
CREATE TRIGGER sync_card_pronunciation AFTER INSERT OR UPDATE OF en,ja,user_id,id OR DELETE ON public.user_flashcards
 FOR EACH ROW EXECUTE FUNCTION public.pronunciation_sync_card();
-- Initial backfill is metadata only; the worker consumes it under the same budgets.
INSERT INTO public.card_pronunciation_jobs(owner_id,card_id,language,phrase,priority)
 SELECT c.user_id::text,c.id::text,side.language,side.phrase,0 FROM public.user_flashcards c
 CROSS JOIN LATERAL (VALUES ('en',c.en),('ja',c.ja)) AS side(language,phrase)
 WHERE c.user_id IS NOT NULL AND btrim(c.user_id::text)<>'' AND c.id IS NOT NULL AND side.phrase IS NOT NULL AND btrim(side.phrase)<>'' AND char_length(side.phrase)<=240
 ON CONFLICT(owner_id,card_id,language) DO NOTHING;

-- One model lease globally; no lock is held during network inference.
-- Daily/rolling 30-day budgets are intentionally conservative and can be lowered but not raised by config.
CREATE OR REPLACE FUNCTION public.pronunciation_claim(p_global_daily integer,p_global_monthly integer,p_owner_daily integer)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE j public.card_pronunciation_jobs; existing public.card_pronunciation_jobs; reuse_count integer:=0; lease uuid:=gen_random_uuid(); path text; today timestamptz:=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'; rolling_start timestamptz:=now()-interval '720 hours';
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtext('pronunciation-worker-v1')) THEN RETURN NULL; END IF;
 FOR j IN SELECT * FROM public.card_pronunciation_jobs WHERE status='processing' AND lease_until<=now() FOR UPDATE SKIP LOCKED LOOP
  PERFORM public.pronunciation_retire_path(j.object_path);
  UPDATE public.card_pronunciation_jobs SET status=CASE WHEN attempts>=3 THEN 'error' ELSE 'pending' END,lease_token=NULL,lease_until=NULL,object_path=NULL,available_at=now() WHERE job_id=j.job_id;
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.card_pronunciation_jobs WHERE status='processing') THEN RETURN NULL; END IF;
 -- Reuse a ready recording only inside the same authenticated account, exact text,
 -- same language and voice version. Never expose or share another account's data.
 LOOP
  SELECT * INTO j FROM public.card_pronunciation_jobs q WHERE q.status='pending'
   AND EXISTS(SELECT 1 FROM public.card_pronunciation_jobs r WHERE r.owner_id=q.owner_id AND r.language=q.language AND r.phrase=q.phrase AND r.voice_version=q.voice_version AND r.status IN ('ready','static'))
   ORDER BY q.priority DESC,q.requested_at,q.job_id LIMIT 1 FOR UPDATE SKIP LOCKED;
  EXIT WHEN NOT FOUND OR reuse_count>=20;
  SELECT * INTO existing FROM public.card_pronunciation_jobs r WHERE r.owner_id=j.owner_id AND r.language=j.language AND r.phrase=j.phrase AND r.voice_version=j.voice_version AND r.status IN ('ready','static') LIMIT 1 FOR UPDATE SKIP LOCKED;
  EXIT WHEN NOT FOUND;
  UPDATE public.card_pronunciation_jobs SET status=existing.status,object_path=existing.object_path,static_url=existing.static_url WHERE job_id=j.job_id;
  reuse_count:=reuse_count+1;
 END LOOP;
 DELETE FROM public.card_pronunciation_attempts WHERE started_at<rolling_start;
 IF (SELECT count(*) FROM public.card_pronunciation_attempts WHERE started_at>=today)>=least(greatest(coalesce(p_global_daily,40),1),100)
 OR (SELECT count(*) FROM public.card_pronunciation_attempts WHERE started_at>=rolling_start)>=least(greatest(coalesce(p_global_monthly,100),1),600) THEN RETURN NULL; END IF;
 SELECT * INTO j FROM public.card_pronunciation_jobs q
 WHERE status='pending' AND available_at<=now() AND attempts<3
 AND (SELECT count(*) FROM public.card_pronunciation_attempts a WHERE a.owner_id=q.owner_id AND started_at>=today)<least(greatest(coalesce(p_owner_daily,20),1),60)
 ORDER BY priority DESC,requested_at,job_id LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 path:=md5(j.owner_id)||'/'||j.job_id::text||'/'||lease::text||'.mp3';
 UPDATE public.card_pronunciation_jobs SET status='processing',attempts=attempts+1,lease_token=lease,lease_until=now()+interval '4 minutes',object_path=path WHERE job_id=j.job_id;
 INSERT INTO public.card_pronunciation_attempts(lease_token,owner_id) VALUES(lease,j.owner_id);
 RETURN jsonb_build_object('job_id',j.job_id,'language',j.language,'phrase',j.phrase,'lease_token',lease,'object_path',path);
END $$;

-- Complete only the exact live lease. Old results can never attach to changed text.
CREATE OR REPLACE FUNCTION public.pronunciation_complete(p_job uuid,p_lease uuid,p_success boolean,p_static_url text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE j public.card_pronunciation_jobs;
BEGIN
 SELECT * INTO j FROM public.card_pronunciation_jobs WHERE job_id=p_job AND status='processing' AND lease_token=p_lease AND lease_until>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_success THEN
  IF p_static_url IS NOT NULL THEN
   IF p_static_url !~ '^/assets/pronunciation-(mottainai-v3\.mp3|v3/(en|ja)/[a-zA-Z0-9._-]+\.mp3)$' THEN RAISE EXCEPTION 'Invalid static audio path'; END IF;
   UPDATE public.card_pronunciation_jobs SET status='static',static_url=p_static_url,object_path=NULL,lease_until=NULL,lease_token=NULL WHERE job_id=j.job_id;
   DELETE FROM public.card_pronunciation_attempts WHERE lease_token=p_lease;
  ELSE
   UPDATE public.card_pronunciation_jobs SET status='ready',lease_until=NULL,lease_token=NULL WHERE job_id=j.job_id;
  END IF;
 ELSE
  PERFORM public.pronunciation_retire_path(j.object_path);
  UPDATE public.card_pronunciation_jobs SET status=CASE WHEN attempts>=3 THEN 'error' ELSE 'pending' END,
    available_at=now()+make_interval(secs=>least(120,attempts*20)),object_path=NULL,lease_until=NULL,lease_token=NULL WHERE job_id=j.job_id;
 END IF;
 RETURN true;
END $$;

-- Only paths with no current references can be deleted. New leases use new paths;
-- reuse is possible only from existing ready rows, and therefore cannot revive these paths.
CREATE OR REPLACE FUNCTION public.pronunciation_cleanup_batch()
RETURNS jsonb LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT coalesce(jsonb_agg(object_path),'[]'::jsonb) FROM (
   SELECT q.object_path FROM public.card_pronunciation_cleanup q WHERE q.delete_after<=now()
   AND NOT EXISTS(SELECT 1 FROM public.card_pronunciation_jobs j WHERE j.object_path=q.object_path)
   ORDER BY q.delete_after LIMIT 10
 ) candidates
$$;

CREATE OR REPLACE FUNCTION public.pronunciation_status(p_owner text,p_card text,p_language text)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=public,pg_temp AS $$
DECLARE current_phrase text; j public.card_pronunciation_jobs;
BEGIN
 SELECT CASE p_language WHEN 'en' THEN c.en WHEN 'ja' THEN c.ja WHEN 'es' THEN c.es ELSE NULL END INTO current_phrase
 FROM public.user_flashcards c WHERE c.user_id::text=p_owner AND c.id::text=p_card;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_language NOT IN ('ja','en') THEN RETURN jsonb_build_object('status','unsupported','text',current_phrase); END IF;
 IF current_phrase IS NULL OR btrim(current_phrase)='' THEN RETURN jsonb_build_object('status','empty','text',current_phrase); END IF;
 IF char_length(current_phrase)>240 THEN RETURN jsonb_build_object('status','too_long','text',current_phrase); END IF;
 SELECT * INTO j FROM public.card_pronunciation_jobs q WHERE q.owner_id=p_owner AND q.card_id=p_card AND q.language=p_language AND q.phrase=current_phrase;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','pending','text',current_phrase); END IF;
 RETURN jsonb_build_object('status',CASE WHEN j.status='processing' THEN 'pending' ELSE j.status END,'text',current_phrase,
  'processing',j.status='processing','object_path',CASE WHEN j.status='ready' THEN j.object_path ELSE NULL END,
  'static_url',CASE WHEN j.status='static' THEN j.static_url ELSE NULL END);
END $$;

-- Only authentic account text is queued. Visible cards move ahead of background backfill.
CREATE OR REPLACE FUNCTION public.pronunciation_prioritize(p_owner text,p_card text,p_language text)
RETURNS void LANGUAGE sql SET search_path=public,pg_temp AS $$
 UPDATE public.card_pronunciation_jobs SET priority=2
 WHERE owner_id=p_owner AND card_id=p_card AND language=p_language AND status='pending' AND priority<2
$$;

CREATE OR REPLACE FUNCTION public.pronunciation_budget_available(p_owner text,p_global_daily integer,p_global_monthly integer,p_owner_daily integer)
RETURNS boolean LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT (SELECT count(*) FROM public.card_pronunciation_attempts WHERE started_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')<least(greatest(coalesce(p_global_daily,40),1),100)
 AND (SELECT count(*) FROM public.card_pronunciation_attempts WHERE started_at>=now()-interval '720 hours')<least(greatest(coalesce(p_global_monthly,100),1),600)
 AND (SELECT count(*) FROM public.card_pronunciation_attempts WHERE owner_id=p_owner AND started_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')<least(greatest(coalesce(p_owner_daily,20),1),60)
$$;

CREATE OR REPLACE FUNCTION public.pronunciation_retry(p_owner text,p_card text,p_language text)
RETURNS boolean LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE public.card_pronunciation_jobs j SET status='pending',attempts=0,priority=2,available_at=now(),requested_at=now()
 WHERE j.owner_id=p_owner AND j.card_id=p_card AND j.language=p_language AND j.status='error'
 AND EXISTS(SELECT 1 FROM public.user_flashcards c WHERE c.user_id::text=p_owner AND c.id::text=p_card);
 RETURN FOUND;
END $$;

DO $$ DECLARE f text; BEGIN
 FOREACH f IN ARRAY ARRAY['pronunciation_retire_path(text)','pronunciation_sync_side(text,text,text,text)','pronunciation_sync_card()','pronunciation_claim(integer,integer,integer)','pronunciation_complete(uuid,uuid,boolean,text)','pronunciation_cleanup_batch()','pronunciation_status(text,text,text)','pronunciation_retry(text,text,text)','pronunciation_prioritize(text,text,text)','pronunciation_budget_available(text,integer,integer,integer)'] LOOP
  EXECUTE 'REVOKE ALL ON FUNCTION public.'||f||' FROM PUBLIC,anon,authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.'||f||' TO service_role';
 END LOOP;
END $$;
COMMIT;
