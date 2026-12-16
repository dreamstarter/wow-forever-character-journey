-- v0.8.0 Quest, Route & Progression Depth: Saved Compare Presets & Public Cohort Indexes
-- Owner-only compare_presets table + fast partial indexes on characters for public-only benchmarks.

-- ============================================================================
-- 1. Public Cohort Indexes on `public.characters`
-- ============================================================================

CREATE INDEX IF NOT EXISTS characters_public_cohort_idx
  ON public.characters (ruleset_slug, class_file, current_level)
  WHERE is_public = true;

CREATE INDEX IF NOT EXISTS characters_public_hc_cohort_idx
  ON public.characters (current_level, total_played_seconds, hc_status)
  WHERE is_public = true AND is_hardcore = true;

-- ============================================================================
-- 2. Owner-Only `public.compare_presets` Table & Strict RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.compare_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  character_ids uuid[] NOT NULL CHECK (cardinality(character_ids) BETWEEN 1 AND 6),
  normalize_mode text NOT NULL DEFAULT 'none' CHECK (normalize_mode IN ('none', 'class', 'ruleset', 'class_ruleset')),
  show_cohort_median boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS compare_presets_user_updated_idx
  ON public.compare_presets (user_id, updated_at DESC);

ALTER TABLE public.compare_presets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS compare_presets_select_own ON public.compare_presets;
CREATE POLICY compare_presets_select_own
  ON public.compare_presets
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS compare_presets_insert_own ON public.compare_presets;
CREATE POLICY compare_presets_insert_own
  ON public.compare_presets
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS compare_presets_update_own ON public.compare_presets;
CREATE POLICY compare_presets_update_own
  ON public.compare_presets
  FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS compare_presets_delete_own ON public.compare_presets;
CREATE POLICY compare_presets_delete_own
  ON public.compare_presets
  FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));
