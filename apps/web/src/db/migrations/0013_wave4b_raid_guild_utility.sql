-- Wave 4B: Raid Progression & Guild Utility Suite
-- Adds:
--   1. public.encounter_attempts (boss pulls & wipes for progression curves)
--   2. public.instance_runs (dungeon/raid clear-time splits & deathless runs)
--   3. public.character_recipes (searchable Guild Crafter Directory)
--   4. public.character_attunements (roster-wide raid readiness matrix)
-- Security invariants:
--   - RLS enabled on every public table.
--   - Every user ID lookup wrapped as `(select auth.uid())`.
--   - Explicit `TO authenticated` and `TO anon` policy targets.

-- ============================================================================
-- 1. `public.encounter_attempts`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.encounter_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  attempt_hash text NOT NULL,
  encounter_id integer,
  encounter_name text NOT NULL,
  instance_id integer,
  instance_name text,
  difficulty_id integer,
  group_size integer,
  success boolean NOT NULL DEFAULT false,
  duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  pull_index integer CHECK (pull_index IS NULL OR pull_index >= 1),
  occurred_at timestamptz NOT NULL,
  party jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS encounter_attempts_char_hash_uidx
  ON public.encounter_attempts (character_id, attempt_hash);

CREATE INDEX IF NOT EXISTS encounter_attempts_char_time_idx
  ON public.encounter_attempts (character_id, occurred_at DESC);

-- ============================================================================
-- 2. `public.instance_runs`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.instance_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  run_hash text NOT NULL,
  instance_id integer,
  instance_name text NOT NULL,
  difficulty_id integer,
  started_at timestamptz,
  ended_at timestamptz NOT NULL,
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  death_count integer NOT NULL DEFAULT 0 CHECK (death_count >= 0),
  boss_count integer NOT NULL DEFAULT 0 CHECK (boss_count >= 0),
  deathless boolean NOT NULL DEFAULT false,
  splits jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS instance_runs_char_hash_uidx
  ON public.instance_runs (character_id, run_hash);

CREATE INDEX IF NOT EXISTS instance_runs_char_ended_idx
  ON public.instance_runs (character_id, ended_at DESC);

-- ============================================================================
-- 3. `public.character_recipes`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.character_recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  profession_name text NOT NULL,
  recipe_id integer NOT NULL CHECK (recipe_id > 0),
  item_id integer CHECK (item_id IS NULL OR item_id > 0),
  recipe_name text NOT NULL,
  category text,
  quality integer CHECK (quality IS NULL OR (quality >= 0 AND quality <= 7)),
  captured_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS character_recipes_char_prof_recipe_uidx
  ON public.character_recipes (character_id, profession_name, recipe_id);

CREATE INDEX IF NOT EXISTS character_recipes_char_prof_idx
  ON public.character_recipes (character_id, profession_name);

-- ============================================================================
-- 4. `public.character_attunements`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.character_attunements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  attunement_key text NOT NULL,
  label text NOT NULL,
  completed boolean NOT NULL DEFAULT false,
  source text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS character_attunements_char_key_uidx
  ON public.character_attunements (character_id, attunement_key);

CREATE INDEX IF NOT EXISTS character_attunements_key_idx
  ON public.character_attunements (attunement_key);

-- ============================================================================
-- 5. Strict RLS & Policies
-- ============================================================================

ALTER TABLE public.encounter_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instance_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_attunements ENABLE ROW LEVEL SECURITY;

-- encounter_attempts
DROP POLICY IF EXISTS "encounter_attempts_select_authenticated" ON public.encounter_attempts;
CREATE POLICY "encounter_attempts_select_authenticated"
  ON public.encounter_attempts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND (c.is_public = true OR c.user_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "encounter_attempts_select_anon_public" ON public.encounter_attempts;
CREATE POLICY "encounter_attempts_select_anon_public"
  ON public.encounter_attempts FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

DROP POLICY IF EXISTS "encounter_attempts_insert_own" ON public.encounter_attempts;
CREATE POLICY "encounter_attempts_insert_own"
  ON public.encounter_attempts FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "encounter_attempts_delete_own" ON public.encounter_attempts;
CREATE POLICY "encounter_attempts_delete_own"
  ON public.encounter_attempts FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

-- instance_runs
DROP POLICY IF EXISTS "instance_runs_select_authenticated" ON public.instance_runs;
CREATE POLICY "instance_runs_select_authenticated"
  ON public.instance_runs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND (c.is_public = true OR c.user_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "instance_runs_select_anon_public" ON public.instance_runs;
CREATE POLICY "instance_runs_select_anon_public"
  ON public.instance_runs FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

DROP POLICY IF EXISTS "instance_runs_insert_own" ON public.instance_runs;
CREATE POLICY "instance_runs_insert_own"
  ON public.instance_runs FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "instance_runs_delete_own" ON public.instance_runs;
CREATE POLICY "instance_runs_delete_own"
  ON public.instance_runs FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

-- character_recipes (guild-opted-in public or owner)
DROP POLICY IF EXISTS "character_recipes_select_authenticated" ON public.character_recipes;
CREATE POLICY "character_recipes_select_authenticated"
  ON public.character_recipes FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
        AND c.guild_opt_in = true
    )
  );

DROP POLICY IF EXISTS "character_recipes_select_anon_guild" ON public.character_recipes;
CREATE POLICY "character_recipes_select_anon_guild"
  ON public.character_recipes FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
        AND c.guild_opt_in = true
    )
  );

DROP POLICY IF EXISTS "character_recipes_insert_own" ON public.character_recipes;
CREATE POLICY "character_recipes_insert_own"
  ON public.character_recipes FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "character_recipes_update_own" ON public.character_recipes;
CREATE POLICY "character_recipes_update_own"
  ON public.character_recipes FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "character_recipes_delete_own" ON public.character_recipes;
CREATE POLICY "character_recipes_delete_own"
  ON public.character_recipes FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- character_attunements (guild-opted-in public or owner)
DROP POLICY IF EXISTS "character_attunements_select_authenticated" ON public.character_attunements;
CREATE POLICY "character_attunements_select_authenticated"
  ON public.character_attunements FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
        AND c.guild_opt_in = true
    )
  );

DROP POLICY IF EXISTS "character_attunements_select_anon_guild" ON public.character_attunements;
CREATE POLICY "character_attunements_select_anon_guild"
  ON public.character_attunements FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
        AND c.guild_opt_in = true
    )
  );

DROP POLICY IF EXISTS "character_attunements_insert_own" ON public.character_attunements;
CREATE POLICY "character_attunements_insert_own"
  ON public.character_attunements FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "character_attunements_update_own" ON public.character_attunements;
CREATE POLICY "character_attunements_update_own"
  ON public.character_attunements FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "character_attunements_delete_own" ON public.character_attunements;
CREATE POLICY "character_attunements_delete_own"
  ON public.character_attunements FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));
