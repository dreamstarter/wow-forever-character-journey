import { PLATFORM_COMPAT } from "@hearth-and-trail/shared/compat";
import { z } from "zod";

const PLACEHOLDER_PATTERNS = [
  /^your[-_]/i,
  /^replace[-_]with[-_]/i,
  /your-project-ref/i,
  /\[YOUR-DB-PASSWORD\]/i,
  /^example$/i,
];

/**
 * Returns true if an environment variable string is present and not a template placeholder.
 */
export function isConfiguredValue(value: string | undefined): value is string {
  if (!value) {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return false;
  }
  return !PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function requireConfiguredEnv(name: string, value: string | undefined): string {
  if (!isConfiguredValue(value)) {
    throw new Error(
      `Missing or placeholder environment variable ${name}. Update apps/web/.env.local before using this service.`,
    );
  }
  return value.trim();
}

export function getSupabasePublicEnv(): { url: string; publishableKey: string } {
  const url = requireConfiguredEnv("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  const rawKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const publishableKey = requireConfiguredEnv(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)",
    rawKey,
  );

  z.string().url().parse(url);
  return { url, publishableKey };
}

export function getSupabaseAdminEnv(): { url: string; secretKey: string } {
  const url = requireConfiguredEnv("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  const rawSecret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secretKey = requireConfiguredEnv(
    "SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)",
    rawSecret,
  );

  z.string().url().parse(url);
  return { url, secretKey };
}

export function getDatabaseUrl(): string {
  const databaseUrl = requireConfiguredEnv("DATABASE_URL", process.env.DATABASE_URL);
  z.string().url().parse(databaseUrl);
  return databaseUrl;
}

export interface BattleNetEnvConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  staticNamespaces: {
    us: string;
    eu: string;
    kr: string;
    tw: string;
  };
}

export function getBattleNetEnv(): BattleNetEnvConfig {
  const clientId = requireConfiguredEnv("BNET_CLIENT_ID", process.env.BNET_CLIENT_ID);
  const clientSecret = requireConfiguredEnv("BNET_CLIENT_SECRET", process.env.BNET_CLIENT_SECRET);
  const redirectUri = requireConfiguredEnv("BNET_REDIRECT_URI", process.env.BNET_REDIRECT_URI);

  z.string().url().parse(redirectUri);

  const us =
    process.env.BNET_FOREVER_STATIC_NAMESPACE_US?.trim() ||
    PLATFORM_COMPAT.defaultStaticNamespaces.us;
  const eu =
    process.env.BNET_FOREVER_STATIC_NAMESPACE_EU?.trim() ||
    PLATFORM_COMPAT.defaultStaticNamespaces.eu;
  const kr =
    process.env.BNET_FOREVER_STATIC_NAMESPACE_KR?.trim() ||
    PLATFORM_COMPAT.defaultStaticNamespaces.kr;
  const tw =
    process.env.BNET_FOREVER_STATIC_NAMESPACE_TW?.trim() ||
    PLATFORM_COMPAT.defaultStaticNamespaces.tw;

  return {
    clientId,
    clientSecret,
    redirectUri,
    staticNamespaces: { us, eu, kr, tw },
  };
}

export function getTokenEncryptionKey(): string {
  return requireConfiguredEnv("TOKEN_ENCRYPTION_KEY", process.env.TOKEN_ENCRYPTION_KEY);
}

export interface StripeEnvConfig {
  secretKey: string;
  webhookSecret: string | null;
  soloProPriceId: string | null;
  keepsakePosterPriceId: string | null;
  guildMuseumPriceId: string | null;
  appUrl: string;
}

export function getAppUrl(): string {
  return isConfiguredValue(process.env.NEXT_PUBLIC_APP_URL)
    ? process.env.NEXT_PUBLIC_APP_URL!.trim().replace(/\/+$/, "")
    : "http://localhost:3000";
}

export function isStripeConfigured(): boolean {
  return isConfiguredValue(process.env.STRIPE_SECRET_KEY);
}

