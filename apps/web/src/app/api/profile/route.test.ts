import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireSessionUser,
  mockEnsureProfileExists,
  mockSelectLimit,
  mockUpdateReturning,
} = vi.hoisted(() => ({
  mockRequireSessionUser: vi.fn(),
  mockEnsureProfileExists: vi.fn(),
  mockSelectLimit: vi.fn(),
  mockUpdateReturning: vi.fn(),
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
  return {
    ...actual,
    getDb: () => ({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: mockSelectLimit,
          }),
        }),
      }),
      update: () => ({
        set: () => ({
          where: () => ({
            returning: mockUpdateReturning,
          }),
        }),
      }),
    }),
  };
});

import { UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { GET, PATCH } from "./route";

describe("/api/profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({
      userId: "user-1",
      displayName: "Dreamstarter",
      authMethod: "session",
    });
    mockEnsureProfileExists.mockResolvedValue(undefined);
  });

  it("rejects unauthenticated requests with 401", async () => {
    mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("validates reserved handles and updates public roster handle on PATCH", async () => {
    mockSelectLimit.mockResolvedValue([
      { publicHandle: null, publicRosterEnabled: false },
    ]);

    const reserved = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicHandle: "leaderboards",
          publicRosterEnabled: true,
        }),
      }),
    );
    expect(reserved.status).toBe(400);

    mockUpdateReturning.mockResolvedValueOnce([
      {
        displayName: "Dreamstarter",
        publicHandle: "dreamstarter",
        publicRosterEnabled: true,
        publicBio: "Mainline Forever Paladin & HC Adventurer",
        bnetBattletag: "Dreamstarter#1443",
      },
    ]);

    const okRes = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicHandle: "Dreamstarter",
          publicRosterEnabled: true,
          publicBio: "Mainline Forever Paladin & HC Adventurer",
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as {
      profile: { publicHandle: string; publicRosterEnabled: boolean };
    };
    expect(body.profile.publicHandle).toBe("dreamstarter");
    expect(body.profile.publicRosterEnabled).toBe(true);
  });

  it("returns 409 when public handle collides", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      { publicHandle: null, publicRosterEnabled: false },
    ]);
    mockUpdateReturning.mockRejectedValueOnce(
      Object.assign(new Error("duplicate"), { code: "23505" }),
    );

    const conflict = await PATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicHandle: "taken-handle", publicRosterEnabled: true }),
      }),
    );
    expect(conflict.status).toBe(409);
  });
});
