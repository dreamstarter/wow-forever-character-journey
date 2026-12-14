import { describe, expect, it, vi } from "vitest";
import { BattleNetApiError, createBattleNetClient } from "./client";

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
});
