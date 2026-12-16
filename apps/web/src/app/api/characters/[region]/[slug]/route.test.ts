import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireSessionUser,
  mockUpdateReturning,
  mockSelectLimit,
  mockSelectWhere,
  mockDeleteWhere,
  mockStorageRemove,
} = vi.hoisted(() => ({
  mockRequireSessionUser: vi.fn(),
  mockUpdateReturning: vi.fn(),
  mockSelectLimit: vi.fn(),
  mockSelectWhere: vi.fn(),
  mockDeleteWhere: vi.fn(),
  mockStorageRemove: vi.fn(),
}));

vi.mock("@/lib/auth/resolve-request-user", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/auth/resolve-request-user")>();
  return {
    ...actual,
    requireSessionUser: mockRequireSessionUser,
  };
});

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return {
    ...actual,
    getDb: () => ({
      update: () => ({
        set: () => ({
          where: () => ({
            returning: mockUpdateReturning,
          }),
        }),
      }),
      select: () => ({
        from: () => ({
          where: (...args: unknown[]) => {
            mockSelectWhere(...args);
            const result = mockSelectWhere.mock.results.length === 1
              ? { limit: mockSelectLimit }
              : mockSelectLimit();
            return result;
          },
        }),
      }),
      delete: () => ({
        where: mockDeleteWhere,
      }),
    }),
  };
});

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    storage: {
      from: () => ({
        remove: mockStorageRemove,
      }),
    },
  }),
}));

import { UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { DELETE, PATCH } from "./route";

function makeContext(region: string, slug: string) {
  return { params: Promise.resolve({ region, slug }) };
}

describe("PATCH /api/characters/[region]/[slug]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({
      userId: "user-1",
      authMethod: "session",
    });
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());

    const res = await PATCH(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "PATCH",
        body: JSON.stringify({ isPublic: true }),
      }),
      makeContext("us", "aldric-stormwind"),
    );

    expect(res.status).toBe(401);
  });

  it("returns 400 for invalid region or empty body", async () => {
    const badRegion = await PATCH(
      new Request("https://app.test/api/characters/cn/aldric-stormwind", {
        method: "PATCH",
        body: JSON.stringify({ isPublic: true }),
      }),
      makeContext("cn", "aldric-stormwind"),
    );
    expect(badRegion.status).toBe(400);

    const emptyBody = await PATCH(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "PATCH",
        body: JSON.stringify({}),
      }),
      makeContext("us", "aldric-stormwind"),
    );
    expect(emptyBody.status).toBe(400);
  });

  it("returns 404 when character is not owned by the caller", async () => {
    mockUpdateReturning.mockResolvedValueOnce([]);

    const res = await PATCH(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "PATCH",
        body: JSON.stringify({ isPublic: true }),
      }),
      makeContext("us", "aldric-stormwind"),
    );

    expect(res.status).toBe(404);
  });

  it("returns 409 on Postgres 23505 canonical public slug conflict", async () => {
    mockUpdateReturning.mockRejectedValueOnce(
      Object.assign(new Error("duplicate key"), { code: "23505" }),
    );

    const res = await PATCH(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "PATCH",
        body: JSON.stringify({ isPublic: true }),
      }),
      makeContext("us", "aldric-stormwind"),
    );

    expect(res.status).toBe(409);
  });

  it("returns 200 when owner updates isPublic and fallenEpitaph", async () => {
    mockUpdateReturning.mockResolvedValueOnce([
      {
        id: "char-1",
        region: "us",
        slug: "aldric-stormwind",
        shareId: "share-1",
        isPublic: true,
        bnetVerifiedOwner: true,
        fallenEpitaph: "Remembered in Westfall.",
      },
    ]);

    const res = await PATCH(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "PATCH",
        body: JSON.stringify({
          isPublic: true,
          fallenEpitaph: "Remembered in Westfall.",
        }),
      }),
      makeContext("us", "aldric-stormwind"),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      character: { isPublic: boolean; fallenEpitaph: string | null };
      sharePath: string;
    };
    expect(body.character.isPublic).toBe(true);
    expect(body.character.fallenEpitaph).toBe("Remembered in Westfall.");
    expect(body.sharePath).toBe("/c/us/aldric-stormwind");
  });

  it("blocks leaderboardOptIn on unverified characters and clears discovery flags on leaveGuild", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      { id: "char-1", isPublic: true, bnetVerifiedOwner: false },
    ]);

    const rejected = await PATCH(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "PATCH",
        body: JSON.stringify({ leaderboardOptIn: true }),
      }),
      makeContext("us", "aldric-stormwind"),
    );
    expect(rejected.status).toBe(400);

    mockUpdateReturning.mockResolvedValueOnce([
      {
        id: "char-1",
        region: "us",
        slug: "aldric-stormwind",
        shareId: "share-1",
        isPublic: true,
        allowDirectoryListing: true,
        guildOptIn: false,
        leaderboardOptIn: false,
        guildName: null,
        guildSlug: null,
        guildRank: null,
        bnetVerifiedOwner: true,
        fallenEpitaph: null,
      },
    ]);

    const left = await PATCH(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "PATCH",
        body: JSON.stringify({ leaveGuild: true }),
      }),
      makeContext("us", "aldric-stormwind"),
    );
    expect(left.status).toBe(200);
    const body = (await left.json()) as {
      character: { guildOptIn: boolean; guildName: string | null };
    };
    expect(body.character.guildOptIn).toBe(false);
    expect(body.character.guildName).toBeNull();
  });
});

describe("DELETE /api/characters/[region]/[slug]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({
      userId: "user-1",
      authMethod: "session",
    });
    mockDeleteWhere.mockResolvedValue(undefined);
    mockStorageRemove.mockResolvedValue({ data: null, error: null });
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());

    const res = await DELETE(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "DELETE",
      }),
      makeContext("us", "aldric-stormwind"),
    );

    expect(res.status).toBe(401);
  });

  it("returns 404 when character is not owned", async () => {
    mockSelectLimit.mockResolvedValueOnce([]);

    const res = await DELETE(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "DELETE",
      }),
      makeContext("us", "aldric-stormwind"),
    );

    expect(res.status).toBe(404);
    expect(mockDeleteWhere).not.toHaveBeenCalled();
  });

  it("deletes owned character and removes screenshot storage paths", async () => {
    // 1st select: owned character -> .limit(1)
    mockSelectLimit.mockResolvedValueOnce([{ id: "char-1" }]);
    // 2nd select: screenshots -> awaited directly from .where(...)
    mockSelectLimit.mockResolvedValueOnce([
      { storagePath: "user-1/char-1/hash1.webp" },
      { storagePath: "user-1/char-1/hash2.webp" },
    ]);

    const res = await DELETE(
      new Request("https://app.test/api/characters/us/aldric-stormwind", {
        method: "DELETE",
      }),
      makeContext("us", "aldric-stormwind"),
    );

    expect(res.status).toBe(200);
    expect(mockStorageRemove).toHaveBeenCalledWith([
      "user-1/char-1/hash1.webp",
      "user-1/char-1/hash2.webp",
    ]);
    expect(mockDeleteWhere).toHaveBeenCalledTimes(1);
    const body = (await res.json()) as { deleted: boolean; id: string };
    expect(body).toMatchObject({ deleted: true, id: "char-1" });
  });
});
