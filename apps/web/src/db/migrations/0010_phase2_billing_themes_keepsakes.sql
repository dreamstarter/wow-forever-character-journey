-- Phase 2 Monetization, Custom Chronicle Themes & Journey Poster Keepsakes
-- CRITICAL SECURITY INVARIANTS:
--   1. RLS enabled on every new table in `public`.
--   2. Auth lookups wrapped in `(select auth.uid())`, targeting `TO authenticated` explicitly.
--   3. `keepsake_orders` is owner SELECT-only; mutations happen strictly via server Stripe webhook/checkout.
--   4. `stripe_webhook_events` is fully locked down from anon/authenticated (server-only idempotency log).

-- ============================================================================
-- 1. Subscription & Plan Columns on `public.profiles`
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan_tier text NOT NULL DEFAULT 'free'
    CHECK (plan_tier IN ('free', 'solo_pro')),
  ADD COLUMN IF NOT EXISTS stripe_customer_id text,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id text,
  ADD COLUMN IF NOT EXISTS subscription_status text,
  ADD COLUMN IF NOT EXISTS subscription_current_period_end timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_stripe_customer_id_uidx
  ON public.profiles (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

-- ============================================================================
-- 2. Custom Chronicle Profile Theme on `public.characters`
-- ============================================================================

ALTER TABLE public.characters
  ADD COLUMN IF NOT EXISTS profile_theme text NOT NULL DEFAULT 'standard'
    CHECK (profile_theme IN ('standard', 'parchment', 'dark_fantasy', 'class_themed'));

-- ============================================================================
-- 3. One-Time Journey Poster Keepsake Orders (`public.keepsake_orders`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.keepsake_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
  stripe_checkout_session_id text NOT NULL UNIQUE,
  stripe_payment_intent_id text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'refunded')),
  amount_cents integer NOT NULL,
  currency text NOT NULL DEFAULT 'usd',
  poster_theme text NOT NULL DEFAULT 'parchment',
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS keepsake_orders_user_char_status_idx
  ON public.keepsake_orders (user_id, character_id, status);

ALTER TABLE public.keepsake_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS keepsake_orders_select_own ON public.keepsake_orders;
CREATE POLICY keepsake_orders_select_own
  ON public.keepsake_orders
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

REVOKE ALL ON public.keepsake_orders FROM anon, authenticated;
GRANT SELECT ON public.keepsake_orders TO authenticated;

-- ============================================================================
-- 4. Server-Only Stripe Webhook Idempotency Log (`public.stripe_webhook_events`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id text PRIMARY KEY,
  event_type text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.stripe_webhook_events FROM anon, authenticated;
