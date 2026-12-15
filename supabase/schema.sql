-- ============================================================
-- Vocabulary Builder - Supabase schema
-- Run the WHOLE file in Supabase Dashboard > SQL Editor.
-- Safe to re-run: section 0 removes old objects first.
-- 7 tables in 3NF, M:N junction (word_list_items), RLS on all
-- tables, 2 triggers + 1 helper function, 3 views.
-- ============================================================

-- 0. RESET (makes this script re-runnable) -------------------
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP VIEW IF EXISTS public.quiz_results, public.my_stats, public.category_word_counts, public.dashboard_summary CASCADE;
DROP TABLE IF EXISTS public.quiz_attempts, public.study_progress, public.word_list_items,
  public.word_lists, public.words, public.categories, public.profiles CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_user(), public.touch_progress(), public.is_admin() CASCADE;

-- 1. TABLES ---------------------------------------------------
CREATE TABLE public.profiles (
  id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name  TEXT NOT NULL,
  email      TEXT UNIQUE NOT NULL,
  role       TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE public.words (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  word             TEXT NOT NULL UNIQUE,
  definition       TEXT NOT NULL,
  part_of_speech   TEXT NOT NULL DEFAULT 'noun' CHECK (part_of_speech IN ('noun','verb','adjective','adverb','other')),
  example_sentence TEXT,
  difficulty       TEXT NOT NULL DEFAULT 'easy' CHECK (difficulty IN ('easy','medium','hard')),
  category_id      UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  created_by       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.word_lists (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, title)
);

-- M:N junction: word_lists <-> words
CREATE TABLE public.word_list_items (
  list_id  UUID NOT NULL REFERENCES public.word_lists(id) ON DELETE CASCADE,
  word_id  UUID NOT NULL REFERENCES public.words(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (list_id, word_id)
);

CREATE TABLE public.study_progress (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  word_id       UUID NOT NULL REFERENCES public.words(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'learning' CHECK (status IN ('new','learning','mastered')),
  last_reviewed TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, word_id)
);

CREATE TABLE public.quiz_attempts (
  id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  list_id  UUID REFERENCES public.word_lists(id) ON DELETE SET NULL,
  score    INT NOT NULL CHECK (score >= 0),
  total    INT NOT NULL CHECK (total > 0),
  taken_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (score <= total)
);

-- 2. FUNCTIONS & TRIGGERS ------------------------------------
-- 2a. Auto-create a profile on sign-up
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO profiles (id, full_name, email, role)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', 'New User'), NEW.email, 'user');
  RETURN NEW;
END $$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2b. Refresh last_reviewed whenever progress is inserted or changed
CREATE OR REPLACE FUNCTION public.touch_progress() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN NEW.last_reviewed := NOW(); RETURN NEW; END $$;

CREATE TRIGGER study_progress_touch BEFORE INSERT OR UPDATE ON public.study_progress
FOR EACH ROW EXECUTE FUNCTION public.touch_progress();

-- 2c. Admin check used by RLS (SECURITY DEFINER avoids policy recursion)
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin');
$$;

-- 2d. Backfill: give a profile to users who signed up before this script ran
INSERT INTO public.profiles (id, full_name, email, role)
SELECT u.id, COALESCE(u.raw_user_meta_data->>'full_name', 'New User'), u.email, 'user'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 3. VIEWS (security_invoker so RLS applies to the caller) ----
CREATE OR REPLACE VIEW public.dashboard_summary WITH (security_invoker = true) AS
SELECT
  (SELECT COUNT(*) FROM words) AS total_words,
  (SELECT COUNT(*) FROM categories) AS total_categories,
  (SELECT COUNT(*) FROM profiles WHERE role = 'user') AS total_users,
  (SELECT COUNT(*) FROM word_lists) AS total_lists,
  (SELECT COUNT(*) FROM quiz_attempts) AS quiz_attempts,
  (SELECT COALESCE(ROUND(AVG(score * 100.0 / total)), 0) FROM quiz_attempts) AS avg_score;

CREATE OR REPLACE VIEW public.category_word_counts WITH (security_invoker = true) AS
SELECT c.id AS category_id, c.name, COUNT(w.id) AS word_count
FROM categories c LEFT JOIN words w ON w.category_id = c.id
GROUP BY c.id, c.name ORDER BY word_count DESC, c.name;

CREATE OR REPLACE VIEW public.my_stats WITH (security_invoker = true) AS
SELECT
  (SELECT COUNT(*) FROM word_lists WHERE owner_id = auth.uid()) AS my_lists,
  (SELECT COUNT(*) FROM study_progress WHERE user_id = auth.uid() AND status = 'learning') AS learning,
  (SELECT COUNT(*) FROM study_progress WHERE user_id = auth.uid() AND status = 'mastered') AS mastered,
  (SELECT COUNT(*) FROM quiz_attempts WHERE user_id = auth.uid()) AS quizzes_taken,
  (SELECT COALESCE(ROUND(AVG(score * 100.0 / total)), 0) FROM quiz_attempts WHERE user_id = auth.uid()) AS avg_score;

-- Shared quiz results view (runs as owner so both admins and students see all quiz results without exposing emails)
CREATE OR REPLACE VIEW public.quiz_results AS
SELECT
  qa.id,
  qa.user_id,
  qa.list_id,
  qa.score,
  qa.total,
  qa.taken_at,
  p.full_name AS student_name,
  wl.title AS list_title
FROM public.quiz_attempts qa
LEFT JOIN public.profiles p ON p.id = qa.user_id
LEFT JOIN public.word_lists wl ON wl.id = qa.list_id;

-- 4. ROW LEVEL SECURITY --------------------------------------
ALTER TABLE public.profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.words           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_lists      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.word_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_progress  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts   ENABLE ROW LEVEL SECURITY;

-- profiles (rows are created by the sign-up trigger only)
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR is_admin());
CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "profiles_delete" ON public.profiles FOR DELETE TO authenticated USING (is_admin());

-- categories + words: everyone signed in reads, admin writes
CREATE POLICY "categories_select" ON public.categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "categories_insert" ON public.categories FOR INSERT TO authenticated WITH CHECK (is_admin());
CREATE POLICY "categories_update" ON public.categories FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "categories_delete" ON public.categories FOR DELETE TO authenticated USING (is_admin());

CREATE POLICY "words_select" ON public.words FOR SELECT TO authenticated USING (true);
CREATE POLICY "words_insert" ON public.words FOR INSERT TO authenticated WITH CHECK (is_admin());
CREATE POLICY "words_update" ON public.words FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "words_delete" ON public.words FOR DELETE TO authenticated USING (is_admin());

-- word_lists: owner manages own lists; admin can read/manage all
CREATE POLICY "lists_select" ON public.word_lists FOR SELECT TO authenticated USING (owner_id = auth.uid() OR is_admin());
CREATE POLICY "lists_insert" ON public.word_lists FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "lists_update" ON public.word_lists FOR UPDATE TO authenticated USING (owner_id = auth.uid() OR is_admin()) WITH CHECK (owner_id = auth.uid() OR is_admin());
CREATE POLICY "lists_delete" ON public.word_lists FOR DELETE TO authenticated USING (owner_id = auth.uid() OR is_admin());

-- word_list_items: allowed only through a list the user owns (or admin)
CREATE POLICY "items_select" ON public.word_list_items FOR SELECT TO authenticated USING (
  is_admin() OR EXISTS (SELECT 1 FROM word_lists l WHERE l.id = list_id AND l.owner_id = auth.uid()));
CREATE POLICY "items_insert" ON public.word_list_items FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM word_lists l WHERE l.id = list_id AND l.owner_id = auth.uid()));
CREATE POLICY "items_update" ON public.word_list_items FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM word_lists l WHERE l.id = list_id AND l.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM word_lists l WHERE l.id = list_id AND l.owner_id = auth.uid()));
CREATE POLICY "items_delete" ON public.word_list_items FOR DELETE TO authenticated USING (
  is_admin() OR EXISTS (SELECT 1 FROM word_lists l WHERE l.id = list_id AND l.owner_id = auth.uid()));

