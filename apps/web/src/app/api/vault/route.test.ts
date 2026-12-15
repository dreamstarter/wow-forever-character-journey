import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError } from "@/lib/auth/resolve-request-user";

const { mockRequireSessionUser, mockLoadAccountVault } = vi.hoisted(() => ({
  mockRequireSessionUser: vi.fn(),
  mockLoadAccountVault: vi.fn(),
}));

vi.mock("@/lib/auth/resolve-request-user", () => ({
  UnauthorizedError: class extends Error {
    readonly status = 401;
  },
  requireSessionUser: mockRequireSessionUser,
}));

vi.mock("@/lib/vault/load-vault", () => ({
  loadAccountVault: mockLoadAccountVault,
}));

import { GET } from "./route";

describe("GET /api/vault", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unauthenticated requests with 401 without calling loadAccountVault", async () => {
    mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError("Please sign in."));

    const res = await GET();
    expect(res.status).toBe(401);
    expect(mockLoadAccountVault).not.toHaveBeenCalled();
  });

  it("returns owner-only vault payload with private no-store cache headers", async () => {
    mockRequireSessionUser.mockResolvedValueOnce({
      userId: "owner-123",
      authMethod: "session",
    });
    mockLoadAccountVault.mockResolvedValueOnce({
      generatedAt: "2026-12-15T18:00:00.000Z",
      totals: {
        characterCount: 1,
        vaultSyncedCount: 1,
        totalGoldCopper: 560000,
        totalTrackedItems: 12,
        bagsTotalSlots: 64,
        bagsFreeSlots: 42,
        bankTotalSlots: 24,
        bankFreeSlots: 10,
        activeLockoutsCount: 1,
        maxMountsCount: 2,
        maxPetsCount: 4,
      },
      characters: [],
      staticItems: {},
    });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mockLoadAccountVault).toHaveBeenCalledWith("owner-123");
    const body = (await res.json()) as { totals: { characterCount: number } };
    expect(body.totals.characterCount).toBe(1);
  });
});
