import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockExchangeCodeForSession } = vi.hoisted(() => ({
  mockExchangeCodeForSession: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
    },
  })),
}));

import { GET } from "./route";

describe("GET /auth/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exchanges PKCE code and redirects safely to validated ?next path", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });

    const res = await GET(
      new Request("https://app.test/auth/callback?code=pkce-code-123&next=%2Fvault"),
    );

    expect(mockExchangeCodeForSession).toHaveBeenCalledWith("pkce-code-123");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://app.test/vault");
  });

  it("blocks open-redirect ?next payloads and falls back to /sync", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });

    const res = await GET(
      new Request("https://app.test/auth/callback?code=pkce-code-123&next=//evil.example"),
    );

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://app.test/sync");
  });

  it("redirects with oauth_cancelled when user denies OAuth consent", async () => {
    const res = await GET(
      new Request("https://app.test/auth/callback?error=access_denied&next=%2Fvault"),
    );

    expect(mockExchangeCodeForSession).not.toHaveBeenCalled();
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://app.test/login?error=oauth_cancelled&next=%2Fvault",
    );
  });

  it("redirects with auth_callback_failed when code exchange errors", async () => {
    mockExchangeCodeForSession.mockResolvedValueOnce({
      error: new Error("Invalid code verifier"),
    });

    const res = await GET(new Request("https://app.test/auth/callback?code=bad-code"));

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://app.test/login?error=auth_callback_failed&next=%2Fsync",
    );
  });
});
