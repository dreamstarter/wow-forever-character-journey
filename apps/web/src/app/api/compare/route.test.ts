import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetOptionalSessionUser, mockLoadComparison } = vi.hoisted(() => ({
  mockGetOptionalSessionUser: vi.fn(),
  mockLoadComparison: vi.fn(),
}));

vi.mock("@/lib/auth/resolve-request-user", () => ({
  getOptionalSessionUser: mockGetOptionalSessionUser,
}));

vi.mock("@/lib/chronicle/compare-loader", () => ({
  loadComparisonForCharacterIds: mockLoadComparison,
}));

import { GET } from "./route";

const CHAR_1 = "11111111-1111-4111-8111-111111111111";
const CHAR_2 = "22222222-2222-4222-8222-222222222222";

describe("GET /api/compare", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when ?ids is missing or contains an invalid UUID", async () => {
    const missing = await GET(new Request("https://app.test/api/compare"));
    expect(missing.status).toBe(400);

    const invalid = await GET(
      new Request(`https://app.test/api/compare?ids=${CHAR_1},not-a-uuid`),
    );
    expect(invalid.status).toBe(400);
    expect(mockLoadComparison).not.toHaveBeenCalled();
  });

  it("returns 200 and delegates valid UUIDs and resolved viewerUserId to loadComparisonForCharacterIds", async () => {
    mockGetOptionalSessionUser.mockResolvedValueOnce({
      userId: "viewer-user-1",
      authMethod: "session",
    });
    mockLoadComparison.mockResolvedValueOnce({
      characters: [{ id: CHAR_1 }, { id: CHAR_2 }],
    });

    const res = await GET(
      new Request(`https://app.test/api/compare?ids=${CHAR_1},${CHAR_2}&normalize=ruleset`),
    );

    expect(res.status).toBe(200);
    expect(mockLoadComparison).toHaveBeenCalledWith(
      [CHAR_1, CHAR_2],
      "viewer-user-1",
      { normalizeMode: "ruleset" },
    );
    const body = (await res.json()) as { characters: Array<{ id: string }> };
    expect(body.characters).toHaveLength(2);
  });

  it("passes null viewerUserId when session lookup fails or user is anonymous", async () => {
    mockGetOptionalSessionUser.mockRejectedValueOnce(new Error("cookie error"));
    mockLoadComparison.mockResolvedValueOnce({ characters: [{ id: CHAR_1 }] });

    const res = await GET(
      new Request(`https://app.test/api/compare?ids=${CHAR_1}`),
    );

    expect(res.status).toBe(200);
    expect(mockLoadComparison).toHaveBeenCalledWith([CHAR_1], null, {
      normalizeMode: "none",
    });
  });
});
