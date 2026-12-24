import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireSessionUser = vi.fn();
const mockSelectLimit = vi.fn();
const mockInsertValues = vi.fn();
const mockSendDiscordRecap = vi.fn();

vi.mock("@/lib/auth/resolve-request-user", () => ({
  UnauthorizedError: class UnauthorizedError extends Error {},
  requireSessionUser: () => mockRequireSessionUser(),
}));

vi.mock("@/lib/env", () => ({
  getTokenEncryptionKey: () => "0".repeat(64),
  getStripeEnv: () => ({ appUrl: "https://hearth-and-trail.vercel.app" }),
}));

vi.mock("@/lib/billing/stripe", () => ({
  resolveAppOrigin: () => "https://hearth-and-trail.vercel.app",
}));

vi.mock("@/lib/crypto/token-cipher", () => ({
  decryptSecret: () => "https://discord.com/api/webhooks/123456789/secret",
}));

vi.mock("@/lib/guild/discord-recap", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/guild/discord-recap")>();
  return {
    ...actual,
    sendDiscordRecap: (...args: unknown[]) => mockSendDiscordRecap(...args),
  };
});

vi.mock("@/db", () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: mockSelectLimit,
        }),
      }),
    }),
    insert: () => ({
      values: mockInsertValues,
    }),
  }),
  schema: {
    guildMuseums: { id: "id" },
    guildMuseumMembers: { guildMuseumId: "guild_museum_id", userId: "user_id", role: "role" },
    guildRecapLogs: { id: "id", sentAt: "sent_at", guildMuseumId: "guild_museum_id", albumKey: "album_key", status: "status" },
  },
}));

import { POST } from "./route";

const MUSEUM_ID = "22222222-2222-4222-8222-222222222222";

describe("POST /api/guilds/[id]/recap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireSessionUser.mockResolvedValue({ userId: "gm-1" });
    mockInsertValues.mockResolvedValue(undefined);
    mockSendDiscordRecap.mockResolvedValue({ ok: true });
  });

  it("blocks non-officers with 403", async () => {
    mockSelectLimit
      .mockResolvedValueOnce([
        {
          id: MUSEUM_ID,
          region: "us",
          faction: "alliance",
          guildSlug: "hearthfire",
          guildName: "Hearthfire",
          ownerUserId: "other-gm",
          planTier: "guild_museum",
          discordWebhookUrlEncrypted: "v1:enc",
          accentColor: "#e5b85c",
        },
      ])
      .mockResolvedValueOnce([{ role: "member" }]);

    const req = new Request(`http://localhost:3000/api/guilds/${MUSEUM_ID}/recap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: true }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: MUSEUM_ID }) });
    expect(res.status).toBe(403);
    expect(mockSendDiscordRecap).not.toHaveBeenCalled();
  });

  it("blocks Free guild from non-test recap dispatch with 403 upgrade prompt", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: MUSEUM_ID,
        region: "us",
        faction: "alliance",
        guildSlug: "hearthfire",
        guildName: "Hearthfire",
        ownerUserId: "gm-1",
        planTier: "free",
        discordWebhookUrlEncrypted: "v1:enc",
        accentColor: "#e5b85c",
      },
    ]);

    const req = new Request(`http://localhost:3000/api/guilds/${MUSEUM_ID}/recap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ albumKey: "alb-1" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: MUSEUM_ID }) });
    expect(res.status).toBe(403);
    const json = (await res.json()) as { upgradeUrl?: string };
    expect(json.upgradeUrl).toBe("/pricing");
  });

  it("dispatches test recap embed for GM cleanly", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: MUSEUM_ID,
        region: "us",
        faction: "alliance",
        guildSlug: "hearthfire",
        guildName: "Hearthfire",
        ownerUserId: "gm-1",
        planTier: "free",
        discordWebhookUrlEncrypted: "v1:enc",
        accentColor: "#e5b85c",
      },
    ]);

    const req = new Request(`http://localhost:3000/api/guilds/${MUSEUM_ID}/recap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: true }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: MUSEUM_ID }) });
    expect(res.status).toBe(200);
    expect(mockSendDiscordRecap).toHaveBeenCalledTimes(1);
  });

  it("blocks canceled guild_museum subscription from non-test recap dispatch with 403", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: MUSEUM_ID,
        region: "us",
        faction: "alliance",
        guildSlug: "hearthfire",
        guildName: "Hearthfire",
        ownerUserId: "gm-1",
        planTier: "guild_museum",
        subscriptionStatus: "canceled",
        subscriptionCurrentPeriodEnd: null,
        discordWebhookUrlEncrypted: "v1:enc",
        accentColor: "#e5b85c",
      },
    ]);

    const req = new Request(`http://localhost:3000/api/guilds/${MUSEUM_ID}/recap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ albumKey: "alb-1" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: MUSEUM_ID }) });
    expect(res.status).toBe(403);
    expect(mockSendDiscordRecap).not.toHaveBeenCalled();
  });

  it("maps Discord 429 rate limits and 404 invalid webhooks to 429 and 422 cleanly", async () => {
    mockSelectLimit.mockResolvedValueOnce([
      {
        id: MUSEUM_ID,
        region: "us",
        faction: "alliance",
        guildSlug: "hearthfire",
        guildName: "Hearthfire",
        ownerUserId: "gm-1",
        planTier: "guild_museum",
        subscriptionStatus: "active",
        subscriptionCurrentPeriodEnd: null,
        discordWebhookUrlEncrypted: "v1:enc",
        accentColor: "#e5b85c",
      },
    ]);
    mockSendDiscordRecap.mockResolvedValueOnce({
      ok: false,
      status: 429,
      rateLimited: true,
      retryAfterMs: 3200,
      error: "Discord rate limit reached (HTTP 429).",
    });

    const req429 = new Request(`http://localhost:3000/api/guilds/${MUSEUM_ID}/recap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: true }),
    });
    const res429 = await POST(req429, { params: Promise.resolve({ id: MUSEUM_ID }) });
    expect(res429.status).toBe(429);
    expect(res429.headers.get("Retry-After")).toBe("4");

    mockSelectLimit.mockResolvedValueOnce([
      {
        id: MUSEUM_ID,
        region: "us",
        faction: "alliance",
        guildSlug: "hearthfire",
        guildName: "Hearthfire",
        ownerUserId: "gm-1",
        planTier: "guild_museum",
        subscriptionStatus: "active",
        subscriptionCurrentPeriodEnd: null,
        discordWebhookUrlEncrypted: "v1:enc",
        accentColor: "#e5b85c",
      },
    ]);
    mockSendDiscordRecap.mockResolvedValueOnce({
      ok: false,
      status: 404,
      webhookInvalid: true,
      error: "Discord webhook is invalid or has been deleted (HTTP 404).",
    });

    const req404 = new Request(`http://localhost:3000/api/guilds/${MUSEUM_ID}/recap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: true }),
    });
    const res404 = await POST(req404, { params: Promise.resolve({ id: MUSEUM_ID }) });
    expect(res404.status).toBe(422);
  });
});
