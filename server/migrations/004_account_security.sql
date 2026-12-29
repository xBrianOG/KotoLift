-- Account security, independent of the unpublished MCP migration 003.
-- No ownership inference or deletion of existing cards, user rows, or category data.
-- Legacy shared categories/vocabulary.categories remain intact but are no longer exposed.
BEGIN;

-- Do not guess or silently merge duplicate identities. The migration must stop for manual review.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='email_users' AND column_name='google_id') THEN
   IF EXISTS (SELECT 1 FROM public.email_users WHERE google_id IS NOT NULL GROUP BY google_id HAVING count(*)>1) THEN
     RAISE EXCEPTION 'Duplicate Google identities require account-owner review before migration';
   END IF;
   CREATE UNIQUE INDEX IF NOT EXISTS email_users_google_id_unique ON public.email_users(google_id) WHERE google_id IS NOT NULL;
 END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.study_categories (
  owner_id text NOT NULL CHECK (length(btrim(owner_id)) BETWEEN 1 AND 255),
  id text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100 AND lower(btrim(name)) <> 'all'),
  description text CHECK (description IS NULL OR length(description) <= 1000),
  color text NOT NULL DEFAULT '#6366f1' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS study_categories_owner_name ON public.study_categories(owner_id, lower(name));
CREATE TABLE IF NOT EXISTS public.study_vocabulary_categories (
  owner_id text NOT NULL,
  category_id text NOT NULL,
  vocabulary_id text NOT NULL REFERENCES public.vocabulary(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id,category_id,vocabulary_id),
  FOREIGN KEY(owner_id,category_id) REFERENCES public.study_categories(owner_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS study_vocabulary_categories_word ON public.study_vocabulary_categories(owner_id,vocabulary_id);

-- Sensitive and shared legacy content is reachable through server service-role only.
-- Drop permissive policies and revoke both table- and column-level grants. Existing data stays untouched.
DO $$
DECLARE t text; p record; c record;
BEGIN
  FOREACH t IN ARRAY ARRAY['email_users','user_flashcards','user_progress','categories','vocabulary','lessons','conjugations','study_categories','study_vocabulary_categories'] LOOP
    IF to_regclass(format('public.%I',t)) IS NULL THEN
      -- Some optional legacy study catalogs are not installed on older databases.
      IF t IN ('email_users','user_flashcards','vocabulary') THEN RAISE EXCEPTION 'Required table public.% is missing', t; END IF;
      CONTINUE;
    END IF;
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename=t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname,t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated',t);
    FOR c IN SELECT attname FROM pg_attribute WHERE attrelid=to_regclass(format('public.%I',t)) AND attnum>0 AND NOT attisdropped LOOP
      EXECUTE format('REVOKE ALL PRIVILEGES (%I) ON TABLE public.%I FROM PUBLIC, anon, authenticated',c.attname,t);
    END LOOP;
    EXECUTE format('GRANT ALL PRIVILEGES ON TABLE public.%I TO service_role',t);
  END LOOP;
END $$;

-- Only explicit dictionary properties are public. Legacy global category names/assignments
-- never leave this query. The verified owner (or NULL for public dictionary) controls labels.
CREATE OR REPLACE FUNCTION public.account_vocabulary_record(p_owner text,p_word public.vocabulary)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
  SELECT jsonb_build_object(
    'id', p_word.id,'word',p_word.word,'level',p_word.level,
    'part_of_speech',p_word.part_of_speech,
    'translations',coalesce(to_jsonb(p_word)->'translations',to_jsonb(p_word)->'translation','[]'::jsonb),
    'phonetic',p_word.phonetic,'frequency',p_word.frequency,
    'example_sentences',p_word.example_sentences,'collocations',p_word.collocations,
    'categories',coalesce((SELECT jsonb_agg(c.name ORDER BY c.name)
      FROM public.study_vocabulary_categories a JOIN public.study_categories c ON (c.owner_id,c.id)=(a.owner_id,a.category_id)
      WHERE a.owner_id=p_owner AND a.vocabulary_id=p_word.id),'[]'::jsonb)
  )
$$;
CREATE OR REPLACE FUNCTION public.account_vocabulary_page(p_owner text,p_level text,p_category text,p_search text,p_limit integer,p_offset integer)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
  SELECT coalesce(jsonb_agg(public.account_vocabulary_record(p_owner,v) ORDER BY v.frequency ASC NULLS LAST,v.id),'[]'::jsonb)
  FROM (SELECT w.* FROM public.vocabulary w
    WHERE (p_level IS NULL OR w.level=p_level)
      AND (p_search IS NULL OR strpos(lower(w.word),lower(p_search))>0 OR strpos(lower(coalesce(w.part_of_speech,'')),lower(p_search))>0)
      AND (p_category IS NULL OR EXISTS (SELECT 1 FROM public.study_vocabulary_categories a JOIN public.study_categories c ON (c.owner_id,c.id)=(a.owner_id,a.category_id)
        WHERE a.owner_id=p_owner AND a.vocabulary_id=w.id AND c.name=p_category))
    ORDER BY w.frequency ASC NULLS LAST,w.id LIMIT least(greatest(coalesce(p_limit,30),1),100) OFFSET greatest(coalesce(p_offset,0),0)) v
$$;
CREATE OR REPLACE FUNCTION public.account_vocabulary_word(p_owner text,p_word_id text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
  SELECT public.account_vocabulary_record(p_owner,v) FROM public.vocabulary v WHERE v.id=p_word_id
$$;
REVOKE ALL ON FUNCTION public.account_vocabulary_record(text,public.vocabulary) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.account_vocabulary_page(text,text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.account_vocabulary_word(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.account_vocabulary_record(text,public.vocabulary) TO service_role;
GRANT EXECUTE ON FUNCTION public.account_vocabulary_page(text,text,text,text,integer,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.account_vocabulary_word(text,text) TO service_role;
COMMIT;
