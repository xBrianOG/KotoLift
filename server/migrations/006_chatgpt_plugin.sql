-- Add-only ChatGPT plugin tables. Apply only after backup, schema inspection and staging tests.
-- All tokens, user grants and idempotency receipts are backend/service-role-only.
BEGIN;
CREATE TABLE IF NOT EXISTS public.chatgpt_oauth_requests (
  request_hash text PRIMARY KEY CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  client_id text NOT NULL, redirect_uri text NOT NULL, code_challenge text NOT NULL,
  state text NOT NULL, scopes text[] NOT NULL, resource text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.chatgpt_oauth_codes (
  code_hash text PRIMARY KEY CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  user_id text NOT NULL, client_id text NOT NULL, redirect_uri text NOT NULL,
  code_challenge text NOT NULL, scopes text[] NOT NULL, resource text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.chatgpt_oauth_grants (
  user_id text NOT NULL, client_id text NOT NULL, scopes text[] NOT NULL, resource text NOT NULL,
  access_hash text UNIQUE NOT NULL CHECK (access_hash ~ '^[0-9a-f]{64}$'),
  refresh_hash text UNIQUE CHECK (refresh_hash IS NULL OR refresh_hash ~ '^[0-9a-f]{64}$'),
  access_expires_at timestamptz NOT NULL, refresh_expires_at timestamptz,
  linked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,client_id)
);
CREATE TABLE IF NOT EXISTS public.chatgpt_save_receipts (
  user_id text NOT NULL, request_id text NOT NULL CHECK(length(request_id) BETWEEN 1 AND 128),
  fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
  card_id text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,request_id)
);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['chatgpt_oauth_requests','chatgpt_oauth_codes','chatgpt_oauth_grants','chatgpt_save_receipts'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- Consume one request and, only after app-account consent, bind a short-lived authorization code.
CREATE OR REPLACE FUNCTION public.chatgpt_finish_authorization(p_request_hash text,p_user_id text,p_code_hash text,p_client_id text,p_resource text,p_native_lang text,p_learning_lang text)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE r public.chatgpt_oauth_requests;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.email_users u WHERE u.id::text=p_user_id) THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('chatgpt-oauth:'||p_user_id,0));
  DELETE FROM public.chatgpt_oauth_requests WHERE request_hash=p_request_hash AND client_id=p_client_id AND resource=p_resource AND expires_at>now() RETURNING * INTO r;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF p_code_hash IS NOT NULL THEN
    -- Confirm the exact account's native and target languages as part of the same consent transaction.
    -- No preference write if cancelled or on a write-only consent.
    IF 'study:read'=ANY(r.scopes) THEN
      IF p_native_lang IS NULL OR p_learning_lang IS NULL OR p_native_lang NOT IN ('ja','en','es') OR p_learning_lang NOT IN ('ja','en','es') OR p_native_lang=p_learning_lang THEN
        RAISE EXCEPTION 'Confirm two distinct learning languages';
      END IF;
      PERFORM pg_advisory_xact_lock(hashtextextended('study:'||p_user_id,0));
      INSERT INTO public.study_preferences(user_id,key,value,updated_at)
      VALUES (p_user_id,'nativeLang',to_jsonb(p_native_lang),floor(extract(epoch from clock_timestamp())*1000)),
        (p_user_id,'secondaryLang',to_jsonb(p_learning_lang),floor(extract(epoch from clock_timestamp())*1000))
      ON CONFLICT (user_id,key) DO UPDATE SET value=excluded.value,updated_at=greatest(study_preferences.updated_at,excluded.updated_at);
    END IF;
    INSERT INTO public.chatgpt_oauth_codes VALUES(p_code_hash,p_user_id,r.client_id,r.redirect_uri,r.code_challenge,r.scopes,r.resource,now()+interval '5 minutes');
  END IF;
  RETURN jsonb_build_object('redirect_uri',r.redirect_uri,'state',r.state);
END $$;

