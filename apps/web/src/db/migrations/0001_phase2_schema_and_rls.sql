-- Phase 2 Schema, Indexes, Auto-Profile Trigger, Strict RLS & Storage Policies
-- Target: Hearth and Trail (Supabase PostgreSQL 17)

-- ============================================================================
-- 1. Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text,
  bnet_battletag text,
  bnet_token_encrypted text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sync_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sync_tokens_user_id_idx ON public.sync_tokens (user_id);

CREATE TABLE IF NOT EXISTS public.characters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  share_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  region text NOT NULL CHECK (region IN ('us', 'eu', 'kr', 'tw')),
  first_name text NOT NULL,
  surname text NOT NULL,
  slug text NOT NULL,
  ruleset_slug text NOT NULL DEFAULT 'normal',
  is_hardcore boolean NOT NULL DEFAULT false,
  hc_status text NOT NULL DEFAULT 'alive' CHECK (hc_status IN ('alive', 'fallen')),
  fallen_at timestamptz,
  fallen_event_id uuid,
  fallen_level integer,
  fallen_zone text,
  fallen_killer text,
  class_file text NOT NULL,
  race_file text NOT NULL,
  faction text NOT NULL,
  current_level integer NOT NULL DEFAULT 1,
  current_money_copper bigint NOT NULL DEFAULT 0,
  total_played_seconds integer NOT NULL DEFAULT 0,
  is_public boolean NOT NULL DEFAULT false,
  bnet_verified_owner boolean NOT NULL DEFAULT false,
  avatar_url text,
  render_url text,
  bnet_sync_status text NOT NULL DEFAULT 'pending' CHECK (
    bnet_sync_status IN ('pending', 'synced', 'under_level_10', 'privacy_or_404', 'error')
  ),
  last_addon_sync_at timestamptz,
  last_bnet_sync_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS characters_user_region_slug_uidx
  ON public.characters (user_id, region, slug);

CREATE UNIQUE INDEX IF NOT EXISTS characters_public_canonical_slug_uidx
  ON public.characters (region, slug)
  WHERE is_public = true AND bnet_verified_owner = true;

CREATE INDEX IF NOT EXISTS characters_user_id_idx
  ON public.characters (user_id);

CREATE INDEX IF NOT EXISTS characters_public_lookup_idx
  ON public.characters (region, slug)
  WHERE is_public = true;

CREATE INDEX IF NOT EXISTS characters_hardcore_fallen_idx
  ON public.characters (fallen_at DESC)
  WHERE is_hardcore = true AND hc_status = 'fallen';

CREATE TABLE IF NOT EXISTS public.journey_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  event_hash text NOT NULL,
  event_type text NOT NULL,
  occurred_at timestamptz NOT NULL,
  level integer NOT NULL,
  played_seconds integer,
  money_copper bigint,
  map_id integer,
  coord_x numeric(5, 2),
  coord_y numeric(5, 2),
  zone_name text,
  subzone_name text,
  instance_id integer,
  instance_name text,
  screenshot_requested_at timestamptz,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  note text
);

CREATE UNIQUE INDEX IF NOT EXISTS journey_events_char_hash_uidx
  ON public.journey_events (character_id, event_hash);

CREATE INDEX IF NOT EXISTS journey_events_char_time_idx
  ON public.journey_events (character_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS journey_events_char_type_time_idx
  ON public.journey_events (character_id, event_type, occurred_at DESC);

CREATE INDEX IF NOT EXISTS journey_events_char_level_idx
  ON public.journey_events (character_id, level, occurred_at);

-- Deferred FK from characters.fallen_event_id -> journey_events.id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'characters_fallen_event_id_fkey'
      AND conrelid = 'public.characters'::regclass
  ) THEN
    ALTER TABLE public.characters
      ADD CONSTRAINT characters_fallen_event_id_fkey
      FOREIGN KEY (fallen_event_id)
      REFERENCES public.journey_events(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS characters_fallen_event_id_idx
  ON public.characters (fallen_event_id)
  WHERE fallen_event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.character_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  snapshot_hash text NOT NULL,
  source text NOT NULL CHECK (source IN ('addon', 'blizzard_api')),
  reason text,
  captured_at timestamptz NOT NULL,
  level integer NOT NULL,
  played_seconds integer,
  money_copper bigint,
  map_id integer,
  coord_x numeric(5, 2),
  coord_y numeric(5, 2),
  zone_name text,
  instance_id integer,
  instance_name text,
  equipment jsonb NOT NULL DEFAULT '{}'::jsonb,
  talents jsonb NOT NULL DEFAULT '{}'::jsonb,
  stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  bnet_extras jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS character_snapshots_char_hash_uidx
  ON public.character_snapshots (character_id, snapshot_hash);

CREATE INDEX IF NOT EXISTS snapshots_char_time_idx
  ON public.character_snapshots (character_id, captured_at DESC);

CREATE INDEX IF NOT EXISTS snapshots_char_level_idx
  ON public.character_snapshots (character_id, level, captured_at DESC);

CREATE TABLE IF NOT EXISTS public.screenshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.journey_events(id) ON DELETE SET NULL,
  storage_path text NOT NULL UNIQUE,
  original_filename text NOT NULL,
  captured_at timestamptz NOT NULL,
  width integer,
  height integer,
  caption text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS screenshots_char_time_idx
  ON public.screenshots (character_id, captured_at DESC);

CREATE INDEX IF NOT EXISTS screenshots_event_id_idx
  ON public.screenshots (event_id)
  WHERE event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('browser_fsa', 'drag_drop', 'node_watcher')),
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'warning', 'error')),
  events_inserted integer NOT NULL DEFAULT 0,
  events_skipped integer NOT NULL DEFAULT 0,
  snapshots_inserted integer NOT NULL DEFAULT 0,
  snapshots_skipped integer NOT NULL DEFAULT 0,
  screenshots_uploaded integer NOT NULL DEFAULT 0,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sync_runs_user_created_idx
  ON public.sync_runs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.static_items (
  item_id integer PRIMARY KEY,
  region text NOT NULL,
  namespace text NOT NULL,
  name text NOT NULL,
  quality text NOT NULL,
  item_level integer,
  inventory_type text,
  icon_url text,
  tooltip_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.static_maps (
  map_id integer PRIMARY KEY,
  continent text NOT NULL CHECK (continent IN ('eastern_kingdoms', 'kalimdor', 'instance')),
  name text NOT NULL,
  bounds jsonb NOT NULL DEFAULT '{}'::jsonb,
  entrance_coords jsonb
);

CREATE TABLE IF NOT EXISTS public.static_rulesets (
  ruleset_id integer PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  is_hardcore boolean NOT NULL DEFAULT false
);

-- ============================================================================
-- 2. Auto-profile trigger in non-exposed `private` schema
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'display_name', ''), split_part(NEW.email, '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();

-- ============================================================================
-- 3. Row-Level Security (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screenshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.static_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.static_maps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.static_rulesets ENABLE ROW LEVEL SECURITY;

-- profiles (authenticated owner only; no anon access)
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = (select auth.uid()));

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = (select auth.uid()));

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

