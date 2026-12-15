import { describe, expect, it } from "vitest";
import { shouldSkipSessionRefresh } from "./middleware";

describe("shouldSkipSessionRefresh", () => {
  it("skips health checks, downloads, and Bearer hat_sync_ API calls", () => {
    expect(shouldSkipSessionRefresh("/api/health", null, ["sb-auth-token"])).toBe(true);
    expect(shouldSkipSessionRefresh("/downloads/HearthAndTrail.zip", null, ["sb-auth-token"])).toBe(
      true,
    );
    expect(
      shouldSkipSessionRefresh(
        "/api/sync/events",
        "Bearer hat_sync_secret_token",
        ["sb-auth-token"],
      ),
    ).toBe(true);
    expect(shouldSkipSessionRefresh("/api/compare", null, [])).toBe(true);
  });

  it("refreshes sessions on page routes or cookie-backed API calls", () => {
    expect(shouldSkipSessionRefresh("/settings", null, ["sb-xyz-auth-token"])).toBe(false);
    expect(shouldSkipSessionRefresh("/api/tokens", null, ["sb-xyz-auth-token"])).toBe(false);
    expect(shouldSkipSessionRefresh("/sync", null, [])).toBe(false);
  });
});
