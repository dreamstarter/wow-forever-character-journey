-- v0.7.0 Account-Data Hub (Account Vault): Strictly Owner-Only Tables & RLS
-- CRITICAL SECURITY INVARIANT:
--   None of these tables may EVER grant anon SELECT or reference `characters.is_public`.
--   All policies target `TO authenticated` ONLY with `(select auth.uid())`.

-- ============================================================================
-- 1. Tables & Indexes
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.character_inventory_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  snapshot_hash text NOT NULL,
  captured_at timestamptz NOT NULL,
  bags_total_slots integer NOT NULL DEFAULT 0,
  bags_used_slots integer NOT NULL DEFAULT 0,
  bank_total_slots integer NOT NULL DEFAULT 0,
  bank_used_slots integer NOT NULL DEFAULT 0,
  bank_captured_at timestamptz,
  containers jsonb NOT NULL DEFAULT '[]'::jsonb,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  collections jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS character_inventory_snapshots_char_hash_uidx
  ON public.character_inventory_snapshots (character_id, snapshot_hash);

CREATE INDEX IF NOT EXISTS character_inventory_snapshots_user_char_time_idx
  ON public.character_inventory_snapshots (user_id, character_id, captured_at DESC);

CREATE TABLE IF NOT EXISTS public.character_currencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  currency_id integer NOT NULL,
  name text NOT NULL,
  quantity integer NOT NULL DEFAULT 0,
  max_quantity integer,
  icon_file_id integer,
  captured_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS character_currencies_char_curr_time_uidx
  ON public.character_currencies (character_id, currency_id, captured_at);

CREATE INDEX IF NOT EXISTS character_currencies_user_char_time_idx
  ON public.character_currencies (user_id, character_id, captured_at DESC);

CREATE INDEX IF NOT EXISTS character_currencies_user_curr_time_idx
  ON public.character_currencies (user_id, currency_id, captured_at DESC);

CREATE TABLE IF NOT EXISTS public.character_lockouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  instance_name text NOT NULL,
  instance_id integer,
  difficulty_name text NOT NULL DEFAULT 'Normal',
  lockout_id integer,
  reset_at timestamptz NOT NULL,
  locked boolean NOT NULL DEFAULT true,
  extended boolean NOT NULL DEFAULT false,
  encounter_progress integer,
  total_encounters integer,
  captured_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS character_lockouts_char_inst_diff_reset_uidx
  ON public.character_lockouts (character_id, instance_name, difficulty_name, reset_at);

CREATE INDEX IF NOT EXISTS character_lockouts_user_reset_idx
  ON public.character_lockouts (user_id, reset_at DESC);

CREATE INDEX IF NOT EXISTS character_lockouts_char_reset_idx
  ON public.character_lockouts (character_id, reset_at DESC);

CREATE TABLE IF NOT EXISTS public.character_account_professions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  profession_name text NOT NULL,
  category text NOT NULL CHECK (category IN ('primary', 'secondary')),
  skill_points integer NOT NULL DEFAULT 0,
  max_skill_points integer NOT NULL DEFAULT 0,
  tier_name text,
  source text NOT NULL DEFAULT 'addon' CHECK (source IN ('addon', 'blizzard_api')),
  captured_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS character_account_professions_char_prof_time_uidx
  ON public.character_account_professions (character_id, profession_name, captured_at);

CREATE INDEX IF NOT EXISTS character_account_professions_user_char_time_idx
  ON public.character_account_professions (user_id, character_id, captured_at DESC);

CREATE TABLE IF NOT EXISTS public.character_reputations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  faction_key text NOT NULL,
  faction_id integer,
  faction_name text NOT NULL,
  standing_id integer NOT NULL DEFAULT 4,
  standing_name text NOT NULL DEFAULT 'Neutral',
  current_value integer NOT NULL DEFAULT 0,
  max_value integer NOT NULL DEFAULT 0,
  captured_at timestamptz NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS character_reputations_char_faction_time_uidx
  ON public.character_reputations (character_id, faction_key, captured_at);

CREATE INDEX IF NOT EXISTS character_reputations_user_char_time_idx
  ON public.character_reputations (user_id, character_id, captured_at DESC);

-- ============================================================================
-- 2. Strict Owner-Only Row-Level Security (RLS) — ZERO anon access
-- ============================================================================

ALTER TABLE public.character_inventory_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_currencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_lockouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_account_professions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.character_reputations ENABLE ROW LEVEL SECURITY;

-- character_inventory_snapshots
CREATE POLICY "vault_inventory_select_own"
  ON public.character_inventory_snapshots FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "vault_inventory_insert_own"
  ON public.character_inventory_snapshots FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_inventory_update_own"
  ON public.character_inventory_snapshots FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_inventory_delete_own"
  ON public.character_inventory_snapshots FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- character_currencies
CREATE POLICY "vault_currencies_select_own"
  ON public.character_currencies FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "vault_currencies_insert_own"
  ON public.character_currencies FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_currencies_update_own"
  ON public.character_currencies FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_currencies_delete_own"
  ON public.character_currencies FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- character_lockouts
CREATE POLICY "vault_lockouts_select_own"
  ON public.character_lockouts FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "vault_lockouts_insert_own"
  ON public.character_lockouts FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_lockouts_update_own"
  ON public.character_lockouts FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_lockouts_delete_own"
  ON public.character_lockouts FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- character_account_professions
CREATE POLICY "vault_professions_select_own"
  ON public.character_account_professions FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "vault_professions_insert_own"
  ON public.character_account_professions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_professions_update_own"
  ON public.character_account_professions FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_professions_delete_own"
  ON public.character_account_professions FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- character_reputations
CREATE POLICY "vault_reputations_select_own"
  ON public.character_reputations FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

CREATE POLICY "vault_reputations_insert_own"
  ON public.character_reputations FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_reputations_update_own"
  ON public.character_reputations FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

CREATE POLICY "vault_reputations_delete_own"
  ON public.character_reputations FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));