-- study_progress: own rows only (admin can read all)
CREATE POLICY "progress_select" ON public.study_progress FOR SELECT TO authenticated USING (user_id = auth.uid() OR is_admin());
CREATE POLICY "progress_insert" ON public.study_progress FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "progress_update" ON public.study_progress FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "progress_delete" ON public.study_progress FOR DELETE TO authenticated USING (user_id = auth.uid() OR is_admin());

-- quiz_attempts: user inserts and reads own; admin reads/removes all
CREATE POLICY "attempts_select" ON public.quiz_attempts FOR SELECT TO authenticated USING (user_id = auth.uid() OR is_admin());
CREATE POLICY "attempts_insert" ON public.quiz_attempts FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "attempts_update" ON public.quiz_attempts FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY "attempts_delete" ON public.quiz_attempts FOR DELETE TO authenticated USING (user_id = auth.uid() OR is_admin());

-- 5. MOCK SEED DATA ------------------------------------------
INSERT INTO public.categories (name, description) VALUES
  ('Academic','Words used in school and research'), ('Business','Workplace and finance vocabulary'),
  ('Everyday','Common words for daily conversation'), ('Science','Scientific and technical terms');

INSERT INTO public.words (word, definition, part_of_speech, example_sentence, difficulty, category_id)
SELECT v.w, v.d, v.p, v.e, v.df, c.id FROM (VALUES
  ('ambiguous','Open to more than one interpretation','adjective','The contract wording was ambiguous.','medium','Academic'),
  ('hypothesis','A proposed explanation to be tested','noun','Her hypothesis was supported by the data.','medium','Academic'),
  ('scrutinize','To examine very carefully','verb','The auditor will scrutinize every receipt.','hard','Academic'),
  ('coherent','Logical and well organized','adjective','He gave a coherent argument.','medium','Academic'),
  ('revenue','Income earned by a business','noun','Revenue grew by ten percent.','easy','Business'),
  ('negotiate','To discuss in order to reach agreement','verb','They negotiate prices every month.','medium','Business'),
  ('liability','A legal responsibility or debt','noun','The company accepted liability for the damage.','hard','Business'),
  ('prioritize','To treat as most important','verb','Prioritize urgent tasks first.','easy','Business'),
  ('grateful','Feeling thankful','adjective','I am grateful for your help.','easy','Everyday'),
  ('reluctant','Unwilling or hesitant','adjective','She was reluctant to speak up.','medium','Everyday'),
  ('commute','To travel regularly between home and work','verb','I commute by bus.','easy','Everyday'),
  ('mundane','Ordinary and unexciting','adjective','He did mundane chores all day.','medium','Everyday'),
  ('photosynthesis','Process plants use to make energy from sunlight','noun','Photosynthesis happens in the leaves.','hard','Science'),
  ('ecosystem','A community of living things and their environment','noun','The pond is a fragile ecosystem.','medium','Science'),
  ('catalyst','A substance that speeds up a reaction','noun','The metal acts as a catalyst.','hard','Science'),
  ('organism','A living individual plant, animal or microbe','noun','Bacteria are single-celled organisms.','easy','Science')
) AS v(w,d,p,e,df,cat) JOIN public.categories c ON c.name = v.cat;

-- 5b. TABLE ACCESS for the API roles (RLS above still decides which rows)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
REVOKE ALL ON public.quiz_results FROM anon;
GRANT SELECT ON public.quiz_results TO authenticated;

-- 6. MAKE YOURSELF ADMIN (after you register in the app) ------
-- Remove the two dashes below, put your email, then run ONLY this line:
-- UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@example.com';
