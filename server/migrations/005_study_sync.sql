-- Additive, service-only study data. Does not alter or delete legacy cards or schedules.
-- Run only after backup, schema inspection, and approved staged rollout.
BEGIN;
CREATE TABLE IF NOT EXISTS public.study_review_states (
  user_id text NOT NULL, card_id text NOT NULL,
  prompt_lang text NOT NULL CHECK (prompt_lang IN ('ja','en','es')),
  answer_lang text NOT NULL CHECK (answer_lang IN ('ja','en','es') AND answer_lang <> prompt_lang),
  next_review_at bigint NOT NULL CHECK (next_review_at >= 0),
  interval_days integer NOT NULL CHECK (interval_days BETWEEN 0 AND 36500),
  ease_factor double precision NOT NULL CHECK (ease_factor BETWEEN 1.3 AND 10),
  updated_at bigint NOT NULL CHECK (updated_at >= 0),
  PRIMARY KEY (user_id, card_id, prompt_lang, answer_lang)
);
CREATE TABLE IF NOT EXISTS public.study_review_events (
  user_id text NOT NULL, event_id uuid NOT NULL, card_id text NOT NULL,
  prompt_lang text NOT NULL, answer_lang text NOT NULL, rating text NOT NULL CHECK (rating IN ('again','good','easy')),
  reviewed_at bigint NOT NULL, study_day date NOT NULL,
  PRIMARY KEY (user_id, event_id)
);
CREATE INDEX IF NOT EXISTS study_review_events_user_day ON public.study_review_events(user_id,study_day);
CREATE TABLE IF NOT EXISTS public.study_preferences (
  user_id text NOT NULL, key text NOT NULL CHECK (key IN ('nativeLang','learningMode','quizSize','secondaryLang','preferredTTSLang')),
  value jsonb NOT NULL, updated_at bigint NOT NULL,
  PRIMARY KEY (user_id,key)
);
CREATE TABLE IF NOT EXISTS public.study_legacy_progress (
  user_id text PRIMARY KEY, claim_id uuid UNIQUE NOT NULL, stars integer NOT NULL CHECK (stars BETWEEN 0 AND 1000000), days date[] NOT NULL CHECK (cardinality(days)<=3650)
);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['study_review_states','study_review_events','study_preferences','study_legacy_progress'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- All writes serialized per account; events are idempotent and only owned cards can be rated.
CREATE OR REPLACE FUNCTION public.sync_study(p_user_id text, p_imports jsonb DEFAULT '[]', p_events jsonb DEFAULT '[]', p_preferences jsonb DEFAULT '[]', p_legacy jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE item jsonb; old_event public.study_review_events; old_state public.study_review_states;
  now_ms bigint := floor(extract(epoch from clock_timestamp())*1000); event_time bigint;
  new_ease double precision; new_interval integer; new_next bigint; quality integer;
  card text; prompt text; answer text; v_event_id uuid; rating_value text; day_value date;
  accepted jsonb := '[]'::jsonb; discarded jsonb := '[]'::jsonb; states jsonb; prefs jsonb; days jsonb; points bigint; legacy_status text := 'none'; legacy_id uuid;
BEGIN
  IF p_user_id IS NULL OR btrim(p_user_id)='' OR length(p_user_id)>256 THEN RAISE EXCEPTION 'Invalid account'; END IF;
  IF jsonb_typeof(p_imports)<>'array' OR jsonb_array_length(p_imports)>1000 OR jsonb_typeof(p_events)<>'array' OR jsonb_array_length(p_events)>200 OR jsonb_typeof(p_preferences)<>'array' OR jsonb_array_length(p_preferences)>5 THEN RAISE EXCEPTION 'Invalid batch'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('study:'||p_user_id,0));
  FOR item IN SELECT value FROM jsonb_array_elements(p_imports) LOOP
    card:=item->>'cardId'; prompt:=item->>'promptLang'; answer:=item->>'answerLang';
    IF EXISTS (SELECT 1 FROM public.user_flashcards f WHERE f.id::text=card AND f.user_id::text=p_user_id) THEN
      INSERT INTO public.study_review_states(user_id,card_id,prompt_lang,answer_lang,next_review_at,interval_days,ease_factor,updated_at)
      VALUES(p_user_id,card,prompt,answer,(item->>'nextReviewAt')::bigint,(item->>'intervalDays')::int,(item->>'easeFactor')::double precision,least((item->>'updatedAt')::bigint,now_ms)) ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
  FOR item IN SELECT value FROM jsonb_array_elements(p_events) LOOP
    card:=item->>'cardId'; prompt:=item->>'promptLang'; answer:=item->>'answerLang'; v_event_id:=(item->>'id')::uuid; rating_value:=item->>'rating'; event_time:=(item->>'reviewedAt')::bigint; day_value:=(item->>'studyDay')::date;
    SELECT * INTO old_event FROM public.study_review_events e WHERE e.user_id=p_user_id AND e.event_id=v_event_id;
    IF FOUND THEN
      IF old_event.card_id<>card OR old_event.prompt_lang<>prompt OR old_event.answer_lang<>answer OR old_event.rating<>rating_value OR old_event.reviewed_at<>event_time OR old_event.study_day<>day_value THEN RAISE EXCEPTION 'Review event conflict' USING ERRCODE='23505'; END IF;
      accepted:=accepted||jsonb_build_array(v_event_id::text); CONTINUE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.user_flashcards f WHERE f.id::text=card AND f.user_id::text=p_user_id) THEN
      discarded:=discarded||jsonb_build_array(v_event_id::text); CONTINUE;
    END IF;
    INSERT INTO public.study_review_states VALUES(p_user_id,card,prompt,answer,now_ms,0,2.5,0) ON CONFLICT DO NOTHING;
    SELECT * INTO old_state FROM public.study_review_states s WHERE s.user_id=p_user_id AND s.card_id=card AND s.prompt_lang=prompt AND s.answer_lang=answer FOR UPDATE;
    quality:=CASE rating_value WHEN 'again' THEN 0 WHEN 'good' THEN 3 WHEN 'easy' THEN 5 ELSE NULL END;
    IF quality IS NULL THEN RAISE EXCEPTION 'Invalid rating'; END IF;
    new_ease:=greatest(1.3,least(10,old_state.ease_factor+0.1-(5-quality)*(0.08+(5-quality)*0.02)));
    -- Apply events in server commit order; older offline events never move the scheduling base backward.
    new_next:=greatest(old_state.updated_at,least(event_time,now_ms));
    IF rating_value='again' THEN new_interval:=0;new_next:=new_next+600000;
    ELSE new_interval:=least(36500,CASE WHEN old_state.interval_days=0 THEN CASE WHEN rating_value='easy' THEN 3 ELSE 1 END WHEN old_state.interval_days=1 THEN CASE WHEN rating_value='easy' THEN 8 ELSE 6 END ELSE greatest(1,round(old_state.interval_days*new_ease)::int) END);new_next:=new_next+new_interval::bigint*86400000; END IF;
    UPDATE public.study_review_states SET interval_days=new_interval,ease_factor=new_ease,next_review_at=new_next,updated_at=greatest(old_state.updated_at,least(event_time,now_ms)) WHERE user_id=p_user_id AND card_id=card AND prompt_lang=prompt AND answer_lang=answer;
    INSERT INTO public.study_review_events VALUES(p_user_id,v_event_id,card,prompt,answer,rating_value,event_time,least(day_value,current_date+1));
    -- Store raw study day for exact retry identity (validated in the route).
    IF day_value<>least(day_value,current_date+1) THEN RAISE EXCEPTION 'Invalid date'; END IF;
    accepted:=accepted||jsonb_build_array(v_event_id::text);
  END LOOP;
  FOR item IN SELECT value FROM jsonb_array_elements(p_preferences) LOOP
    INSERT INTO public.study_preferences(user_id,key,value,updated_at) VALUES(p_user_id,item->>'key',item->'value',least((item->>'updatedAt')::bigint,now_ms))
      ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at WHERE excluded.updated_at>study_preferences.updated_at;
  END LOOP;
  IF p_legacy IS NOT NULL AND jsonb_typeof(p_legacy)='object' THEN
    legacy_id:=(p_legacy->>'id')::uuid;
    INSERT INTO public.study_legacy_progress(user_id,claim_id,stars,days)
    VALUES(p_user_id,legacy_id,(p_legacy->>'stars')::int,ARRAY(SELECT value::date FROM jsonb_array_elements_text(p_legacy->'days') WHERE value::date<=current_date+1)) ON CONFLICT DO NOTHING;
    IF EXISTS (SELECT 1 FROM public.study_legacy_progress l WHERE l.user_id=p_user_id AND l.claim_id=legacy_id) THEN legacy_status:='accepted';
    ELSIF EXISTS (SELECT 1 FROM public.study_legacy_progress l WHERE l.user_id=p_user_id) THEN legacy_status:='already_imported';
    ELSE legacy_status:='already_claimed'; END IF;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('cardId',s.card_id,'promptLang',s.prompt_lang,'answerLang',s.answer_lang,'nextReviewAt',s.next_review_at,'intervalDays',s.interval_days,'easeFactor',s.ease_factor,'updatedAt',s.updated_at)),'[]') INTO states FROM public.study_review_states s WHERE s.user_id=p_user_id AND EXISTS (SELECT 1 FROM public.user_flashcards f WHERE f.id::text=s.card_id AND f.user_id::text=p_user_id);
  SELECT coalesce(jsonb_agg(jsonb_build_object('key',s.key,'value',s.value,'updatedAt',s.updated_at)),'[]') INTO prefs FROM public.study_preferences s WHERE s.user_id=p_user_id;
  SELECT coalesce(jsonb_agg(DISTINCT e.study_day),'[]'),coalesce(sum(CASE e.rating WHEN 'easy' THEN 2 WHEN 'good' THEN 1 ELSE 0 END),0) INTO days,points FROM public.study_review_events e WHERE e.user_id=p_user_id;
  SELECT coalesce(jsonb_agg(DISTINCT value),'[]') INTO days FROM (SELECT e.study_day AS value FROM public.study_review_events e WHERE e.user_id=p_user_id UNION SELECT unnest(l.days) FROM public.study_legacy_progress l WHERE l.user_id=p_user_id) all_days;
  points:=points+coalesce((SELECT l.stars::bigint*2 FROM public.study_legacy_progress l WHERE l.user_id=p_user_id),0);
  RETURN jsonb_build_object('legacyStatus',legacy_status,'states',states,'preferences',prefs,'accepted',accepted,'discarded',discarded,'stats',jsonb_build_object('days',days,'points',points),'serverTime',now_ms);
END $$;
REVOKE ALL ON FUNCTION public.sync_study(text,jsonb,jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sync_study(text,jsonb,jsonb,jsonb,jsonb) TO service_role;
COMMIT;
