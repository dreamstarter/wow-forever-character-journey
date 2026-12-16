import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireSessionUser,
  mockEnsureProfileExists,
  mockWhereRows,
  mockOrderBy,
  mockInsertReturning,
  mockDeleteReturning,
} = vi.hoisted(() => ({
  mockRequireSessionUser: vi.fn(),
  mockEnsureProfileExists: vi.fn(),
  mockWhereRows: vi.fn(),
  mockOrderBy: vi.fn(),
  mockInsertReturning: vi.fn(),
  mockDeleteReturning: vi.fn(),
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
          where: () => {
            const res = mockWhereRows();
            if (Array.isArray(res)) {
              return Object.assign(Promise.resolve(res), { orderBy: mockOrderBy });
            }
            return { orderBy: mockOrderBy };
          },
        }),
      }),
      insert: () => ({
        values: () => ({
          returning: mockInsertReturning,
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: mockDeleteReturning,
        }),
      }),
    }),
  };
});

import { UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { GET, POST } from "./route";
import { DELETE } from "./[id]/route";

const CHAR_UUID = "11111111-1111-4111-8111-111111111111";
const PRESET_UUID = "22222222-2222-4222-8222-222222222222";

describe("/api/compare/presets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({
      userId: "user-1",
      displayName: "Dreamstarter",
      authMethod: "session",
    });
    mockEnsureProfileExists.mockResolvedValue(undefined);
    mockWhereRows.mockReturnValue([]);
  });

  it("rejects unauthenticated callers with 401", async () => {
    mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("lists serialized owner presets on GET", async () => {
    const now = new Date("2026-12-15T12:00:00Z");
    mockOrderBy.mockResolvedValueOnce([
      {
        id: PRESET_UUID,
        userId: "user-1",
        name: "HC Paladins",
        characterIds: [CHAR_UUID],
        normalizeMode: "class_ruleset",
        showCohortMedian: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { presets: Array<{ name: string; normalizeMode: string }> };
    expect(body.presets).toHaveLength(1);
    expect(body.presets[0]).toMatchObject({
      id: PRESET_UUID,
      name: "HC Paladins",
      normalizeMode: "class_ruleset",
    });
  });

  it("validates body and creates owner preset on POST", async () => {
    const badRes = await POST(
      new Request("http://localhost/api/compare/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "", characterIds: [] }),
      }),
    );
    expect(badRes.status).toBe(400);

    const now = new Date("2026-12-15T12:00:00Z");
    mockInsertReturning.mockResolvedValueOnce([
      {
        id: PRESET_UUID,
        userId: "user-1",
        name: "Speed Alts",
        characterIds: [CHAR_UUID],
        normalizeMode: "ruleset",
        showCohortMedian: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const okRes = await POST(
      new Request("http://localhost/api/compare/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Speed Alts",
          characterIds: [CHAR_UUID, CHAR_UUID],
          normalizeMode: "ruleset",
          showCohortMedian: true,
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    const createdBody = (await okRes.json()) as { preset: { id: string; name: string } };
    expect(createdBody.preset).toMatchObject({ id: PRESET_UUID, name: "Speed Alts" });
  });

  it("deletes owner preset by UUID and returns 404 if not owned", async () => {
    mockDeleteReturning.mockResolvedValueOnce([{ id: PRESET_UUID }]);
    const okRes = await DELETE(
      new Request(`http://localhost/api/compare/presets/${PRESET_UUID}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: PRESET_UUID }) },
    );
    expect(okRes.status).toBe(200);

    mockDeleteReturning.mockResolvedValueOnce([]);
    const missRes = await DELETE(
      new Request(`http://localhost/api/compare/presets/${PRESET_UUID}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: PRESET_UUID }) },
    );
    expect(missRes.status).toBe(404);
  });
});
