import { describe, expect, it, vi } from "vitest";
import {
  BattleNetApiError,
  buildBattleNetAuthorizeUrl,
  createBattleNetClient,
} from "./client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("BattleNetForeverClient", () => {
  it("caches client_credentials access tokens across multiple API GET calls", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "https://oauth.battle.net/token") {
        return jsonResponse({
          access_token: "app_tok_cached",
          expires_in: 3600,
          token_type: "bearer",
        });
      }
      if (url.includes("/data/wow/ruleset/index")) {
        return jsonResponse({
          rulesets: [{ id: 1, name: "Normal", slug: "normal" }],
        });
      }
      return jsonResponse({ id: 2042, name: "Worn Shortbow" });
    });

    const client = createBattleNetClient({
      clientId: "bnet_id",
      clientSecret: "bnet_secret",
      staticNamespaces: { us: "static-1.60.1_70399-forever-us" },
      fetchImpl: fetchMock,
    });

    await client.getRulesetIndex("us");
    await client.getStaticItem("us", 2042);

    const tokenCalls = fetchMock.mock.calls.filter(
      ([url]) => String(url) === "https://oauth.battle.net/token",
    );
    expect(tokenCalls).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("queries the expected ruleset index endpoint for us", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "https://oauth.battle.net/token") {
        return jsonResponse({ access_token: "app_tok", expires_in: 3600 });
      }
      return jsonResponse({
        rulesets: [{ id: 5, name: "Hardcore", slug: "hardcore" }],
      });
    });

    const client = createBattleNetClient({
      clientId: "id",
      clientSecret: "secret",
      fetchImpl: fetchMock,
    });

    const result = await client.getRulesetIndex("us");

    expect(result.rulesets).toHaveLength(1);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://us.api.blizzard.com/data/wow/ruleset/index?namespace=dynamic-forever-us&locale=en_US",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          Authorization: "Bearer app_tok",
        }),
      }),
    );
  });

  it("returns discriminated 404 result when character profile returns HTTP 404", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "https://oauth.battle.net/token") {
        return jsonResponse({ access_token: "app_tok", expires_in: 3600 });
      }
      return jsonResponse({ code: 404, detail: "Not Found" }, 404);
    });

    const client = createBattleNetClient({
      clientId: "id",
      clientSecret: "secret",
      fetchImpl: fetchMock,
    });

    const profile = await client.getCharacterProfile("us", "Aldric-Stormwind");
    expect(profile).toEqual({
      ok: false,
      status: 404,
      reason: "not_found_or_under_level_10",
    });
  });

  it("throws BattleNetApiError explaining version-pinned static namespace on HTTP 403", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "https://oauth.battle.net/token") {
        return jsonResponse({ access_token: "app_tok", expires_in: 3600 });
      }
      return jsonResponse({ code: 403, detail: "Forbidden" }, 403);
    });

    const client = createBattleNetClient({
      clientId: "id",
      clientSecret: "secret",
      fetchImpl: fetchMock,
    });

    const err = await client.getStaticItem("us", 2042).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BattleNetApiError);
    expect((err as BattleNetApiError).status).toBe(403);
    expect((err as BattleNetApiError).message).toMatch(/static-/i);
    expect((err as BattleNetApiError).message).toMatch(/version-pinned/i);
  });

  it("sends user OAuth Bearer token to regional user wow profile endpoint", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        id: 42,
        wow_accounts: [{ id: 100, characters: [{ name: "Aldric", level: 14 }] }],
      }),
    );

    const client = createBattleNetClient({
      clientId: "id",
      clientSecret: "secret",
      fetchImpl: fetchMock,
    });

    const profile = await client.getUserWowProfile("eu", "user_tok_123");

    expect(profile.wow_accounts).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://eu.api.blizzard.com/profile/user/wow?namespace=profile-forever-eu&locale=en_US",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          Authorization: "Bearer user_tok_123",
        }),
      }),
    );
  });

  it("fetches character specializations, professions, reputations, and achievements and returns null on 404", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "https://oauth.battle.net/token") {
        return jsonResponse({ access_token: "app_tok", expires_in: 3600 });
      }
      if (url.includes("/specializations")) {
        return jsonResponse({ specialization_groups: [] });
      }
      if (url.includes("/professions")) {
        return jsonResponse({ primaries: [{ profession: { name: "Mining" } }] });
      }
      if (url.includes("/reputations")) {
        return jsonResponse({ reputations: [{ faction: { name: "Stormwind" } }] });
      }
      if (url.includes("/achievements")) {
        return jsonResponse({ code: 404, detail: "Not Found" }, 404);
      }
      return jsonResponse({}, 500);
    });

    const client = createBattleNetClient({
      clientId: "id",
      clientSecret: "secret",
      fetchImpl: fetchMock,
    });

    const specs = await client.getCharacterSpecializations("us", "Aldric-Stormwind");
    const profs = await client.getCharacterProfessions("us", "Aldric-Stormwind");
    const reps = await client.getCharacterReputations("us", "Aldric-Stormwind");
    const achs = await client.getCharacterAchievements("us", "Aldric-Stormwind");

    expect(specs).toEqual({ specialization_groups: [] });
    expect(profs).toEqual({ primaries: [{ profession: { name: "Mining" } }] });
    expect(reps).toEqual({ reputations: [{ faction: { name: "Stormwind" } }] });
    expect(achs).toBeNull();
  });

  it("builds Battle.net OAuth authorize URL with expected query parameters", () => {
    const authorizeUrl = buildBattleNetAuthorizeUrl({
      clientId: "client_abc",
      redirectUri: "https://hearthandtrail.gg/api/auth/battlenet/callback",
      state: "csrf_state_999",
    });

    const parsed = new URL(authorizeUrl);
    expect(parsed.origin + parsed.pathname).toBe(
      "https://oauth.battle.net/authorize",
    );
    expect(parsed.searchParams.get("response_type")).toBe("code");
    expect(parsed.searchParams.get("client_id")).toBe("client_abc");
    expect(parsed.searchParams.get("redirect_uri")).toBe(
      "https://hearthandtrail.gg/api/auth/battlenet/callback",
    );
    expect(parsed.searchParams.get("scope")).toBe("wow.profile openid");
    expect(parsed.searchParams.get("state")).toBe("csrf_state_999");
  });

  it("exchanges OAuth authorization code using HTTP Basic auth and form body", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        access_token: "user_access_xyz",
        token_type: "bearer",
        expires_in: 86400,
        scope: "wow.profile openid",
      }),
    );

    const client = createBattleNetClient({
      clientId: "my_client",
      clientSecret: "my_secret",
      fetchImpl: fetchMock,
    });

    const tokenResult = await client.exchangeAuthorizationCode({
      code: "auth_code_123",
      redirectUri: "https://hearthandtrail.gg/api/auth/battlenet/callback",
    });

    expect(tokenResult).toEqual({
      accessToken: "user_access_xyz",
      tokenType: "bearer",
      expiresIn: 86400,
      scope: "wow.profile openid",
    });

    const expectedBasic = Buffer.from("my_client:my_secret", "utf8").toString(
      "base64",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://oauth.battle.net/token",
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: `Basic ${expectedBasic}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=authorization_code&code=auth_code_123&redirect_uri=https%3A%2F%2Fhearthandtrail.gg%2Fapi%2Fauth%2Fbattlenet%2Fcallback",
      }),
    );
  });

  it("fetches individual Forever ruleset detail and returns null on 404", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === "https://oauth.battle.net/token") {
        return jsonResponse({ access_token: "app_tok", expires_in: 3600 });
      }
      if (url.includes("/data/wow/ruleset/15")) {
        return jsonResponse({ id: 15, name: "Roleplay PvP" });
      }
      return jsonResponse({ code: 404 }, 404);
    });

    const client = createBattleNetClient({
      clientId: "id",
      clientSecret: "secret",
      fetchImpl: fetchMock,
    });

    const detail = await client.getRuleset("us", 15);
    const missing = await client.getRuleset("us", 999);

    expect(detail).toEqual({ id: 15, name: "Roleplay PvP" });
    expect(missing).toBeNull();
  });

  it("fetches Battle.net userinfo with Bearer token", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        id: 987654,
        sub: "987654",
        battletag: "Aldric#1234",
      }),
    );

    const client = createBattleNetClient({
      clientId: "id",
      clientSecret: "secret",
      fetchImpl: fetchMock,
    });

    const info = await client.getUserInfo("user_access_xyz");
    expect(info.battletag).toBe("Aldric#1234");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://oauth.battle.net/userinfo",
      expect.objectContaining({
        method: "GET",
        headers: {
          Authorization: "Bearer user_access_xyz",
          Accept: "application/json",
        },
      }),
    );
  });
});
