-- Reserve generation capacity for newly saved cards and explicitly requested pronunciation.
BEGIN;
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
   INSERT INTO public.card_pronunciation_jobs(owner_id,card_id,language,phrase,priority)
   VALUES(p_owner,p_card,p_language,p_phrase,2) ON CONFLICT(owner_id,card_id,language) DO NOTHING;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.pronunciation_claim(p_global_daily integer,p_global_monthly integer,p_owner_daily integer)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE j public.card_pronunciation_jobs; existing public.card_pronunciation_jobs; reuse_count integer:=0; lease uuid:=gen_random_uuid(); path text; today timestamptz:=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'; rolling_start timestamptz:=now()-interval '720 hours';
 daily_limit integer:=least(greatest(coalesce(p_global_daily,40),1),100);
 monthly_limit integer:=least(greatest(coalesce(p_global_monthly,100),1),600);
 owner_limit integer:=least(greatest(coalesce(p_owner_daily,20),1),60);
 daily_count integer; monthly_count integer;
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
 SELECT count(*) INTO daily_count FROM public.card_pronunciation_attempts WHERE started_at>=today;
 SELECT count(*) INTO monthly_count FROM public.card_pronunciation_attempts WHERE started_at>=rolling_start;
 IF daily_count>=daily_limit OR monthly_count>=monthly_limit THEN RETURN NULL; END IF;
 SELECT * INTO j FROM public.card_pronunciation_jobs q
 WHERE status='pending' AND available_at<=now() AND attempts<3
 AND (SELECT count(*) FROM public.card_pronunciation_attempts a WHERE a.owner_id=q.owner_id AND started_at>=today)<owner_limit
 AND (q.priority>=2 OR (
   daily_count<greatest(1,floor(daily_limit*0.65)::integer)
   AND monthly_count<greatest(1,floor(monthly_limit*0.70)::integer)
   AND (SELECT count(*) FROM public.card_pronunciation_attempts a WHERE a.owner_id=q.owner_id AND started_at>=today)<greatest(1,floor(owner_limit*0.65)::integer)
 ))
 ORDER BY priority DESC,requested_at,job_id LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 path:=md5(j.owner_id)||'/'||j.job_id::text||'/'||lease::text||'.mp3';
 UPDATE public.card_pronunciation_jobs SET status='processing',attempts=attempts+1,lease_token=lease,lease_until=now()+interval '4 minutes',object_path=path WHERE job_id=j.job_id;
 INSERT INTO public.card_pronunciation_attempts(lease_token,owner_id) VALUES(lease,j.owner_id);
 RETURN jsonb_build_object('job_id',j.job_id,'language',j.language,'phrase',j.phrase,'lease_token',lease,'object_path',path);
END $$;
COMMIT;
