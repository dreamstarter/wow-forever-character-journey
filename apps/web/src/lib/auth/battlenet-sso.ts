import { and, eq, isNull, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";
import type { BattleNetUserInfo } from "@/lib/battlenet/client";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export interface BattleNetSsoProfileRecord {
  id: string;
  displayName: string | null;
  bnetAccountId: string | null;
  bnetBattletag: string | null;
}

export interface BattleNetSsoStore {
  findProfileByBnetAccountId(bnetAccountId: string): Promise<BattleNetSsoProfileRecord | null>;
  findProfileByBattletagWithoutAccountId(
    battletag: string,
  ): Promise<BattleNetSsoProfileRecord | null>;
  upsertProfileBnetLink(input: {
    userId: string;
    displayName: string;
    bnetAccountId: string;
    bnetBattletag?: string;
    bnetTokenEncrypted: string;
  }): Promise<void>;
}

export interface BattleNetSsoAuthAdmin {
  getUserById(userId: string): Promise<{ email: string | null }>;
  createUser(input: {
    email: string;
    emailConfirm: boolean;
    appMetadata: Record<string, unknown>;
    userMetadata: Record<string, unknown>;
  }): Promise<{ id: string; email: string }>;
  generateMagicLinkToken(email: string): Promise<string>;
}

export interface BattleNetSsoSessionClient {
  verifyMagicLinkToken(tokenHash: string): Promise<void>;
}

export interface BattleNetSsoSignInResult {
  userId: string;
  isNewUser: boolean;
  linkedExistingAccount: boolean;
  bnetAccountId: string;
  battletag?: string;
}

export function extractBnetAccountId(userInfo: BattleNetUserInfo): string {
  const raw = userInfo.sub ?? userInfo.id;
  if (raw === undefined || raw === null) {
    throw new Error("bnet_missing_identity");
  }
  const normalized = String(raw).trim();
  if (!normalized) {
    throw new Error("bnet_missing_identity");
  }
  return normalized;
}

export function extractBnetBattletag(userInfo: BattleNetUserInfo): string | undefined {
  if (typeof userInfo.battletag !== "string") {
    return undefined;
  }
  const trimmed = userInfo.battletag.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function buildSyntheticBattleNetEmail(bnetAccountId: string): string {
  const safeId = bnetAccountId.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `bnet-${safeId}@users.hearthandtrail.app`;
}

export function createDrizzleBattleNetSsoStore(
  db: PostgresJsDatabase<typeof schema>,
): BattleNetSsoStore {
  return {
    async findProfileByBnetAccountId(bnetAccountId) {
      const [row] = await db
        .select({
          id: schema.profiles.id,
          displayName: schema.profiles.displayName,
          bnetAccountId: schema.profiles.bnetAccountId,
          bnetBattletag: schema.profiles.bnetBattletag,
        })
        .from(schema.profiles)
        .where(eq(schema.profiles.bnetAccountId, bnetAccountId))
        .limit(1);
      return row ?? null;
    },

    async findProfileByBattletagWithoutAccountId(battletag) {
      const normalizedTag = battletag.trim().toLowerCase();
      const [row] = await db
        .select({
          id: schema.profiles.id,
          displayName: schema.profiles.displayName,
          bnetAccountId: schema.profiles.bnetAccountId,
          bnetBattletag: schema.profiles.bnetBattletag,
        })
        .from(schema.profiles)
        .where(
          and(
            isNull(schema.profiles.bnetAccountId),
            sql`lower(${schema.profiles.bnetBattletag}) = ${normalizedTag}`,
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async upsertProfileBnetLink(input) {
      await db
        .insert(schema.profiles)
        .values({
          id: input.userId,
          displayName: input.displayName,
          bnetAccountId: input.bnetAccountId,
          bnetBattletag: input.bnetBattletag ?? null,
          bnetTokenEncrypted: input.bnetTokenEncrypted,
        })
        .onConflictDoUpdate({
          target: schema.profiles.id,
          set: {
            bnetAccountId: input.bnetAccountId,
            bnetTokenEncrypted: input.bnetTokenEncrypted,
            ...(input.bnetBattletag ? { bnetBattletag: input.bnetBattletag } : {}),
            ...(input.displayName
              ? {
                  displayName: sql`COALESCE(NULLIF(${schema.profiles.displayName}, ''), ${input.displayName})`,
                }
              : {}),
          },
        });
    },
  };
}

export function createSupabaseBattleNetSsoAdapters(): {
  authAdmin: BattleNetSsoAuthAdmin;
  getSessionClient: () => Promise<BattleNetSsoSessionClient>;
} {
  const adminClient = createAdminSupabaseClient();

  const authAdmin: BattleNetSsoAuthAdmin = {
    async getUserById(userId) {
      const { data, error } = await adminClient.auth.admin.getUserById(userId);
      if (error || !data.user) {
        throw new Error(error?.message ?? "Failed to look up existing Supabase Auth user.");
      }
      return { email: data.user.email ?? null };
    },

    async createUser(input) {
      const { data, error } = await adminClient.auth.admin.createUser({
        email: input.email,
        email_confirm: input.emailConfirm,
        app_metadata: input.appMetadata,
        user_metadata: input.userMetadata,
      });
      if (error || !data.user || !data.user.email) {
        throw new Error(error?.message ?? "Failed to create Battle.net user account.");
      }
      return { id: data.user.id, email: data.user.email };
    },

    async generateMagicLinkToken(email) {
      const { data, error } = await adminClient.auth.admin.generateLink({
        type: "magiclink",
        email,
      });
      const hashedToken = data?.properties?.hashed_token;
      if (error || !hashedToken) {
        throw new Error(error?.message ?? "Failed to mint Supabase session token.");
      }
      return hashedToken;
    },
  };

  return {
    authAdmin,
    async getSessionClient() {
      const serverClient = await createServerSupabaseClient();
      return {
        async verifyMagicLinkToken(tokenHash) {
          const { error } = await serverClient.auth.verifyOtp({
            token_hash: tokenHash,
            type: "magiclink",
          });
          if (error) {
            throw new Error(error.message || "Failed to establish Battle.net session cookies.");
          }
        },
      };
    },
  };
}

/**
 * Resolves or provisions a Supabase user from Battle.net `/userinfo`, links their
 * immutable Battle.net account ID + encrypted token onto `public.profiles`, and mints
 * a standard `@supabase/ssr` cookie session via server-side `generateLink` + `verifyOtp`.
 */
export async function completeBattleNetSsoSignIn({
  store,
  authAdmin,
  sessionClient,
  userInfo,
  encryptedToken,
}: {
  store: BattleNetSsoStore;
  authAdmin: BattleNetSsoAuthAdmin;
  sessionClient: BattleNetSsoSessionClient;
  userInfo: BattleNetUserInfo;
  encryptedToken: string;
}): Promise<BattleNetSsoSignInResult> {
  const bnetAccountId = extractBnetAccountId(userInfo);
  const battletag = extractBnetBattletag(userInfo);
  const fallbackDisplayName = battletag ?? `BattleNet-${bnetAccountId}`;

  let profile = await store.findProfileByBnetAccountId(bnetAccountId);
  let linkedExistingAccount = false;

  if (!profile && battletag) {
    profile = await store.findProfileByBattletagWithoutAccountId(battletag);
    if (profile) {
      linkedExistingAccount = true;
    }
  }

  let userId: string;
  let email: string;
  let isNewUser = false;

  if (profile) {
    const authUser = await authAdmin.getUserById(profile.id);
    if (!authUser.email) {
      throw new Error("Existing account is missing an email identifier for session minting.");
    }
    userId = profile.id;
    email = authUser.email;
  } else {
    isNewUser = true;
    const syntheticEmail = buildSyntheticBattleNetEmail(bnetAccountId);
    const created = await authAdmin.createUser({
      email: syntheticEmail,
      emailConfirm: true,
      appMetadata: {
        auth_provider: "battlenet",
        bnet_account_id: bnetAccountId,
      },
      userMetadata: {
        display_name: fallbackDisplayName,
        ...(battletag ? { bnet_battletag: battletag } : {}),
      },
    });
    userId = created.id;
    email = created.email;
  }

  await store.upsertProfileBnetLink({
    userId,
    displayName: profile?.displayName ?? fallbackDisplayName,
    bnetAccountId,
    bnetBattletag: battletag,
    bnetTokenEncrypted: encryptedToken,
  });

  const tokenHash = await authAdmin.generateMagicLinkToken(email);
  await sessionClient.verifyMagicLinkToken(tokenHash);

  return {
    userId,
    isNewUser,
    linkedExistingAccount,
    bnetAccountId,
    battletag,
  };
}
