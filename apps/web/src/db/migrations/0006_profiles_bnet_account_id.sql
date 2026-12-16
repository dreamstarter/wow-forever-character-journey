-- Add immutable Battle.net account ID for Battle.net SSO sign-in & upgrade handle_new_user() for OAuth metadata

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bnet_account_id text;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_bnet_account_id_uidx
  ON public.profiles (bnet_account_id)
  WHERE bnet_account_id IS NOT NULL;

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
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'display_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      NULLIF(NEW.raw_user_meta_data->>'name', ''),
      NULLIF(NEW.raw_user_meta_data->>'preferred_username', ''),
      split_part(NEW.email, '@', 1)
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated;
