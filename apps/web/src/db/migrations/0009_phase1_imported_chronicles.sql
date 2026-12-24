-- Phase 1 Companion MVP: Anonymous Shareable Chronicle Imports (`/import`, `/c/i/[short_id]`, `/c/[region]/[slug]` fallback)
-- CRITICAL SECURITY INVARIANTS:
--   1. RLS enabled on public.imported_chronicles.
--   2. Public read-only SELECT policy targeting `TO anon, authenticated` explicitly.
--   3. NO INSERT/UPDATE/DELETE policies for anon/authenticated (server Route Handler POST /api/import writes via Drizzle).

CREATE TABLE IF NOT EXISTS public.imported_chronicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  short_id text NOT NULL UNIQUE,
  realm_slug text NOT NULL,
  character_slug text NOT NULL,
  character_name text NOT NULL,
  class_file text NOT NULL,
  race_file text NOT NULL,
  faction text NOT NULL,
  ruleset_slug text NOT NULL DEFAULT 'normal',
  is_hardcore boolean NOT NULL DEFAULT false,
  current_level integer NOT NULL DEFAULT 1,
  total_deaths integer NOT NULL DEFAULT 0,
  boss_kills integer NOT NULL DEFAULT 0,
  top_loot_name text,
  top_loot_quality integer,
  last_zone text,
  payload jsonb NOT NULL,
  payload_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS imported_chronicles_realm_char_idx
  ON public.imported_chronicles (realm_slug, character_slug, created_at DESC);

ALTER TABLE public.imported_chronicles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS imported_chronicles_public_read ON public.imported_chronicles;
CREATE POLICY imported_chronicles_public_read
  ON public.imported_chronicles
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.imported_chronicles FROM anon, authenticated;
GRANT SELECT ON public.imported_chronicles TO anon, authenticated;
