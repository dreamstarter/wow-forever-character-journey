import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireSessionUser,
  mockEnsureProfileExists,
  mockSelectLimit,
  mockSelectWhereCount,
  mockInsertReturning,
  mockUpdateWhere,
} = vi.hoisted(() => ({
  mockRequireSessionUser: vi.fn(),
  mockEnsureProfileExists: vi.fn(),
  mockSelectLimit: vi.fn(),
  mockSelectWhereCount: vi.fn(),
  mockInsertReturning: vi.fn(),
  mockUpdateWhere: vi.fn(),
}));

vi.mock("@/lib/auth/resolve-request-user", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/auth/resolve-request-user")>();
  return {
    ...actual,
    requireSessionUser: mockRequireSessionUser,
    ensureProfileExists: mockEnsureProfileExists,
  };
});

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  let selectCall = 0;
  return {
    ...actual,
    getDb: () => ({
      select: () => ({
        from: () => ({
          where: () => {
            selectCall += 1;
            if (selectCall % 2 === 1) {
              return { limit: mockSelectLimit };
            }
            return mockSelectWhereCount();
          },
        }),
      }),
      insert: () => ({
        values: () => ({
          onConflictDoNothing: () => ({
            returning: mockInsertReturning,
          }),
        }),
      }),
      update: () => ({
        set: () => ({
          where: mockUpdateWhere,
        }),
      }),
    }),
  };
});

import { UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { POST } from "./route";

const CHAR_UUID = "11111111-1111-4111-8111-111111111111";

describe("POST /api/leaderboards/report", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({
      userId: "user-2",
      displayName: "Reviewer",
      authMethod: "session",
    });
    mockEnsureProfileExists.mockResolvedValue(undefined);
    mockUpdateWhere.mockResolvedValue(undefined);
  });

  it("rejects unauthenticated requests with 401", async () => {
    mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());
    const res = await POST(
      new Request("http://localhost/api/leaderboards/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterId: CHAR_UUID, reason: "impossible_pace" }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("records report and auto-flags character once report threshold reaches 3", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      { id: CHAR_UUID, isPublic: true, leaderboardOptIn: true },
    ]);
    mockInsertReturning.mockResolvedValueOnce([{ id: "rep-1" }]);
    mockSelectWhereCount.mockResolvedValueOnce([{ count: 3 }]);

    const res = await POST(
      new Request("http://localhost/api/leaderboards/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterId: CHAR_UUID,
          reason: "impossible_pace",
          details: "Level 60 reported at 3 hours.",
        }),
      }),
    );

    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      reported: boolean;
      totalReports: number;
      autoFlagged: boolean;
    };
    expect(body).toEqual({ reported: true, totalReports: 3, autoFlagged: true });
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);
  });
});