-- SDK checks S256 before calling this atomic code-consumption transaction.
CREATE OR REPLACE FUNCTION public.chatgpt_exchange_code(p_code_hash text,p_client_id text,p_redirect_uri text,p_resource text,p_access_hash text,p_refresh_hash text)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE c public.chatgpt_oauth_codes;
BEGIN
  SELECT * INTO c FROM public.chatgpt_oauth_codes WHERE code_hash=p_code_hash AND client_id=p_client_id AND redirect_uri=p_redirect_uri AND resource=p_resource AND expires_at>now();
  IF NOT FOUND THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('chatgpt-oauth:'||c.user_id,0));
  DELETE FROM public.chatgpt_oauth_codes WHERE code_hash=p_code_hash AND client_id=p_client_id AND redirect_uri=p_redirect_uri AND resource=p_resource AND expires_at>now() RETURNING * INTO c;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.email_users u WHERE u.id::text=c.user_id) THEN RETURN NULL; END IF;
  IF 'offline_access' = ANY(c.scopes) AND p_refresh_hash IS NULL THEN RAISE EXCEPTION 'Missing refresh token'; END IF;
  INSERT INTO public.chatgpt_oauth_grants(user_id,client_id,scopes,resource,access_hash,refresh_hash,access_expires_at,refresh_expires_at)
  VALUES(c.user_id,c.client_id,c.scopes,c.resource,p_access_hash,CASE WHEN 'offline_access'=ANY(c.scopes) THEN p_refresh_hash ELSE NULL END,now()+interval '1 hour',CASE WHEN 'offline_access'=ANY(c.scopes) THEN now()+interval '30 days' ELSE NULL END)
  ON CONFLICT(user_id,client_id) DO UPDATE SET scopes=excluded.scopes,resource=excluded.resource,access_hash=excluded.access_hash,refresh_hash=excluded.refresh_hash,access_expires_at=excluded.access_expires_at,refresh_expires_at=excluded.refresh_expires_at,linked_at=now();
  RETURN jsonb_build_object('scopes',c.scopes);
END $$;

-- Atomic refresh rotation: a replayed refresh token cannot mint a second access token.
CREATE OR REPLACE FUNCTION public.chatgpt_rotate_grant(p_refresh_hash text,p_client_id text,p_resource text,p_access_hash text,p_new_refresh_hash text)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE g public.chatgpt_oauth_grants;
BEGIN
  UPDATE public.chatgpt_oauth_grants SET access_hash=p_access_hash,refresh_hash=p_new_refresh_hash,access_expires_at=now()+interval '1 hour'
  WHERE refresh_hash=p_refresh_hash AND client_id=p_client_id AND resource=p_resource AND refresh_expires_at>now() AND 'offline_access'=ANY(scopes)
  AND EXISTS(SELECT 1 FROM public.email_users u WHERE u.id::text=chatgpt_oauth_grants.user_id)
  RETURNING * INTO g;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('scopes',g.scopes);
END $$;

-- Account disconnect removes access, refresh and outstanding consent codes in one transaction.
CREATE OR REPLACE FUNCTION public.chatgpt_disconnect(p_user_id text,p_client_id text,p_resource text)
RETURNS void LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('chatgpt-oauth:'||p_user_id,0));
  DELETE FROM public.chatgpt_oauth_codes WHERE user_id=p_user_id AND client_id=p_client_id AND resource=p_resource;
  DELETE FROM public.chatgpt_oauth_grants WHERE user_id=p_user_id AND client_id=p_client_id AND resource=p_resource;
END $$;

