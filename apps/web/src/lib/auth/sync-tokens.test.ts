import { describe, expect, it } from "vitest";
import {
  extractBearerSyncToken,
  generateSyncToken,
  hashSyncToken,
  SYNC_TOKEN_PREFIX,
} from "./sync-tokens";

describe("sync-tokens", () => {
  it("generates tokens with hat_sync_ prefix and matching sha256 hash", () => {
    const generated = generateSyncToken();
    expect(generated.rawToken.startsWith(SYNC_TOKEN_PREFIX)).toBe(true);
    expect(generated.rawToken.length).toBe(SYNC_TOKEN_PREFIX.length + 64);
    expect(generated.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashSyncToken(generated.rawToken)).toBe(generated.tokenHash);
  });

  it("produces distinct tokens on subsequent calls", () => {
    const first = generateSyncToken();
    const second = generateSyncToken();
    expect(first.rawToken).not.toBe(second.rawToken);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });

  it("extracts valid Bearer hat_sync_ tokens and ignores others", () => {
    const token = "hat_sync_0123456789abcdef";
    expect(extractBearerSyncToken(`Bearer ${token}`)).toBe(token);
    expect(extractBearerSyncToken(`  bearer   ${token}  `)).toBe(token);
    expect(extractBearerSyncToken("Bearer jwt_something_else")).toBeNull();
    expect(extractBearerSyncToken("Bearer hat_sync_")).toBeNull();
    expect(extractBearerSyncToken("Basic abc123")).toBeNull();
    expect(extractBearerSyncToken(null)).toBeNull();
  });
});
