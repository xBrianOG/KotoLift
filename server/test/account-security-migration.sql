-- Disposable PostgreSQL fixture only. Never run this script on a real database.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE TABLE public.email_users(id text PRIMARY KEY, password_hash text, google_id text);
CREATE TABLE public.user_flashcards(id text PRIMARY KEY,user_id text, front text);
CREATE TABLE public.user_progress(id text PRIMARY KEY,user_id text);
CREATE TABLE public.categories(id text PRIMARY KEY,name text);
CREATE TABLE public.vocabulary(id text PRIMARY KEY,word text,level text,part_of_speech text,translations jsonb,phonetic text,frequency int,example_sentences jsonb,collocations jsonb,categories text[]);
CREATE TABLE public.lessons(id text PRIMARY KEY);
CREATE TABLE public.conjugations(id text PRIMARY KEY);
INSERT INTO email_users VALUES ('fixture-a','fake-hash','subject-fixture-a'),('fixture-b','fake-hash-b','subject-fixture-b');
INSERT INTO user_flashcards VALUES ('card-a','fixture-a','one'),('card-b','fixture-b','two');
INSERT INTO user_progress VALUES ('old-a','fixture-a');
INSERT INTO categories VALUES ('old-cat','legacy-global-label');
INSERT INTO vocabulary VALUES ('word-a','hello','B1','noun','[]',null,1,null,null,ARRAY['legacy-global-label']),('word-b','other','B1','verb','[]',null,2,null,null,ARRAY['other-global-label']);
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon,authenticated;
GRANT SELECT(password_hash) ON email_users TO anon;
GRANT SELECT ON user_progress TO PUBLIC;
ALTER TABLE email_users ENABLE ROW LEVEL SECURITY;
CREATE POLICY bad_old_rule ON email_users FOR ALL USING(true) WITH CHECK(true);
\ir ../migrations/004_account_security.sql
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_policies WHERE tablename='email_users') THEN RAISE EXCEPTION 'Old permissive policy remains'; END IF;
 IF has_table_privilege('anon','email_users','SELECT') OR has_column_privilege('anon','email_users','password_hash','SELECT') OR has_table_privilege('authenticated','user_flashcards','SELECT') OR has_table_privilege('anon','user_progress','SELECT') THEN RAISE EXCEPTION 'Direct sensitive grant remains'; END IF;
 IF has_function_privilege('anon','public.account_vocabulary_page(text,text,text,text,integer,integer)','EXECUTE') OR NOT has_function_privilege('service_role','public.account_vocabulary_page(text,text,text,text,integer,integer)','EXECUTE') THEN RAISE EXCEPTION 'Invalid execution grants'; END IF;
 IF (SELECT count(*) FROM email_users)<>2 OR (SELECT count(*) FROM user_flashcards)<>2 OR (SELECT count(*) FROM categories)<>1 OR (SELECT count(*) FROM user_progress)<>1 OR (SELECT categories FROM vocabulary WHERE id='word-a')<>ARRAY['legacy-global-label'] THEN RAISE EXCEPTION 'Legacy data changed'; END IF;
END $$;
SET ROLE service_role;
INSERT INTO study_categories (owner_id,id,name) VALUES ('fixture-a','category-a','Personal A'),('fixture-b','category-b','Personal B');
INSERT INTO study_vocabulary_categories VALUES ('fixture-a','category-a','word-a',now()),('fixture-b','category-b','word-a',now());
DO $$ DECLARE a jsonb; b jsonb; anon_view jsonb; BEGIN
  BEGIN
    INSERT INTO study_vocabulary_categories VALUES ('fixture-a','category-b','word-b',now());
    RAISE EXCEPTION 'Cross-account assignment succeeded';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  a:=account_vocabulary_word('fixture-a','word-a'); b:=account_vocabulary_word('fixture-b','word-a'); anon_view:=account_vocabulary_word(NULL,'word-a');
  IF a->'categories'<>'["Personal A"]'::jsonb OR b->'categories'<>'["Personal B"]'::jsonb OR anon_view->'categories'<>'[]'::jsonb THEN RAISE EXCEPTION 'Cross-account or legacy category leak: %, %, %',a,b,anon_view; END IF;
  IF jsonb_array_length(account_vocabulary_page('fixture-a',NULL,'Personal B',NULL,30,0))<>0 OR jsonb_array_length(account_vocabulary_page('fixture-a',NULL,'Personal A',NULL,30,0))<>1 THEN RAISE EXCEPTION 'Category filtering is not owner scoped'; END IF;
  IF account_vocabulary_page('fixture-a',NULL,NULL,NULL,1,1)->0->>'id'<>'word-b' THEN RAISE EXCEPTION 'Incorrect pagination'; END IF;
  DELETE FROM study_categories WHERE owner_id='fixture-a' AND id='category-a';
  IF (SELECT count(*) FROM study_vocabulary_categories WHERE owner_id='fixture-a')<>0 OR (SELECT count(*) FROM study_vocabulary_categories WHERE owner_id='fixture-b')<>1 THEN RAISE EXCEPTION 'Category cascade damaged wrong account'; END IF;
END $$;
RESET ROLE;
\echo ACCOUNT SECURITY SQL ASSERTIONS PASSED
