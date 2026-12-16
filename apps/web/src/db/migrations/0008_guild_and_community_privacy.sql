-- v0.9.0 Guild & Community Loop: Decoupled Privacy, Guild Metadata, Public Roster Handles & Leaderboard Reports
-- CRITICAL SECURITY INVARIANTS:
--   1. `public.profiles` stays strictly owner-only (never expose bnet_token_encrypted or bnet_account_id via anon RLS).
--   2. `public.leaderboard_reports` targets `TO authenticated` ONLY with `(select auth.uid())`.

-- ============================================================================
-- 1. Opt-in Public Roster Handle Columns on `public.profiles`
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS public_handle text,
  ADD COLUMN IF NOT EXISTS public_roster_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS public_bio text;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_public_handle_uidx
  ON public.profiles (public_handle)
  WHERE public_handle IS NOT NULL;

-- ============================================================================
-- 2. Guild Metadata, Decoupled Discovery Privacy & Moderation on `public.characters`
-- ============================================================================

ALTER TABLE public.characters
  ADD COLUMN IF NOT EXISTS guild_name text,
  ADD COLUMN IF NOT EXISTS guild_slug text,
  ADD COLUMN IF NOT EXISTS guild_rank text,
  ADD COLUMN IF NOT EXISTS allow_directory_listing boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS guild_opt_in boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS leaderboard_opt_in boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'active'
    CHECK (moderation_status IN ('active', 'flagged', 'excluded')),
  ADD COLUMN IF NOT EXISTS moderation_note text;

-- Preserve existing homepage/directory showcase visibility for characters already marked public
UPDATE public.characters
SET allow_directory_listing = true
WHERE is_public = true AND allow_directory_listing = false;

CREATE INDEX IF NOT EXISTS characters_directory_idx
  ON public.characters (current_level DESC, last_addon_sync_at DESC)
  WHERE is_public = true AND allow_directory_listing = true;

CREATE INDEX IF NOT EXISTS characters_guild_discovery_idx
  ON public.characters (region, lower(faction), guild_slug, current_level DESC)
  WHERE is_public = true AND guild_opt_in = true AND guild_slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS characters_leaderboard_idx
  ON public.characters (ruleset_slug, class_file, current_level DESC, total_played_seconds ASC)
  WHERE is_public = true
    AND bnet_verified_owner = true
    AND leaderboard_opt_in = true
    AND moderation_status = 'active';

-- ============================================================================
-- 3. Owner-Scoped `public.leaderboard_reports` Table & Strict RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.leaderboard_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  reporter_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('impossible_pace', 'tampered_played', 'armory_mismatch', 'other')),
  details text CHECK (details IS NULL OR char_length(details) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS leaderboard_reports_char_reporter_uidx
  ON public.leaderboard_reports (character_id, reporter_user_id);

CREATE INDEX IF NOT EXISTS leaderboard_reports_char_idx
  ON public.leaderboard_reports (character_id, created_at DESC);

ALTER TABLE public.leaderboard_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS leaderboard_reports_select_own ON public.leaderboard_reports;
CREATE POLICY leaderboard_reports_select_own
  ON public.leaderboard_reports
  FOR SELECT
  TO authenticated
  USING (reporter_user_id = (select auth.uid()));

DROP POLICY IF EXISTS leaderboard_reports_insert_own ON public.leaderboard_reports;
CREATE POLICY leaderboard_reports_insert_own
  ON public.leaderboard_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (reporter_user_id = (select auth.uid()));

DROP POLICY IF EXISTS leaderboard_reports_delete_own ON public.leaderboard_reports;
CREATE POLICY leaderboard_reports_delete_own
  ON public.leaderboard_reports
  FOR DELETE
  TO authenticated
  USING (reporter_user_id = (select auth.uid()));