-- Recheck the live grant in the write transaction, lock by owner, and persist the reply with the card.
CREATE OR REPLACE FUNCTION public.chatgpt_save_flashcard(p_access_hash text,p_client_id text,p_resource text,p_request_id text,p_fingerprint text,p_card_id text,p_card jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE g public.chatgpt_oauth_grants; old public.chatgpt_save_receipts; existing_id text; front_lang text; front_text text; native_lang text; learning_lang text; result jsonb; card_row public.user_flashcards;
BEGIN
  SELECT * INTO g FROM public.chatgpt_oauth_grants WHERE access_hash=p_access_hash AND client_id=p_client_id AND resource=p_resource AND access_expires_at>now() AND 'flashcards:write'=ANY(scopes) FOR SHARE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.email_users u WHERE u.id::text=g.user_id) THEN RETURN jsonb_build_object('status','authorization_required'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('chatgpt-save:'||g.user_id,0));
  SELECT * INTO old FROM public.chatgpt_save_receipts WHERE user_id=g.user_id AND request_id=p_request_id;
  IF FOUND THEN
    IF old.fingerprint<>p_fingerprint THEN RETURN jsonb_build_object('status','request_conflict'); END IF;
    RETURN old.result;
  END IF;
  IF (SELECT count(*) FROM public.chatgpt_save_receipts WHERE user_id=g.user_id AND created_at>now()-interval '1 hour')>=60 THEN RETURN jsonb_build_object('status','rate_limited'); END IF;
  IF jsonb_typeof(p_card)<>'object' OR length(btrim(coalesce(p_card->>'ja','')))>500 OR length(btrim(coalesce(p_card->>'en','')))>500 OR length(btrim(coalesce(p_card->>'es','')))>500 OR length(coalesce(p_card->>'notes',''))>1200 OR jsonb_typeof(p_card->'tags')<>'array' OR jsonb_array_length(p_card->'tags')>12 OR (SELECT count(*) FROM unnest(ARRAY[p_card->>'ja',p_card->>'en',p_card->>'es']) v WHERE length(btrim(coalesce(v,'')))>0)<2 THEN RAISE EXCEPTION 'Invalid flashcard'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_card->'tags') t WHERE length(t)>80 OR left(lower(btrim(t)),length('__sumitomo_library_v1__'))='__sumitomo_library_v1__') THEN RAISE EXCEPTION 'Invalid flashcard tags'; END IF;
  -- With the new profile scope, prevent a mismatched model-supplied language pair unless explicitly overridden.
  IF 'study:read'=ANY(g.scopes) AND NOT coalesce((p_card->>'explicit_language_override')::boolean,false) THEN
    SELECT value #>> '{}' INTO native_lang FROM public.study_preferences WHERE user_id=g.user_id AND key='nativeLang';
    SELECT value #>> '{}' INTO learning_lang FROM public.study_preferences WHERE user_id=g.user_id AND key='secondaryLang';
    IF native_lang IN ('ja','en','es') AND learning_lang IN ('ja','en','es') AND native_lang<>learning_lang
      AND (length(btrim(coalesce(p_card->>native_lang,'')))=0 OR length(btrim(coalesce(p_card->>learning_lang,'')))=0) THEN
      RETURN jsonb_build_object('status','language_mismatch','native_language',native_lang,'learning_language',learning_lang);
    END IF;
  END IF;
  front_lang:=p_card->>'front';
  IF front_lang IS NULL THEN
    SELECT trim(both '"' from value::text) INTO front_lang FROM public.study_preferences WHERE user_id=g.user_id AND key='secondaryLang';
    IF front_lang IS NULL OR front_lang NOT IN ('ja','en','es') OR length(btrim(coalesce(p_card->>front_lang,'')))=0 THEN front_lang:=CASE WHEN length(btrim(coalesce(p_card->>'ja','')))>0 THEN 'ja' WHEN length(btrim(coalesce(p_card->>'en','')))>0 THEN 'en' ELSE 'es' END; END IF;
  END IF;
  IF front_lang NOT IN ('ja','en','es') OR length(btrim(coalesce(p_card->>front_lang,'')))=0 THEN RAISE EXCEPTION 'Invalid front language'; END IF;
  front_text:=p_card->>front_lang;
  -- Exact same bilingual content and direction is not created twice by the plugin.
  SELECT id::text INTO existing_id FROM public.user_flashcards WHERE user_id::text=g.user_id AND source_lang=front_lang AND coalesce(ja,'')=coalesce(p_card->>'ja','') AND coalesce(en,'')=coalesce(p_card->>'en','') AND coalesce(es,'')=coalesce(p_card->>'es','') ORDER BY created_at LIMIT 1;
  IF FOUND THEN
    result:=jsonb_build_object('status','already_saved','front_language',front_lang,'card_id',existing_id);
  ELSE
    -- Preserve installed column types (e.g. owner ID and back JSON/text). Only known columns are set.
    card_row:=jsonb_populate_record(NULL::public.user_flashcards,jsonb_build_object('id',p_card_id,'user_id',g.user_id,'front',front_text,'back',jsonb_build_object('ja',nullif(p_card->>'ja',''),'en',nullif(p_card->>'en',''),'es',nullif(p_card->>'es','')),'ja',nullif(p_card->>'ja',''),'en',nullif(p_card->>'en',''),'es',nullif(p_card->>'es',''),'source_lang',front_lang,'notes',nullif(p_card->>'notes',''),'tags',p_card->'tags','category',p_card->'tags'->>0));
    INSERT INTO public.user_flashcards(id,user_id,front,back,ja,en,es,source_lang,notes,tags,category) VALUES(card_row.id,card_row.user_id,card_row.front,card_row.back,card_row.ja,card_row.en,card_row.es,card_row.source_lang,card_row.notes,card_row.tags,card_row.category);
    existing_id:=p_card_id; result:=jsonb_build_object('status','saved','front_language',front_lang,'card_id',existing_id);
  END IF;
  INSERT INTO public.chatgpt_save_receipts(user_id,request_id,fingerprint,card_id,result) VALUES(g.user_id,p_request_id,p_fingerprint,existing_id,result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.chatgpt_finish_authorization(text,text,text,text,text,text,text),public.chatgpt_exchange_code(text,text,text,text,text,text),public.chatgpt_rotate_grant(text,text,text,text,text),public.chatgpt_disconnect(text,text,text),public.chatgpt_save_flashcard(text,text,text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chatgpt_finish_authorization(text,text,text,text,text,text,text),public.chatgpt_exchange_code(text,text,text,text,text,text),public.chatgpt_rotate_grant(text,text,text,text,text),public.chatgpt_disconnect(text,text,text),public.chatgpt_save_flashcard(text,text,text,text,text,text,jsonb) TO service_role;
-- Read only the account's language settings and aggregate synced study status, never card text.
-- A separate consented scope is required, and the grant is rechecked in the query.
CREATE OR REPLACE FUNCTION public.chatgpt_read_study(p_access_hash text,p_client_id text,p_resource text,p_summary boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE g public.chatgpt_oauth_grants; native_lang text; learning_lang text; configured boolean; profile jsonb;
  total bigint; pair_count bigint; due_forward bigint; due_reverse bigint; review_count bigint;
  now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
BEGIN
  SELECT * INTO g FROM public.chatgpt_oauth_grants WHERE access_hash=p_access_hash AND client_id=p_client_id AND resource=p_resource AND access_expires_at>now() AND 'study:read'=ANY(scopes) FOR SHARE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.email_users u WHERE u.id::text=g.user_id) THEN RETURN jsonb_build_object('status','authorization_required'); END IF;
  SELECT value #>> '{}' INTO native_lang FROM public.study_preferences WHERE user_id=g.user_id AND key='nativeLang';
  SELECT value #>> '{}' INTO learning_lang FROM public.study_preferences WHERE user_id=g.user_id AND key='secondaryLang';
  configured:=coalesce(native_lang IN ('ja','en','es') AND learning_lang IN ('ja','en','es') AND native_lang<>learning_lang,false);
  -- Match the app's initial defaults, clearly mark them as not confirmed; never infer from account name or UI language.
  IF native_lang IS NULL OR native_lang NOT IN ('ja','en','es') THEN native_lang:='en'; END IF;
  IF learning_lang IS NULL OR learning_lang NOT IN ('ja','en','es') OR learning_lang=native_lang THEN learning_lang:=CASE WHEN native_lang='en' THEN 'ja' ELSE 'en' END; END IF;
  profile:=jsonb_build_object('status','ok','native_language',native_lang,'learning_language',learning_lang,'preferences_configured',configured);
  IF NOT p_summary THEN RETURN profile; END IF;
  SELECT count(*) INTO total FROM public.user_flashcards f WHERE f.user_id::text=g.user_id;
  WITH matching AS (
    SELECT f.id::text AS card_id FROM public.user_flashcards f WHERE f.user_id::text=g.user_id
      AND length(btrim(coalesce(nullif(to_jsonb(f)->>native_lang,''),CASE WHEN f.source_lang=native_lang THEN f.front END,'')))>0
      AND length(btrim(coalesce(nullif(to_jsonb(f)->>learning_lang,''),CASE WHEN f.source_lang=learning_lang THEN f.front END,'')))>0
  )
  SELECT count(*), count(*) FILTER(WHERE a.next_review_at IS NULL OR a.next_review_at<=now_ms), count(*) FILTER(WHERE b.next_review_at IS NULL OR b.next_review_at<=now_ms)
  INTO pair_count,due_forward,due_reverse FROM matching m
  LEFT JOIN public.study_review_states a ON a.user_id=g.user_id AND a.card_id=m.card_id AND a.prompt_lang=learning_lang AND a.answer_lang=native_lang
  LEFT JOIN public.study_review_states b ON b.user_id=g.user_id AND b.card_id=m.card_id AND b.prompt_lang=native_lang AND b.answer_lang=learning_lang;
  SELECT count(*) INTO review_count FROM public.study_review_events e WHERE e.user_id=g.user_id;
  RETURN profile||jsonb_build_object('total_cards',total,'pair_cards',pair_count,'due_learning_to_native',due_forward,'due_native_to_learning',due_reverse,'synced_review_count',review_count);
END $$;
REVOKE ALL ON FUNCTION public.chatgpt_read_study(text,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chatgpt_read_study(text,text,text,boolean) TO service_role;
COMMIT;
