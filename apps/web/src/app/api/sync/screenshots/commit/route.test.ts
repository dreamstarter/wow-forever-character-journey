import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireSyncAuth,
  mockSelectLimit,
  mockInsertReturning,
  mockUpdateSet,
  mockUpdateWhere,
} = vi.hoisted(() => ({
  mockRequireSyncAuth: vi.fn(),
  mockSelectLimit: vi.fn(),
  mockInsertReturning: vi.fn(),
  mockUpdateSet: vi.fn(),
  mockUpdateWhere: vi.fn(),
}));

vi.mock("@/lib/auth/resolve-request-user", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/auth/resolve-request-user")>();
  return {
    ...actual,
    requireSyncAuth: mockRequireSyncAuth,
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
      insert: () => ({
        values: () => ({
          onConflictDoUpdate: () => ({
            returning: mockInsertReturning,
          }),
        }),
      }),
      update: () => ({
        set: (values: unknown) => {
          mockUpdateSet(values);
          return {
            where: mockUpdateWhere,
          };
        },
      }),
    }),
  };
});

import { UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { POST } from "./route";

const USER_ID = "user-1";
const CHAR_ID = "11111111-1111-4111-8111-111111111111";
const SYNC_RUN_ID = "33333333-3333-4333-8333-333333333333";

describe("POST /api/sync/screenshots/commit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSyncAuth.mockResolvedValue({
      userId: USER_ID,
      authMethod: "session",
    });
    mockUpdateWhere.mockResolvedValue(undefined);
  });

  it("returns 401 when requireSyncAuth throws UnauthorizedError", async () => {
    mockRequireSyncAuth.mockRejectedValueOnce(new UnauthorizedError());

    const res = await POST(
      new Request("https://app.test/api/sync/screenshots/commit", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    );

    expect(res.status).toBe(401);
  });

  it("returns 403 when storagePath contains '..' or does not match userId/characterId prefix", async () => {
    const traversal = await POST(
      new Request("https://app.test/api/sync/screenshots/commit", {
        method: "POST",
        body: JSON.stringify({
          characterId: CHAR_ID,
          storagePath: `${USER_ID}/${CHAR_ID}/../other/shot.webp`,
          originalFilename: "WoWScrnShot_121426_194120.jpg",
          capturedAt: "2026-12-14T19:41:20.000Z",
        }),
      }),
    );
    expect(traversal.status).toBe(403);

    const wrongPrefix = await POST(
      new Request("https://app.test/api/sync/screenshots/commit", {
        method: "POST",
        body: JSON.stringify({
          characterId: CHAR_ID,
          storagePath: `other-user/${CHAR_ID}/shot.webp`,
          originalFilename: "WoWScrnShot_121426_194120.jpg",
          capturedAt: "2026-12-14T19:41:20.000Z",
        }),
      }),
    );
    expect(wrongPrefix.status).toBe(403);
    expect(mockSelectLimit).not.toHaveBeenCalled();
  });

  it("returns 404 when target character is not owned by the authenticated user", async () => {
    mockSelectLimit.mockResolvedValueOnce([]);

    const res = await POST(
      new Request("https://app.test/api/sync/screenshots/commit", {
        method: "POST",
        body: JSON.stringify({
          characterId: CHAR_ID,
          storagePath: `${USER_ID}/${CHAR_ID}/abc.webp`,
          originalFilename: "WoWScrnShot_121426_194120.jpg",
          capturedAt: 1797277280,
        }),
      }),
    );

    expect(res.status).toBe(404);
    expect(mockInsertReturning).not.toHaveBeenCalled();
  });

  it("returns 200 on valid commit and increments syncRuns when syncRunId is provided", async () => {
    mockSelectLimit.mockResolvedValueOnce([{ id: CHAR_ID }]);
    mockInsertReturning.mockResolvedValueOnce([
      {
        id: "shot-uuid-1",
        characterId: CHAR_ID,
        storagePath: `${USER_ID}/${CHAR_ID}/abc.webp`,
        originalFilename: "WoWScrnShot_121426_194120.jpg",
      },
    ]);

    const res = await POST(
      new Request("https://app.test/api/sync/screenshots/commit", {
        method: "POST",
        body: JSON.stringify({
          characterId: CHAR_ID,
          storagePath: `${USER_ID}/${CHAR_ID}/abc.webp`,
          originalFilename: "WoWScrnShot_121426_194120.jpg",
          capturedAt: "2026-12-14T19:41:20.000Z",
          width: 1920,
          height: 1080,
          syncRunId: SYNC_RUN_ID,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mockInsertReturning).toHaveBeenCalledTimes(1);
    expect(mockUpdateSet).toHaveBeenCalledTimes(1);
    expect(mockUpdateWhere).toHaveBeenCalledTimes(1);

    const body = (await res.json()) as {
      screenshot: { id: string; storagePath: string };
    };
    expect(body.screenshot.id).toBe("shot-uuid-1");
  });
});