export function getStripeEnv(): StripeEnvConfig {
  const secretKey = requireConfiguredEnv("STRIPE_SECRET_KEY", process.env.STRIPE_SECRET_KEY);
  const webhookSecret = isConfiguredValue(process.env.STRIPE_WEBHOOK_SECRET)
    ? process.env.STRIPE_WEBHOOK_SECRET!.trim()
    : null;
  const soloProPriceId = isConfiguredValue(process.env.STRIPE_SOLO_PRO_PRICE_ID)
    ? process.env.STRIPE_SOLO_PRO_PRICE_ID!.trim()
    : null;
  const keepsakePosterPriceId = isConfiguredValue(process.env.STRIPE_KEEPSAKE_POSTER_PRICE_ID)
    ? process.env.STRIPE_KEEPSAKE_POSTER_PRICE_ID!.trim()
    : null;
  const guildMuseumPriceId = isConfiguredValue(process.env.STRIPE_GUILD_MUSEUM_PRICE_ID)
    ? process.env.STRIPE_GUILD_MUSEUM_PRICE_ID!.trim()
    : null;

  return {
    secretKey,
    webhookSecret,
    soloProPriceId,
    keepsakePosterPriceId,
    guildMuseumPriceId,
    appUrl: getAppUrl(),
  };
}

export interface EnvReadinessItem {
  key: string;
  configured: boolean;
  note: string;
}

/**
 * Non-throwing readiness summary safe for CLI diagnostics (never exposes raw secret values).
 */
export function getEnvReadinessReport(): EnvReadinessItem[] {
  const pubKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  return [
    {
      key: "NEXT_PUBLIC_SUPABASE_URL",
      configured: isConfiguredValue(process.env.NEXT_PUBLIC_SUPABASE_URL),
      note: "Supabase project API URL",
    },
    {
      key: "SUPABASE_PUBLISHABLE_OR_ANON_KEY",
      configured: isConfiguredValue(pubKey),
      note: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY",
    },
    {
      key: "SUPABASE_SECRET_OR_SERVICE_ROLE_KEY",
      configured: isConfiguredValue(secKey),
      note: "SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY",
    },
    {
      key: "DATABASE_URL",
      configured: isConfiguredValue(process.env.DATABASE_URL),
      note: "Supabase Postgres pooled connection string",
    },
    {
      key: "BNET_CLIENT_ID",
      configured: isConfiguredValue(process.env.BNET_CLIENT_ID),
      note: "Blizzard Developer Portal OAuth client ID",
    },
    {
      key: "BNET_CLIENT_SECRET",
      configured: isConfiguredValue(process.env.BNET_CLIENT_SECRET),
      note: "Blizzard Developer Portal OAuth client secret",
    },
    {
      key: "BNET_REDIRECT_URI",
      configured: isConfiguredValue(process.env.BNET_REDIRECT_URI),
      note: "Battle.net OAuth callback URL",
    },
    {
      key: "BNET_FOREVER_STATIC_NAMESPACE_US",
      configured: isConfiguredValue(process.env.BNET_FOREVER_STATIC_NAMESPACE_US),
      note: "Version-pinned US static namespace",
    },
    {
      key: "BNET_FOREVER_STATIC_NAMESPACE_EU",
      configured: isConfiguredValue(process.env.BNET_FOREVER_STATIC_NAMESPACE_EU),
      note: "Version-pinned EU static namespace",
    },
    {
      key: "TOKEN_ENCRYPTION_KEY",
      configured: isConfiguredValue(process.env.TOKEN_ENCRYPTION_KEY),
      note: "32-byte AES-256-GCM key for encrypted user OAuth tokens",
    },
    {
      key: "STRIPE_SECRET_KEY",
      configured: isConfiguredValue(process.env.STRIPE_SECRET_KEY),
      note: "Stripe API secret key for Solo Pro & Keepsake Poster checkout",
    },
    {
      key: "STRIPE_WEBHOOK_SECRET",
      configured: isConfiguredValue(process.env.STRIPE_WEBHOOK_SECRET),
      note: "Stripe webhook signing secret for subscription/order fulfillment",
    },
    {
      key: "STRIPE_SOLO_PRO_PRICE_ID",
      configured: isConfiguredValue(process.env.STRIPE_SOLO_PRO_PRICE_ID),
      note: "Stripe recurring Price ID for Solo Pro ($5/mo)",
    },
    {
      key: "STRIPE_KEEPSAKE_POSTER_PRICE_ID",
      configured: isConfiguredValue(process.env.STRIPE_KEEPSAKE_POSTER_PRICE_ID),
      note: "Stripe one-time Price ID for Journey Poster Keepsake ($12)",
    },
    {
      key: "STRIPE_GUILD_MUSEUM_PRICE_ID",
      configured: isConfiguredValue(process.env.STRIPE_GUILD_MUSEUM_PRICE_ID),
      note: "Stripe recurring Price ID for Guild Museum Plan ($12/mo)",
    },
  ];
}
