import { and, eq, sql } from "drizzle-orm";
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

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trialing"]);

function isSubscriptionPeriodActive(
  status: string | null | undefined,
  currentPeriodEnd: Date | null | undefined,
): boolean {
  const normalizedStatus = status ?? null;
  const statusOk = normalizedStatus === null || ACTIVE_SUBSCRIPTION_STATUSES.has(normalizedStatus);
  const notExpired =
    !currentPeriodEnd || currentPeriodEnd.getTime() > Date.now() - 24 * 3600 * 1000;
  return statusOk && notExpired;
}

export function isGuildMuseumSubscriptionActive(row: {
  planTier: string | null | undefined;
  subscriptionStatus: string | null | undefined;
  subscriptionCurrentPeriodEnd: Date | null | undefined;
}): boolean {
  return (
    row.planTier === "guild_museum" &&
    isSubscriptionPeriodActive(row.subscriptionStatus, row.subscriptionCurrentPeriodEnd)
  );
}

/**
 * Pure helper evaluating Free vs Solo Pro tier entitlements from DB state.
 */
export function evaluateEntitlements(input: EntitlementEvaluationInput): UserEntitlements {
  const status = input.subscriptionStatus ?? null;
  const isSoloPro =
    input.planTier === "solo_pro" && isSubscriptionPeriodActive(status, input.currentPeriodEnd);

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

  const [profileRows, userChars, shotCountRows, paidOrders] = await Promise.all([
    db
      .select({
        planTier: schema.profiles.planTier,
        subscriptionStatus: schema.profiles.subscriptionStatus,
        subscriptionCurrentPeriodEnd: schema.profiles.subscriptionCurrentPeriodEnd,
      })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, userId))
      .limit(1),
    db
      .select({ id: schema.characters.id })
      .from(schema.characters)
      .where(eq(schema.characters.userId, userId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.screenshots)
      .innerJoin(schema.characters, eq(schema.screenshots.characterId, schema.characters.id))
      .where(eq(schema.characters.userId, userId)),
    db
      .select({ characterId: schema.keepsakeOrders.characterId })
      .from(schema.keepsakeOrders)
      .where(
        and(
          eq(schema.keepsakeOrders.userId, userId),
          eq(schema.keepsakeOrders.status, "paid"),
        ),
      ),
  ]);

  const profile = profileRows[0];
  const cloudScreenshots = shotCountRows[0]?.count ?? 0;

  return evaluateEntitlements({
    planTier: profile?.planTier,
    subscriptionStatus: profile?.subscriptionStatus,
    currentPeriodEnd: profile?.subscriptionCurrentPeriodEnd,
    activeCharacters: userChars.length,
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
