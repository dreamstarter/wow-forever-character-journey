import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { extractBearerSyncToken, hashSyncToken } from "./sync-tokens";

export class UnauthorizedError extends Error {
  readonly status = 401;

  constructor(message = "Authentication required.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export interface ResolvedUser {
  userId: string;
  email?: string;
  displayName?: string;
  authMethod: "session" | "sync_token";
  tokenId?: string;
}

function extractClaimDisplayName(claims: Record<string, unknown>): string | undefined {
  const meta =
    claims.user_metadata && typeof claims.user_metadata === "object"
      ? (claims.user_metadata as Record<string, unknown>)
      : null;
  if (!meta) return undefined;
  for (const key of ["bnet_battletag", "display_name", "full_name", "name"]) {
    const raw = meta[key];
    if (typeof raw === "string" && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return undefined;
}

/**
 * Resolves the signed-in Supabase user via `supabase.auth.getClaims()`.
 * Returns null for anonymous visitors without throwing.
 */
export async function getOptionalSessionUser(): Promise<ResolvedUser | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) {
    return null;
  }

  const email = typeof data.claims.email === "string" ? data.claims.email : undefined;
  const displayName = extractClaimDisplayName(data.claims as Record<string, unknown>);
  return {
    userId: String(data.claims.sub),
    email,
    ...(displayName ? { displayName } : {}),
    authMethod: "session",
  };
}

/**
 * Requires an active Supabase user session (cookie-based).
 */
export async function requireSessionUser(): Promise<ResolvedUser> {
  const user = await getOptionalSessionUser();
  if (!user) {
    throw new UnauthorizedError("Please sign in to continue.");
  }
  return user;
}

/**
 * Authenticates sync requests using either a revocable `Bearer hat_sync_...` token
 * or a Supabase session cookie.
 */
export async function requireSyncAuth(request: Request): Promise<ResolvedUser> {
  const bearerToken = extractBearerSyncToken(request.headers.get("authorization"));

  if (bearerToken) {
    const tokenHash = hashSyncToken(bearerToken);
    const db = getDb();

    const [tokenRow] = await db
      .select({
        id: schema.syncTokens.id,
        userId: schema.syncTokens.userId,
      })
      .from(schema.syncTokens)
      .where(and(eq(schema.syncTokens.tokenHash, tokenHash), isNull(schema.syncTokens.revokedAt)))
      .limit(1);

    if (!tokenRow) {
      throw new UnauthorizedError("Invalid or revoked Personal Sync Token.");
    }

    await db
      .update(schema.syncTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(schema.syncTokens.id, tokenRow.id));

    return {
      userId: tokenRow.userId,
      authMethod: "sync_token",
      tokenId: tokenRow.id,
    };
  }

  return requireSessionUser();
}

/**
 * Idempotently guarantees a `profiles` row exists for the authenticated `auth.users.id`.
 */
export async function ensureProfileExists(
  db: ReturnType<typeof getDb>,
  userId: string,
  displayName?: string,
): Promise<void> {
  await db
    .insert(schema.profiles)
    .values({
      id: userId,
      displayName: displayName ?? null,
    })
    .onConflictDoNothing({ target: schema.profiles.id });
}
