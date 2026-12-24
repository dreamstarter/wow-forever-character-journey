import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  FREE_TIER_MAX_CHARACTERS,
  FREE_TIER_MAX_SCREENSHOTS,
  KEEPSAKE_POSTER_PRICE_CENTS,
  PROFILE_THEME_OPTIONS,
  SOLO_PRO_PRICE_CENTS,
  type PlanTier,
  type ProfileTheme,
  type ProfileThemeOption,
} from "./constants";

export {
  FREE_TIER_MAX_CHARACTERS,
  FREE_TIER_MAX_SCREENSHOTS,
  KEEPSAKE_POSTER_PRICE_CENTS,
  PROFILE_THEME_OPTIONS,
  SOLO_PRO_PRICE_CENTS,
  type PlanTier,
  type ProfileTheme,
  type ProfileThemeOption,
};

export interface EntitlementEvaluationInput {
  planTier: string | null | undefined;
  subscriptionStatus: string | null | undefined;
  currentPeriodEnd: Date | null | undefined;
  activeCharacters: number;
  cloudScreenshots: number;
  paidKeepsakeCharacterIds?: string[];
}

export interface UserEntitlements {
  planTier: PlanTier;
  isSoloPro: boolean;
  subscriptionStatus: string | null;
  currentPeriodEnd: string | null;
  usage: {
    activeCharacters: number;
    cloudScreenshots: number;
  };
  limits: {
    maxCharacters: number | null;
    maxScreenshots: number | null;
  };
  canUploadScreenshot: boolean;
  canUseCustomTheme: boolean;
  paidKeepsakeCharacterIds: string[];
}

export function isGuildMuseumSubscriptionActive(row: {
  planTier: string | null | undefined;
  subscriptionStatus: string | null | undefined;
  subscriptionCurrentPeriodEnd: Date | null | undefined;
}): boolean {
  if (row.planTier !== "guild_museum") return false;
  const activeStatuses = new Set(["active", "trialing"]);
  const status = row.subscriptionStatus ?? null;
  const statusOk = status === null || activeStatuses.has(status);
  const notExpired =
    !row.subscriptionCurrentPeriodEnd ||
    row.subscriptionCurrentPeriodEnd.getTime() > Date.now() - 24 * 3600 * 1000;
  return statusOk && notExpired;
}

/**
 * Pure helper evaluating Free vs Solo Pro tier entitlements from DB state.
 */
export function evaluateEntitlements(input: EntitlementEvaluationInput): UserEntitlements {
  const status = input.subscriptionStatus ?? null;
  const activeStatuses = new Set(["active", "trialing"]);
  const hasActiveStatus = status === null || activeStatuses.has(status);
  const notExpired =
    !input.currentPeriodEnd || input.currentPeriodEnd.getTime() > Date.now() - 24 * 3600 * 1000;
  const isSoloPro = input.planTier === "solo_pro" && hasActiveStatus && notExpired;

  const maxCharacters = isSoloPro ? null : FREE_TIER_MAX_CHARACTERS;
  const maxScreenshots = isSoloPro ? null : FREE_TIER_MAX_SCREENSHOTS;

  return {
    planTier: isSoloPro ? "solo_pro" : "free",
    isSoloPro,
    subscriptionStatus: status,
    currentPeriodEnd: input.currentPeriodEnd ? input.currentPeriodEnd.toISOString() : null,
    usage: {
      activeCharacters: input.activeCharacters,
      cloudScreenshots: input.cloudScreenshots,
    },
    limits: {
      maxCharacters,
      maxScreenshots,
    },
    canUploadScreenshot: maxScreenshots === null || input.cloudScreenshots < maxScreenshots,
    canUseCustomTheme: isSoloPro,
    paidKeepsakeCharacterIds: input.paidKeepsakeCharacterIds ?? [],
  };
}

/**
 * Loads live subscription entitlements, storage usage, and unlocked keepsake orders for a user.
 */
export async function getUserEntitlements(userId: string): Promise<UserEntitlements> {
  const db = getDb();

  const [profile] = await db
    .select({
      planTier: schema.profiles.planTier,
      subscriptionStatus: schema.profiles.subscriptionStatus,
      subscriptionCurrentPeriodEnd: schema.profiles.subscriptionCurrentPeriodEnd,
    })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, userId))
    .limit(1);

  const userChars = await db
    .select({ id: schema.characters.id })
    .from(schema.characters)
    .where(eq(schema.characters.userId, userId));

  const charIds = userChars.map((c) => c.id);
  let cloudScreenshots = 0;

  if (charIds.length > 0) {
    const [shotCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.screenshots)
      .where(inArray(schema.screenshots.characterId, charIds));
    cloudScreenshots = shotCount?.count ?? 0;
  }

  const paidOrders = await db
    .select({ characterId: schema.keepsakeOrders.characterId })
    .from(schema.keepsakeOrders)
    .where(
      and(
        eq(schema.keepsakeOrders.userId, userId),
        eq(schema.keepsakeOrders.status, "paid"),
      ),
    );

  return evaluateEntitlements({
    planTier: profile?.planTier,
    subscriptionStatus: profile?.subscriptionStatus,
    currentPeriodEnd: profile?.subscriptionCurrentPeriodEnd,
    activeCharacters: charIds.length,
    cloudScreenshots,
    paidKeepsakeCharacterIds: paidOrders.map((o) => o.characterId),
  });
}

export async function hasPaidKeepsakeForCharacter(
  userId: string,
  characterId: string,
): Promise<boolean> {
  const db = getDb();
  const [order] = await db
    .select({ id: schema.keepsakeOrders.id })
    .from(schema.keepsakeOrders)
    .where(
      and(
        eq(schema.keepsakeOrders.userId, userId),
        eq(schema.keepsakeOrders.characterId, characterId),
        eq(schema.keepsakeOrders.status, "paid"),
      ),
    )
    .limit(1);

  return Boolean(order);
}
