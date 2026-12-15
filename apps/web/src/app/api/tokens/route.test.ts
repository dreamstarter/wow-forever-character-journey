import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireSessionUser,
  mockEnsureProfileExists,
  mockOrderBy,
  mockInsertReturning,
  mockUpdateReturning,
} = vi.hoisted(() => ({
  mockRequireSessionUser: vi.fn(),
  mockEnsureProfileExists: vi.fn(),
  mockOrderBy: vi.fn(),
  mockInsertReturning: vi.fn(),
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
            orderBy: mockOrderBy,
          }),
        }),
      }),
      insert: () => ({
        values: () => ({
          returning: mockInsertReturning,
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
import { DELETE, GET, POST } from "./route";

const TOKEN_UUID = "22222222-2222-4222-8222-222222222222";

describe("/api/tokens", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({
      userId: "user-1",
      email: "aldric@stormwind.gg",
      authMethod: "session",
    });
    mockEnsureProfileExists.mockResolvedValue(undefined);
  });

  describe("GET", () => {
    it("returns 401 when unauthenticated", async () => {
      mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());

      const res = await GET();
      expect(res.status).toBe(401);
    });

    it("returns 200 with user tokens", async () => {
      mockOrderBy.mockResolvedValueOnce([
        {
          id: TOKEN_UUID,
          label: "Home Windows PC",
          lastUsedAt: null,
          revokedAt: null,
          createdAt: "2026-12-15T00:00:00.000Z",
        },
      ]);

      const res = await GET();
      expect(res.status).toBe(200);
      const body = (await res.json()) as { tokens: Array<{ id: string }> };
      expect(body.tokens).toHaveLength(1);
      expect(body.tokens[0]?.id).toBe(TOKEN_UUID);
    });
  });

  describe("POST", () => {
    it("returns 401 when unauthenticated", async () => {
      mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());

      const res = await POST(
        new Request("https://app.test/api/tokens", {
          method: "POST",
          body: JSON.stringify({ label: "Desktop" }),
        }),
      );
      expect(res.status).toBe(401);
    });

    it("returns 400 when label is blank", async () => {
      const res = await POST(
        new Request("https://app.test/api/tokens", {
          method: "POST",
          body: JSON.stringify({ label: "   " }),
        }),
      );
      expect(res.status).toBe(400);
      expect(mockInsertReturning).not.toHaveBeenCalled();
    });

    it("returns 201 with rawToken prefixed hat_sync_ once on creation", async () => {
      mockInsertReturning.mockResolvedValueOnce([
        {
          id: TOKEN_UUID,
          label: "Home Windows PC",
          createdAt: "2026-12-15T00:00:00.000Z",
        },
      ]);

      const res = await POST(
        new Request("https://app.test/api/tokens", {
          method: "POST",
          body: JSON.stringify({ label: "Home Windows PC" }),
        }),
      );

      expect(res.status).toBe(201);
      expect(mockEnsureProfileExists).toHaveBeenCalledTimes(1);
      const body = (await res.json()) as {
        token: { id: string; label: string };
        rawToken: string;
      };
      expect(body.token.id).toBe(TOKEN_UUID);
      expect(body.rawToken).toMatch(/^hat_sync_[a-f0-9]{64}$/);
    });
  });

  describe("DELETE", () => {
    it("returns 401 when unauthenticated", async () => {
      mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());

      const res = await DELETE(
        new Request(`https://app.test/api/tokens?id=${TOKEN_UUID}`, {
          method: "DELETE",
        }),
      );
      expect(res.status).toBe(401);
    });

    it("returns 404 when token belongs to another user", async () => {
      mockUpdateReturning.mockResolvedValueOnce([]);

      const res = await DELETE(
        new Request(`https://app.test/api/tokens?id=${TOKEN_UUID}`, {
          method: "DELETE",
        }),
      );
      expect(res.status).toBe(404);
    });

    it("returns 200 when owner revokes a token", async () => {
      mockUpdateReturning.mockResolvedValueOnce([
        { id: TOKEN_UUID, revokedAt: "2026-12-15T01:00:00.000Z" },
      ]);

      const res = await DELETE(
        new Request(`https://app.test/api/tokens?id=${TOKEN_UUID}`, {
          method: "DELETE",
        }),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        revoked: { id: string; revokedAt: string };
      };
      expect(body.revoked.id).toBe(TOKEN_UUID);
    });
  });
});
