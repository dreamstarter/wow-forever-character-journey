import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashSyncToken } from "./sync-tokens";

const { mockSelectLimit, mockSelectWhere, mockUpdateWhere, mockUpdateSet, mockGetClaims } =
  vi.hoisted(() => ({
    mockSelectLimit: vi.fn(),
    mockSelectWhere: vi.fn(),
    mockUpdateWhere: vi.fn(),
    mockUpdateSet: vi.fn(),
    mockGetClaims: vi.fn(),
  }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: () => ({
      select: () => ({
        from: () => ({
          where: (...args: unknown[]) => {
            mockSelectWhere(...args);
            return { limit: mockSelectLimit };
          },
        }),
      }),
      update: () => ({
        set: (values: unknown) => {
          mockUpdateSet(values);
          return { where: mockUpdateWhere };
        },
      }),
    }),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: {
      getClaims: mockGetClaims,
    },
  })),
}));

import { requireSyncAuth, UnauthorizedError } from "./resolve-request-user";

describe("requireSyncAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateWhere.mockResolvedValue(undefined);
  });

  it("accepts an active Bearer hat_sync_ token, updates lastUsedAt, and returns sync_token auth", async () => {
    const rawToken = "hat_sync_0123456789abcdef0123456789abcdef";
    mockSelectLimit.mockResolvedValueOnce([
      { id: "tok-uuid-1", userId: "user-uuid-1" },
    ]);

    const request = new Request("https://hearthandtrail.test/api/sync/events", {
      headers: { Authorization: `Bearer ${rawToken}` },
    });

    const user = await requireSyncAuth(request);

    expect(user).toEqual({
      userId: "user-uuid-1",
      authMethod: "sync_token",
      tokenId: "tok-uuid-1",
    });
    expect(mockSelectWhere).toHaveBeenCalledTimes(1);
    expect(mockUpdateSet).toHaveBeenCalledWith({
      lastUsedAt: expect.any(Date),
    });
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);
    expect(mockGetClaims).not.toHaveBeenCalled();
    expect(hashSyncToken(rawToken)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects unknown or revoked Bearer hat_sync_ tokens with UnauthorizedError (401)", async () => {
    mockSelectLimit.mockResolvedValueOnce([]);

    const request = new Request("https://hearthandtrail.test/api/sync/events", {
      headers: { Authorization: "Bearer hat_sync_revoked_token" },
    });

    const err = await requireSyncAuth(request).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnauthorizedError);
    expect((err as UnauthorizedError).status).toBe(401);
    expect(mockUpdateSet).not.toHaveBeenCalled();
    expect(mockGetClaims).not.toHaveBeenCalled();
  });

  it("falls back to supabase.auth.getClaims() when no Bearer token is provided", async () => {
    mockGetClaims.mockResolvedValueOnce({
      data: {
        claims: {
          sub: "session-user-1",
          email: "aldric@stormwind.gg",
        },
      },
      error: null,
    });

    const sessionUser = await requireSyncAuth(
      new Request("https://hearthandtrail.test/api/sync/events"),
    );

    expect(sessionUser).toEqual({
      userId: "session-user-1",
      email: "aldric@stormwind.gg",
      authMethod: "session",
    });
    expect(mockSelectLimit).not.toHaveBeenCalled();

    mockGetClaims.mockResolvedValueOnce({
      data: null,
      error: new Error("No session"),
    });

    const err = await requireSyncAuth(
      new Request("https://hearthandtrail.test/api/sync/events"),
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnauthorizedError);
    expect((err as UnauthorizedError).status).toBe(401);
  });
});
