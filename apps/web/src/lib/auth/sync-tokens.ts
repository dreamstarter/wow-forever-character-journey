import { createHash, randomBytes } from "node:crypto";

export const SYNC_TOKEN_PREFIX = "hat_sync_";

export interface GeneratedSyncToken {
  rawToken: string;
  tokenHash: string;
}

/**
 * Computes a deterministic SHA-256 hex digest for a Personal Sync Token.
 */
export function hashSyncToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Generates a new revocable Personal Sync Token (`hat_sync_...`) and its SHA-256 hash.
 */
export function generateSyncToken(): GeneratedSyncToken {
  const rawToken = `${SYNC_TOKEN_PREFIX}${randomBytes(32).toString("hex")}`;
  return {
    rawToken,
    tokenHash: hashSyncToken(rawToken),
  };
}

/**
 * Extracts a `hat_sync_...` Bearer token from an Authorization header, or returns null.
 */
export function extractBearerSyncToken(authHeader: string | null | undefined): string | null {
  if (!authHeader) {
    return null;
  }

  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith("bearer ")) {
    return null;
  }

  const token = trimmed.slice(7).trim();
  if (!token.startsWith(SYNC_TOKEN_PREFIX) || token.length <= SYNC_TOKEN_PREFIX.length) {
    return null;
  }

  return token;
}
