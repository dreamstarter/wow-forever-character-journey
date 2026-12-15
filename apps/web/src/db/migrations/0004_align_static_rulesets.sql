-- Migration: Align static_rulesets seed IDs with live Blizzard WoW: Forever US IDs
-- Safe & idempotent: handles both fresh seeded DBs and already-hydrated DBs.

DELETE FROM public.static_rulesets
WHERE slug IN ('pvp', 'normal', 'rp', 'rp-pvp', 'hardcore')
  AND (ruleset_id, slug) NOT IN (
    (1, 'pvp'),
    (2, 'normal'),
    (3, 'rp'),
    (5, 'hardcore'),
    (15, 'rp-pvp')
  );

INSERT INTO public.static_rulesets (ruleset_id, slug, name, is_hardcore)
VALUES
  (1, 'pvp', 'PvP', false),
  (2, 'normal', 'Normal', false),
  (3, 'rp', 'Roleplay', false),
  (5, 'hardcore', 'Hardcore', true),
  (15, 'rp-pvp', 'Roleplay PvP', false)
ON CONFLICT (ruleset_id) DO UPDATE SET
  slug = EXCLUDED.slug,
  name = EXCLUDED.name,
  is_hardcore = EXCLUDED.is_hardcore;
