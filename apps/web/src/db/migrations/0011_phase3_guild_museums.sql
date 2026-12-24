-- Phase 3 Guild Museums, Roster Roles & Discord Raid-Night Recap Logs
-- CRITICAL SECURITY INVARIANTS:
--   1. RLS enabled on all 3 new tables in `public`.
--   2. Non-cyclic policies: `guild_museum_members` checks `user_id = (select auth.uid())` only.
--   3. `discord_webhook_url_encrypted` and Stripe IDs are NEVER exposed to `anon`.
--   4. Direct writes revoked from `anon, authenticated`; all mutations run through validated server routes.

-- ============================================================================
-- 1. `public.guild_museums`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.guild_museums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region text NOT NULL CHECK (region IN ('us', 'eu', 'kr', 'tw')),
  faction text NOT NULL CHECK (faction IN ('alliance', 'horde', 'neutral')),
  guild_slug text NOT NULL,
  guild_name text NOT NULL,
  owner_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_tier text NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'guild_museum')),
  stripe_customer_id text,
  stripe_subscription_id text,
  subscription_status text,
  subscription_current_period_end timestamptz,
  is_private boolean NOT NULL DEFAULT false,
  banner_url text,
  motto text CHECK (motto IS NULL OR char_length(motto) <= 200),
  accent_color text CHECK (accent_color IS NULL OR accent_color ~ '^#[0-9a-fA-F]{6}$'),
  discord_webhook_url_encrypted text,
  discord_channel_label text CHECK (discord_channel_label IS NULL OR char_length(discord_channel_label) <= 80),
  discord_auto_recap boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS guild_museums_identity_uidx
  ON public.guild_museums (region, faction, guild_slug);

-- ============================================================================
-- 2. `public.guild_museum_members`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.guild_museum_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_museum_id uuid NOT NULL REFERENCES public.guild_museums(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('gm', 'officer', 'member')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS guild_museum_members_unique_uidx
  ON public.guild_museum_members (guild_museum_id, user_id);

-- ============================================================================
-- 3. `public.guild_recap_logs`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.guild_recap_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_museum_id uuid NOT NULL REFERENCES public.guild_museums(id) ON DELETE CASCADE,
  album_key text NOT NULL,
  sent_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  bosses_count integer NOT NULL DEFAULT 0,
  drops_count integer NOT NULL DEFAULT 0,
  deaths_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'failed')),
  error_message text,
  sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS guild_recap_logs_sent_album_uidx
  ON public.guild_recap_logs (guild_museum_id, album_key)
  WHERE status = 'sent';

-- ============================================================================
-- 4. Strict RLS & Privileges
-- ============================================================================

ALTER TABLE public.guild_museums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_museum_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_recap_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.guild_museums FROM anon, authenticated;
GRANT SELECT ON public.guild_museums TO authenticated;

DROP POLICY IF EXISTS guild_museums_select_officers ON public.guild_museums;
CREATE POLICY guild_museums_select_officers
  ON public.guild_museums
  FOR SELECT
  TO authenticated
  USING (
    owner_user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.guild_museum_members m
      WHERE m.guild_museum_id = guild_museums.id
        AND m.user_id = (select auth.uid())
        AND m.role IN ('gm', 'officer')
    )
  );

REVOKE ALL ON public.guild_museum_members FROM anon, authenticated;
GRANT SELECT ON public.guild_museum_members TO authenticated;

DROP POLICY IF EXISTS guild_museum_members_select_own ON public.guild_museum_members;
CREATE POLICY guild_museum_members_select_own
  ON public.guild_museum_members
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

REVOKE ALL ON public.guild_recap_logs FROM anon, authenticated;
GRANT SELECT ON public.guild_recap_logs TO authenticated;

DROP POLICY IF EXISTS guild_recap_logs_select_officers ON public.guild_recap_logs;
CREATE POLICY guild_recap_logs_select_officers
  ON public.guild_recap_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.guild_museums g
      WHERE g.id = guild_recap_logs.guild_museum_id
        AND (
          g.owner_user_id = (select auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.guild_museum_members m
            WHERE m.guild_museum_id = g.id
              AND m.user_id = (select auth.uid())
              AND m.role IN ('gm', 'officer')
          )
        )
    )
  );
