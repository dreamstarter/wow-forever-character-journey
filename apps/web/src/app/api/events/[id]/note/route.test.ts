import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockRequireSessionUser,
  mockSelectLimit,
  mockUpdateReturning,
} = vi.hoisted(() => ({
  mockRequireSessionUser: vi.fn(),
  mockSelectLimit: vi.fn(),
  mockUpdateReturning: vi.fn(),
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
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              limit: mockSelectLimit,
            }),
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
import { PATCH } from "./route";

const VALID_EVENT_ID = "11111111-1111-4111-8111-111111111111";

describe("PATCH /api/events/[id]/note", () => {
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
      new Request(`https://app.test/api/events/${VALID_EVENT_ID}/note`, {
        method: "PATCH",
        body: JSON.stringify({ note: "Ding!" }),
      }),
      { params: Promise.resolve({ id: VALID_EVENT_ID }) },
    );

    expect(res.status).toBe(401);
  });

  it("returns 400 for an invalid event UUID", async () => {
    const res = await PATCH(
      new Request("https://app.test/api/events/not-a-uuid/note", {
        method: "PATCH",
        body: JSON.stringify({ note: "Ding!" }),
      }),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );

    expect(res.status).toBe(400);
    expect(mockSelectLimit).not.toHaveBeenCalled();
  });

  it("returns 404 when innerJoin with characters.userId yields empty (cross-user isolation)", async () => {
    mockSelectLimit.mockResolvedValueOnce([]);

    const res = await PATCH(
      new Request(`https://app.test/api/events/${VALID_EVENT_ID}/note`, {
        method: "PATCH",
        body: JSON.stringify({ note: "Attempted cross-user edit" }),
      }),
      { params: Promise.resolve({ id: VALID_EVENT_ID }) },
    );

    expect(res.status).toBe(404);
    expect(mockUpdateReturning).not.toHaveBeenCalled();
  });

  it("returns 200 when owner saves a journal note", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      { eventId: VALID_EVENT_ID, ownerId: "user-1" },
    ]);
    mockUpdateReturning.mockResolvedValueOnce([
      { id: VALID_EVENT_ID, note: "Cleared Deadmines with guild!" },
    ]);

    const res = await PATCH(
      new Request(`https://app.test/api/events/${VALID_EVENT_ID}/note`, {
        method: "PATCH",
        body: JSON.stringify({ note: "  Cleared Deadmines with guild!  " }),
      }),
      { params: Promise.resolve({ id: VALID_EVENT_ID }) },
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      event: { id: string; note: string | null };
    };
    expect(body.event).toEqual({
      id: VALID_EVENT_ID,
      note: "Cleared Deadmines with guild!",
    });
  });
});
