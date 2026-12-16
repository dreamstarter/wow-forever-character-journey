import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCookies,
  mockRequireSessionUser,
  mockEnsureProfileExists,
  mockUpdateSet,
  mockUpdateWhere,
  mockExchangeAuthorizationCode,
  mockGetUserInfo,
  mockDiscoverCharacters,
  mockEncryptSecret,
  mockCompleteBattleNetSsoSignIn,
} = vi.hoisted(() => ({
  mockCookies: vi.fn(),
  mockRequireSessionUser: vi.fn(),
  mockEnsureProfileExists: vi.fn(),
  mockUpdateSet: vi.fn(),
  mockUpdateWhere: vi.fn(),
  mockExchangeAuthorizationCode: vi.fn(),
  mockGetUserInfo: vi.fn(),
  mockDiscoverCharacters: vi.fn(),
  mockEncryptSecret: vi.fn(),
  mockCompleteBattleNetSsoSignIn: vi.fn(),
}));

vi.mock("@/lib/auth/battlenet-sso", () => ({
  createDrizzleBattleNetSsoStore: () => ({}),
  createSupabaseBattleNetSsoAdapters: () => ({
    authAdmin: {},
    getSessionClient: async () => ({}),
  }),
  completeBattleNetSsoSignIn: mockCompleteBattleNetSsoSignIn,
}));

vi.mock("next/headers", () => ({
  cookies: mockCookies,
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
      update: () => ({
        set: (values: unknown) => {
          mockUpdateSet(values);
          return { where: mockUpdateWhere };
        },
      }),
    }),
  };
});

vi.mock("@/lib/battlenet/hydration", () => ({
  getSharedBattleNetClient: () => ({
    exchangeAuthorizationCode: mockExchangeAuthorizationCode,
    getUserInfo: mockGetUserInfo,
  }),
  discoverUserBattleNetCharacters: mockDiscoverCharacters,
}));

vi.mock("@/lib/crypto/token-cipher", () => ({
  encryptSecret: mockEncryptSecret,
}));

vi.mock("@/lib/env", () => ({
  getBattleNetEnv: () => ({
    clientId: "bnet-client-id",
    clientSecret: "bnet-client-secret",
    redirectUri: "https://app.test/api/auth/battlenet/callback",
    staticNamespaces: {
      us: "static-1.60.1_70399-forever-us",
      eu: "static-1.60.1_70399-forever-eu",
      kr: "static-1.60.1_70399-forever-kr",
      tw: "static-1.60.1_70399-forever-tw",
    },
  }),
  getTokenEncryptionKey: () =>
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
}));

import { UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { GET } from "./route";

describe("GET /api/auth/battlenet/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookies.mockResolvedValue({ get: () => undefined });
    mockRequireSessionUser.mockResolvedValue({
      userId: "user-1",
      authMethod: "session",
    });
    mockEnsureProfileExists.mockResolvedValue(undefined);
    mockUpdateWhere.mockResolvedValue(undefined);
    mockEncryptSecret.mockReturnValue("v1:encrypted:tag:cipher");
  });

  it("redirects to /login?next=/sync when requireSessionUser throws UnauthorizedError", async () => {
    mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());

    const res = await GET(
      new Request(
        "https://app.test/api/auth/battlenet/callback?code=abc&state=xyz",
      ),
    );

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://app.test/login?next=/sync",
    );
  });

  it("redirects with invalid_state and clears OAuth cookies on state mismatch (CSRF guard)", async () => {
    mockCookies.mockResolvedValueOnce({
      get: (name: string) => {
        if (name === "bnet_oauth_state") return { value: "expected-state-123" };
        if (name === "bnet_oauth_region") return { value: "us" };
        return undefined;
      },
    });

    const res = await GET(
      new Request(
        "https://app.test/api/auth/battlenet/callback?code=abc&state=tampered-state",
      ),
    );

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://app.test/sync?bnet=error&reason=invalid_state",
    );
    const setCookies = res.headers.getSetCookie().join("; ");
    expect(setCookies).toContain("bnet_oauth_state=");
    expect(setCookies).toContain("bnet_oauth_region=");
    expect(mockExchangeAuthorizationCode).not.toHaveBeenCalled();
  });

  it("exchanges code, encrypts token, discovers characters, clears cookies, and redirects on success", async () => {
    mockCookies.mockResolvedValueOnce({
      get: (name: string) => {
        if (name === "bnet_oauth_state") return { value: "valid-state-999" };
        if (name === "bnet_oauth_region") return { value: "eu" };
        return undefined;
      },
    });
    mockExchangeAuthorizationCode.mockResolvedValueOnce({
      accessToken: "bnet-user-tok",
      tokenType: "bearer",
      expiresIn: 86400,
    });
    mockGetUserInfo.mockResolvedValueOnce({
      battletag: "Aldric#1234",
    });
    mockDiscoverCharacters.mockResolvedValueOnce({
      discoveredCount: 2,
      verifiedCount: 2,
      characters: [],
    });

    const res = await GET(
      new Request(
        "https://app.test/api/auth/battlenet/callback?code=auth-code-1&state=valid-state-999",
      ),
    );

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://app.test/sync?bnet=connected&discovered=2",
    );
    expect(mockExchangeAuthorizationCode).toHaveBeenCalledWith({
      code: "auth-code-1",
      redirectUri: "https://app.test/api/auth/battlenet/callback",
    });
    expect(mockEncryptSecret).toHaveBeenCalledWith(
      "bnet-user-tok",
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    );
    expect(mockEnsureProfileExists).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      "Aldric#1234",
    );
    expect(mockUpdateSet).toHaveBeenCalledWith({
      bnetBattletag: "Aldric#1234",
      bnetTokenEncrypted: "v1:encrypted:tag:cipher",
    });
    expect(mockDiscoverCharacters).toHaveBeenCalledWith(
      "user-1",
      "eu",
      "bnet-user-tok",
      expect.objectContaining({ client: expect.any(Object) }),
    );
    const setCookies = res.headers.getSetCookie().join("; ");
    expect(setCookies).toContain("bnet_oauth_state=");
    expect(setCookies).toContain("bnet_oauth_region=");
  });

  it("rejects tampered state in login SSO mode and redirects to /login without exchanging code", async () => {
    mockCookies.mockResolvedValueOnce({
      get: (name: string) => {
        if (name === "bnet_oauth_mode") return { value: "login" };
        if (name === "bnet_oauth_state") return { value: "expected-sso-state" };
        if (name === "bnet_oauth_next") return { value: "/vault" };
        return undefined;
      },
    });

    const res = await GET(
      new Request(
        "https://app.test/api/auth/battlenet/callback?code=sso-code&state=tampered-sso-state",
      ),
    );

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://app.test/login?error=bnet_invalid_state&next=%2Fvault",
    );
    expect(mockExchangeAuthorizationCode).not.toHaveBeenCalled();
    expect(mockCompleteBattleNetSsoSignIn).not.toHaveBeenCalled();
  });

  it("completes Battle.net SSO login without pre-existing session and discovers characters", async () => {
    mockRequireSessionUser.mockRejectedValueOnce(new UnauthorizedError());
    mockCookies.mockResolvedValueOnce({
      get: (name: string) => {
        if (name === "bnet_oauth_mode") return { value: "login" };
        if (name === "bnet_oauth_state") return { value: "valid-sso-state" };
        if (name === "bnet_oauth_region") return { value: "us" };
        if (name === "bnet_oauth_next") return { value: "/vault" };
        return undefined;
      },
    });
    mockExchangeAuthorizationCode.mockResolvedValueOnce({
      accessToken: "bnet-sso-token",
      tokenType: "bearer",
      expiresIn: 86400,
    });
    mockGetUserInfo.mockResolvedValueOnce({
      sub: "77665544",
      battletag: "Moonweaver#101",
    });
    mockCompleteBattleNetSsoSignIn.mockResolvedValueOnce({
      userId: "sso-user-1",
      isNewUser: false,
      linkedExistingAccount: false,
      bnetAccountId: "77665544",
      battletag: "Moonweaver#101",
    });
    mockDiscoverCharacters.mockResolvedValueOnce({
      discoveredCount: 1,
      verifiedCount: 1,
      characters: [],
    });

    const res = await GET(
      new Request(
        "https://app.test/api/auth/battlenet/callback?code=sso-code&state=valid-sso-state",
      ),
    );

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://app.test/vault");
    expect(mockCompleteBattleNetSsoSignIn).toHaveBeenCalledWith(
      expect.objectContaining({
        encryptedToken: "v1:encrypted:tag:cipher",
        userInfo: { sub: "77665544", battletag: "Moonweaver#101" },
      }),
    );
    expect(mockDiscoverCharacters).toHaveBeenCalledWith(
      "sso-user-1",
      "us",
      "bnet-sso-token",
      expect.objectContaining({ client: expect.any(Object) }),
    );
    const setCookies = res.headers.getSetCookie().join("; ");
    expect(setCookies).toContain("bnet_oauth_mode=");
    expect(setCookies).toContain("bnet_oauth_next=");
  });
});
