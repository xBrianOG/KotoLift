-- Run only against an isolated database after applying migration 005 and granting service_role SELECT on fixture cards.
\set ON_ERROR_STOP on
SET ROLE service_role;
DO $$
DECLARE t bigint:=floor(extract(epoch from now())*1000); day text:=current_date::text; event jsonb; result jsonb; first_next bigint; legacy jsonb; preference jsonb;
BEGIN
 IF has_function_privilege('anon','public.sync_study(text,jsonb,jsonb,jsonb,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.sync_study(text,jsonb,jsonb,jsonb,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Direct RPC grant leaked'; END IF;
 IF has_table_privilege('anon','public.study_review_states','SELECT') THEN RAISE EXCEPTION 'Direct table read leaked'; END IF;
 -- unique fictional device event and old schedule; server accepts only existing owner cards
 legacy:=jsonb_build_array(jsonb_build_object('cardId','card-a','promptLang','ja','answerLang','en','nextReviewAt',t+86400000,'intervalDays',1,'easeFactor',2.4,'updatedAt',t-86400000));
 preference:=jsonb_build_array(jsonb_build_object('key','nativeLang','value','es','updatedAt',t));
 event:=jsonb_build_object('id','00000000-0000-4000-8000-000000000022','cardId','card-a','promptLang','ja','answerLang','en','rating','good','reviewedAt',t,'studyDay',day);
 result:=public.sync_study('alice',legacy,jsonb_build_array(event),preference);
 IF (result->'states'->0->>'intervalDays')::int<>6 THEN RAISE EXCEPTION 'Legacy imported schedule not preserved %',result; END IF;
 first_next:=(result->'states'->0->>'nextReviewAt')::bigint;
 result:=public.sync_study('alice',legacy,jsonb_build_array(event),preference);
 IF (result->'states'->0->>'nextReviewAt')::bigint<>first_next OR (result->'stats'->>'points')::int<>1 THEN RAISE EXCEPTION 'Retry changed schedule or score'; END IF;
 result:=public.sync_study('alice','[]','[]','[]'); IF (result->'states'->0->>'nextReviewAt')::bigint<>first_next OR result->'preferences'->0->>'value'<>'es' THEN RAISE EXCEPTION 'Second device did not receive schedule and preference'; END IF;
 result:=public.sync_study('bob',legacy,jsonb_build_array(event),'[]');
 IF jsonb_array_length(result->'states')<>0 OR jsonb_array_length(result->'discarded')<>1 OR (result->'stats'->>'points')::int<>0 OR jsonb_array_length(result->'preferences')<>0 THEN RAISE EXCEPTION 'Account isolation failed %',result; END IF;
 -- An offline event from another device is accepted independently, but never rewinds the reviewed time.
 result:=public.sync_study('alice','[]',jsonb_build_array(event||jsonb_build_object('id','00000000-0000-4000-8000-000000000023','rating','again','reviewedAt',t-1000)),'[]');
 IF (result->'states'->0->>'updatedAt')::bigint<>t OR (result->'states'->0->>'intervalDays')::int<>0 THEN RAISE EXCEPTION 'Late offline event rewound time'; END IF;
 BEGIN PERFORM public.sync_study('alice','[]',jsonb_build_array(event||jsonb_build_object('rating','easy')),'[]'); RAISE EXCEPTION 'Modified replay allowed'; EXCEPTION WHEN unique_violation THEN NULL; END;
 -- Stale preference from a second device cannot overwrite a newer value.
 result:=public.sync_study('alice','[]','[]',jsonb_build_array(jsonb_build_object('key','nativeLang','value','en','updatedAt',t-1000)));
 IF (result->'preferences'->0->>'value')<>'es' THEN RAISE EXCEPTION 'Stale preference overwrote newer'; END IF;
 result:=public.sync_study('alice','[]','[]','[]',jsonb_build_object('id','00000000-0000-4000-8000-000000000033','stars',8,'days',jsonb_build_array(current_date-1)));
 IF result->>'legacyStatus'<>'accepted' OR (result->'stats'->>'points')::int<>17 THEN RAISE EXCEPTION 'Legacy progress claim failed %',result; END IF;
 result:=public.sync_study('alice','[]','[]','[]',jsonb_build_object('id','00000000-0000-4000-8000-000000000033','stars',8,'days',jsonb_build_array(current_date-1)));
 IF (result->'stats'->>'points')::int<>17 THEN RAISE EXCEPTION 'Legacy restore retry doubled points'; END IF;
 result:=public.sync_study('bob','[]','[]','[]',jsonb_build_object('id','00000000-0000-4000-8000-000000000033','stars',8,'days',jsonb_build_array(current_date-1)));
 IF result->>'legacyStatus'<>'already_claimed' OR (result->'stats'->>'points')::int<>0 THEN RAISE EXCEPTION 'Legacy restore crossed accounts'; END IF;
 RAISE NOTICE 'PASS: owner isolation, role grants, legacy import, idempotent retries, cross-device fetch, late event, modified replay, preference conflict';
END $$;
RESET ROLE;
