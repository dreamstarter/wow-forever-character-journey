-- Wave 4D: Viral Free Chronicle Polish & Trophy Shelf
-- Adds:
--   1. ghost_seconds / corpse_run_yards columns on public.journey_events
--   2. public.character_collections (timestamped mounts, pets, titles)
--   3. public.character_duels (1v1 duel & rivalry ledger)
--   4. public.collection_rarity_stats (cached aggregate rarity percentages)
-- Security invariants:
--   - RLS enabled on every public table.
--   - Every user ID lookup wrapped as `(select auth.uid())`.
--   - Explicit `TO authenticated` and `TO anon` policy targets.

-- ============================================================================
-- 1. Corpse-run telemetry columns on `public.journey_events`
-- ============================================================================

ALTER TABLE public.journey_events
  ADD COLUMN IF NOT EXISTS ghost_seconds integer CHECK (ghost_seconds IS NULL OR ghost_seconds >= 0),
  ADD COLUMN IF NOT EXISTS corpse_run_yards integer CHECK (corpse_run_yards IS NULL OR corpse_run_yards >= 0);

-- ============================================================================
-- 2. `public.character_collections`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.character_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('mount', 'pet', 'title')),
  collection_id integer NOT NULL CHECK (collection_id >= 0),
  name text NOT NULL,
  icon_file_id integer CHECK (icon_file_id IS NULL OR icon_file_id > 0),
  earned_at timestamptz,
  earned_level integer CHECK (earned_level IS NULL OR earned_level >= 1),
  earned_zone text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS character_collections_char_kind_id_uidx
  ON public.character_collections (character_id, kind, collection_id);

CREATE INDEX IF NOT EXISTS character_collections_kind_id_idx
  ON public.character_collections (kind, collection_id);

CREATE INDEX IF NOT EXISTS character_collections_char_earned_idx
  ON public.character_collections (character_id, earned_at DESC);

-- ============================================================================
-- 3. `public.character_duels`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.character_duels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  duel_hash text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('win', 'loss')),
  opponent_name text NOT NULL,
  opponent_class text,
  opponent_level integer CHECK (opponent_level IS NULL OR opponent_level >= 1),
  reason text,
  zone_name text,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS character_duels_char_hash_uidx
  ON public.character_duels (character_id, duel_hash);

CREATE INDEX IF NOT EXISTS character_duels_char_time_idx
  ON public.character_duels (character_id, occurred_at DESC);

-- ============================================================================
-- 4. `public.collection_rarity_stats`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.collection_rarity_stats (
  kind text NOT NULL CHECK (kind IN ('mount', 'pet', 'title')),
  collection_id integer NOT NULL CHECK (collection_id >= 0),
  name text NOT NULL,
  owner_count integer NOT NULL DEFAULT 0 CHECK (owner_count >= 0),
  total_characters integer NOT NULL DEFAULT 0 CHECK (total_characters >= 0),
  rarity_pct numeric(5, 2) NOT NULL DEFAULT 0 CHECK (rarity_pct >= 0 AND rarity_pct <= 100),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, collection_id)
);

-- ============================================================================
-- 5. Strict RLS & Policies
-- ============================================================================

ALTER TABLE public.character_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_duels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_rarity_stats ENABLE ROW LEVEL SECURITY;

-- character_collections
DROP POLICY IF EXISTS "character_collections_select_authenticated" ON public.character_collections;
CREATE POLICY "character_collections_select_authenticated"
  ON public.character_collections FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

DROP POLICY IF EXISTS "character_collections_select_anon_public" ON public.character_collections;
CREATE POLICY "character_collections_select_anon_public"
  ON public.character_collections FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

DROP POLICY IF EXISTS "character_collections_insert_own" ON public.character_collections;
CREATE POLICY "character_collections_insert_own"
  ON public.character_collections FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "character_collections_update_own" ON public.character_collections;
CREATE POLICY "character_collections_update_own"
  ON public.character_collections FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "character_collections_delete_own" ON public.character_collections;
CREATE POLICY "character_collections_delete_own"
  ON public.character_collections FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- character_duels
DROP POLICY IF EXISTS "character_duels_select_authenticated" ON public.character_duels;
CREATE POLICY "character_duels_select_authenticated"
  ON public.character_duels FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

DROP POLICY IF EXISTS "character_duels_select_anon_public" ON public.character_duels;
CREATE POLICY "character_duels_select_anon_public"
  ON public.character_duels FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

DROP POLICY IF EXISTS "character_duels_insert_own" ON public.character_duels;
CREATE POLICY "character_duels_insert_own"
  ON public.character_duels FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "character_duels_delete_own" ON public.character_duels;
CREATE POLICY "character_duels_delete_own"
  ON public.character_duels FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- collection_rarity_stats (public read-only aggregate stats)
DROP POLICY IF EXISTS "collection_rarity_stats_select_authenticated" ON public.collection_rarity_stats;
CREATE POLICY "collection_rarity_stats_select_authenticated"
  ON public.collection_rarity_stats FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "collection_rarity_stats_select_anon" ON public.collection_rarity_stats;
CREATE POLICY "collection_rarity_stats_select_anon"
  ON public.collection_rarity_stats FOR SELECT
  TO anon
  USING (true);