-- sync_tokens (authenticated owner only)
CREATE POLICY "sync_tokens_select_own"
  ON public.sync_tokens FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "sync_tokens_insert_own"
  ON public.sync_tokens FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "sync_tokens_update_own"
  ON public.sync_tokens FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "sync_tokens_delete_own"
  ON public.sync_tokens FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- sync_runs (authenticated owner only)
CREATE POLICY "sync_runs_select_own"
  ON public.sync_runs FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "sync_runs_insert_own"
  ON public.sync_runs FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

-- characters (public read for is_public=true; full owner CRUD for authenticated)
CREATE POLICY "characters_select_authenticated"
  ON public.characters FOR SELECT
  TO authenticated
  USING (is_public = true OR user_id = (select auth.uid()));

CREATE POLICY "characters_select_anon_public"
  ON public.characters FOR SELECT
  TO anon
  USING (is_public = true);

CREATE POLICY "characters_insert_own"
  ON public.characters FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "characters_update_own"
  ON public.characters FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "characters_delete_own"
  ON public.characters FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- journey_events
CREATE POLICY "journey_events_select_authenticated"
  ON public.journey_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND (c.is_public = true OR c.user_id = (select auth.uid()))
    )
  );

CREATE POLICY "journey_events_select_anon_public"
  ON public.journey_events FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

CREATE POLICY "journey_events_insert_own"
  ON public.journey_events FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "journey_events_update_own"
  ON public.journey_events FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "journey_events_delete_own"
  ON public.journey_events FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

-- character_snapshots
CREATE POLICY "character_snapshots_select_authenticated"
  ON public.character_snapshots FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND (c.is_public = true OR c.user_id = (select auth.uid()))
    )
  );

CREATE POLICY "character_snapshots_select_anon_public"
  ON public.character_snapshots FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

CREATE POLICY "character_snapshots_insert_own"
  ON public.character_snapshots FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "character_snapshots_update_own"
  ON public.character_snapshots FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "character_snapshots_delete_own"
  ON public.character_snapshots FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

-- screenshots
CREATE POLICY "screenshots_select_authenticated"
  ON public.screenshots FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND (c.is_public = true OR c.user_id = (select auth.uid()))
    )
  );

CREATE POLICY "screenshots_select_anon_public"
  ON public.screenshots FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.is_public = true
    )
  );

CREATE POLICY "screenshots_insert_own"
  ON public.screenshots FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "screenshots_update_own"
  ON public.screenshots FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "screenshots_delete_own"
  ON public.screenshots FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

-- static reference tables (public read-only; server/service-role writes bypass RLS)
CREATE POLICY "static_items_public_read"
  ON public.static_items FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "static_maps_public_read"
  ON public.static_maps FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "static_rulesets_public_read"
  ON public.static_rulesets FOR SELECT
  TO anon, authenticated
  USING (true);

-- ============================================================================
-- 4. Storage Bucket & Object Policies (`screenshots`)
-- ============================================================================

UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/webp', 'image/jpeg', 'image/png']
WHERE id = 'screenshots';

DROP POLICY IF EXISTS "screenshots_objects_select_own" ON storage.objects;
CREATE POLICY "screenshots_objects_select_own"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'screenshots'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "screenshots_objects_insert_own" ON storage.objects;
CREATE POLICY "screenshots_objects_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'screenshots'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "screenshots_objects_update_own" ON storage.objects;
CREATE POLICY "screenshots_objects_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'screenshots'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'screenshots'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "screenshots_objects_delete_own" ON storage.objects;
CREATE POLICY "screenshots_objects_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'screenshots'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ============================================================================
-- 5. Seed Static Rulesets
-- ============================================================================

INSERT INTO public.static_rulesets (ruleset_id, slug, name, is_hardcore)
VALUES
  (1, 'normal', 'Normal', false),
  (2, 'pvp', 'PvP', false),
  (3, 'rp', 'RP', false),
  (4, 'rp-pvp', 'RP-PvP', false),
  (5, 'hardcore', 'Hardcore', true)
ON CONFLICT (slug) DO NOTHING;
