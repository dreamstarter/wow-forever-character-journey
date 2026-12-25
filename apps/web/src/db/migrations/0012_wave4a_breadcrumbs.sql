-- Wave 4A: Living Trails (`public.character_breadcrumbs`)
-- Stores distance-gated overworld movement breadcrumbs for Solo Pro / Keepsake trail rendering.
-- CRITICAL SECURITY INVARIANTS:
--   1. RLS enabled on `public.character_breadcrumbs`.
--   2. Every user ID lookup wrapped as `(select auth.uid())`.
--   3. Explicit `TO authenticated` and `TO anon` policy targets.
--   4. Public reads mirror `characters.is_public = true`; writes are owner-only.

CREATE TABLE IF NOT EXISTS public.character_breadcrumbs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  map_id integer NOT NULL CHECK (map_id >= 0),
  coord_x numeric(5, 2) NOT NULL CHECK (coord_x >= 0 AND coord_x <= 100),
  coord_y numeric(5, 2) NOT NULL CHECK (coord_y >= 0 AND coord_y <= 100),
  recorded_at timestamptz NOT NULL,
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS character_breadcrumbs_char_time_map_uidx
  ON public.character_breadcrumbs (character_id, recorded_at, map_id);

CREATE INDEX IF NOT EXISTS character_breadcrumbs_char_map_time_idx
  ON public.character_breadcrumbs (character_id, map_id, recorded_at);

-- ============================================================================
-- Strict RLS & Privileges
-- ============================================================================

ALTER TABLE public.character_breadcrumbs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "character_breadcrumbs_select_authenticated" ON public.character_breadcrumbs;
CREATE POLICY "character_breadcrumbs_select_authenticated"
  ON public.character_breadcrumbs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND (c.is_public = true OR c.user_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "character_breadcrumbs_select_anon_public" ON public.character_breadcrumbs;
CREATE POLICY "character_breadcrumbs_select_anon_public"
  ON public.character_breadcrumbs FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

DROP POLICY IF EXISTS "character_breadcrumbs_insert_own" ON public.character_breadcrumbs;
CREATE POLICY "character_breadcrumbs_insert_own"
  ON public.character_breadcrumbs FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "character_breadcrumbs_delete_own" ON public.character_breadcrumbs;
CREATE POLICY "character_breadcrumbs_delete_own"
  ON public.character_breadcrumbs FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );
