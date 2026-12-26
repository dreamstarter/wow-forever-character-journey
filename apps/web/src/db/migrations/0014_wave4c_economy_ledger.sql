-- Wave 4C: Azeroth Personal Finance Suite
-- Adds strictly owner-only tables for categorized gold cashflow & passive AH logs:
--   1. public.economy_ledger_entries
--   2. public.auction_transactions
-- Security invariants:
--   - RLS enabled on every public table.
--   - Strictly owner-only: explicit authenticated policies checking (select auth.uid()) only.
--   - Zero anonymous or public visibility grants or policies.

-- ============================================================================
-- 1. `public.economy_ledger_entries`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.economy_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  entry_hash text NOT NULL,
  category text NOT NULL CHECK (
    category IN (
      'vendor',
      'repair',
      'auction_sale',
      'auction_buy',
      'mail',
      'trade',
      'trainer',
      'quest',
      'loot',
      'other'
    )
  ),
  sub_category text,
  delta_copper bigint NOT NULL,
  zone_name text,
  instance_id integer,
  instance_name text,
  session_id text,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS economy_ledger_entries_char_hash_uidx
  ON public.economy_ledger_entries (character_id, entry_hash);

CREATE INDEX IF NOT EXISTS economy_ledger_entries_user_time_idx
  ON public.economy_ledger_entries (user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS economy_ledger_entries_user_char_time_idx
  ON public.economy_ledger_entries (user_id, character_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS economy_ledger_entries_user_category_idx
  ON public.economy_ledger_entries (user_id, category, occurred_at DESC);

-- ============================================================================
-- 2. `public.auction_transactions`
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.auction_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  tx_hash text NOT NULL,
  action text NOT NULL CHECK (action IN ('sold', 'won', 'outbid', 'payout', 'buyout')),
  item_name text,
  amount_copper bigint CHECK (amount_copper IS NULL OR amount_copper >= 0),
  session_id text,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS auction_transactions_char_hash_uidx
  ON public.auction_transactions (character_id, tx_hash);

CREATE INDEX IF NOT EXISTS auction_transactions_user_time_idx
  ON public.auction_transactions (user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS auction_transactions_user_char_time_idx
  ON public.auction_transactions (user_id, character_id, occurred_at DESC);

-- ============================================================================
-- 3. Strict Owner-Only RLS & Explicit Privilege Revocation
-- ============================================================================

ALTER TABLE public.economy_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auction_transactions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.economy_ledger_entries FROM anon, authenticated;
REVOKE ALL ON TABLE public.auction_transactions FROM anon, authenticated;

GRANT SELECT, INSERT, DELETE ON TABLE public.economy_ledger_entries TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.auction_transactions TO authenticated;

-- economy_ledger_entries
DROP POLICY IF EXISTS "economy_ledger_entries_select_own" ON public.economy_ledger_entries;
CREATE POLICY "economy_ledger_entries_select_own"
  ON public.economy_ledger_entries FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "economy_ledger_entries_insert_own" ON public.economy_ledger_entries;
CREATE POLICY "economy_ledger_entries_insert_own"
  ON public.economy_ledger_entries FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "economy_ledger_entries_delete_own" ON public.economy_ledger_entries;
CREATE POLICY "economy_ledger_entries_delete_own"
  ON public.economy_ledger_entries FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- auction_transactions
DROP POLICY IF EXISTS "auction_transactions_select_own" ON public.auction_transactions;
CREATE POLICY "auction_transactions_select_own"
  ON public.auction_transactions FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "auction_transactions_insert_own" ON public.auction_transactions;
CREATE POLICY "auction_transactions_insert_own"
  ON public.auction_transactions FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.characters c
      WHERE c.id = character_id
        AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "auction_transactions_delete_own" ON public.auction_transactions;
CREATE POLICY "auction_transactions_delete_own"
  ON public.auction_transactions FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));
