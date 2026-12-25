import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildDiscordRecapEmbed,
  maskDiscordWebhookUrl,
  sendDiscordRecap,
  validateDiscordWebhookUrl,
} from "./discord-recap";
import type { RaidNightAlbum } from "./types";

const SAMPLE_ALBUM: RaidNightAlbum = {
  albumKey: "us-alliance-hf-2026-12-24-molten-core-1",
  title: "Molten Core — Dec 24, 2026",
  instanceName: "Molten Core",
  startedAt: "2026-12-24T19:00:00.000Z",
  endedAt: "2026-12-24T21:18:00.000Z",
  durationSeconds: 8280,
  encounters: [
    {
      encounterKey: "enc:672:1",
      bossKey: "enc:672",
      bossName: "Ragnaros",
      encounterId: 672,
      instanceId: 409,
      instanceName: "Molten Core",
      killedAt: "2026-12-24T21:18:00.000Z",
      isFirstKill: true,
      perspectives: [],
      roster: [{ name: "Aldric", classFile: "PALADIN", guild: "Hearthfire Keepers", sharePath: null, killCount: 1 }],
      photos: [],
    },
  ],
  notableDrops: [
    {
      id: "d1",
      itemName: "Eye of Sulfuras",
      itemId: 17182,
      quality: 5,
      occurredAt: "2026-12-24T21:19:00.000Z",
      looterName: "Aldric",
      looterClass: "PALADIN",
      looterSharePath: "/c/us/aldric-light",
    },
  ],
  deaths: [],
  pooledPhotos: [],
  attendees: [{ name: "Aldric", classFile: "PALADIN", guild: "Hearthfire Keepers", sharePath: null, killCount: 1 }],
  recapSentAt: null,
};

describe("discord-recap", () => {
  it("accepts only official HTTPS Discord webhook URLs (SSRF guard)", () => {
    expect(
      validateDiscordWebhookUrl("https://discord.com/api/webhooks/123456789/abcDEF_123-xyz"),
    ).toBe(true);
    expect(
      validateDiscordWebhookUrl("https://ptb.discord.com/api/webhooks/98765/tok_en"),
    ).toBe(true);

    // Reject HTTP, non-Discord hosts, and malformed paths
    expect(validateDiscordWebhookUrl("http://discord.com/api/webhooks/123/abc")).toBe(false);
    expect(validateDiscordWebhookUrl("https://evil.example.com/api/webhooks/123/abc")).toBe(false);
    expect(validateDiscordWebhookUrl("https://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(validateDiscordWebhookUrl("https://discord.com/not-a-webhook")).toBe(false);
  });

  it("masks webhook tokens safely for UI display", () => {
    const masked = maskDiscordWebhookUrl("https://discord.com/api/webhooks/123456789/secretTokenXYZ");
    expect(masked).toBe("https://discord.com/api/webhooks/1234…/••••");
    expect(masked).not.toContain("secretTokenXYZ");
  });

  it("formats normal and Hardcore-fallen recap embeds with accurate colors and fields", () => {
    const normal = buildDiscordRecapEmbed(
      SAMPLE_ALBUM,
      { guildName: "Hearthfire Keepers", accentColor: "#38bdf8" },
      "https://hearth-and-trail.vercel.app/g/us/alliance/hearthfire-keepers?album=abc",
    );
    expect(normal.embeds[0]!.color).toBe(0x38bdf8);
    expect(normal.embeds[0]!.fields[0]!.value).toContain("★ Ragnaros");
    expect(normal.embeds[0]!.fields[1]!.value).toContain("Eye of Sulfuras");

    const hcFallen = buildDiscordRecapEmbed(
      {
        ...SAMPLE_ALBUM,
        deaths: [
          {
            id: "death1",
            characterName: "Thane Iron",
            characterClass: "WARRIOR",
            characterSharePath: "/c/us/thane-iron",
            level: 60,
            zoneName: "Molten Core",
            killerName: "Baron Geddon",
            isHardcore: true,
            occurredAt: "2026-12-24T20:00:00.000Z",
          },
        ],
      },
      { guildName: "Hearthfire Keepers", accentColor: "#38bdf8" },
      "https://hearth-and-trail.vercel.app/g/us/alliance/hearthfire-keepers?album=abc",
    );
    expect(hcFallen.embeds[0]!.color).toBe(0xdc2626);
    expect(hcFallen.embeds[0]!.fields[2]!.value).toContain("Hardcore Fallen");
  });

  describe("sendDiscordRecap", () => {
    const validUrl = "https://discord.com/api/webhooks/123456789/abcDEF_123-xyz";
    const samplePayload = buildDiscordRecapEmbed(
      SAMPLE_ALBUM,
      { guildName: "Hearthfire Keepers", accentColor: "#38bdf8" },
      "https://hearth-and-trail.vercel.app/g/us/alliance/hearthfire-keepers?album=abc",
    );

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("returns ok on HTTP 204 success", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(null, { status: 204 }),
      );

      const res = await sendDiscordRecap(validUrl, samplePayload);
      expect(res).toEqual({ ok: true, status: 204 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("retries once on HTTP 429 with short Retry-After delay and succeeds", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ retry_after: 0.25 }), {
            status: 429,
            headers: { "Retry-After": "0.25" },
          }),
        )
        .mockResolvedValueOnce(new Response(null, { status: 204 }));
      const sleepMock = vi.fn().mockResolvedValue(undefined);

      const res = await sendDiscordRecap(validUrl, samplePayload, { sleep: sleepMock });
      expect(res).toEqual({ ok: true, status: 204 });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(sleepMock).toHaveBeenCalledWith(250);
    });

    it("returns rateLimited result cleanly on persistent or long HTTP 429", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ retry_after: 5 }), { status: 429 }),
      );
      const sleepMock = vi.fn().mockResolvedValue(undefined);

      const res = await sendDiscordRecap(validUrl, samplePayload, { sleep: sleepMock });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.status).toBe(429);
        expect(res.rateLimited).toBe(true);
        expect(res.retryAfterMs).toBe(5000);
      }
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(sleepMock).not.toHaveBeenCalled();
    });

    it("does not retry HTTP 404 or 401 and flags webhookInvalid", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response("Unknown Webhook", { status: 404 }))
        .mockResolvedValueOnce(new Response("Invalid Webhook Token", { status: 401 }));

      const res404 = await sendDiscordRecap(validUrl, samplePayload);
      expect(res404.ok).toBe(false);
      if (!res404.ok) {
        expect(res404.status).toBe(404);
        expect(res404.webhookInvalid).toBe(true);
      }

      const res401 = await sendDiscordRecap(validUrl, samplePayload);
      expect(res401.ok).toBe(false);
      if (!res401.ok) {
        expect(res401.status).toBe(401);
        expect(res401.webhookInvalid).toBe(true);
      }

      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("handles network/timeout errors cleanly without throwing", async () => {
      vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("timeout exceeded"));

      const res = await sendDiscordRecap(validUrl, samplePayload);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toContain("timeout exceeded");
      }
    });

    it("rejects invalid/SSRF URLs before calling fetch", async () => {
      const fetchMock = vi.spyOn(globalThis, "fetch");

      const res = await sendDiscordRecap("https://evil.example.com/api/webhooks/1/a", samplePayload);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.webhookInvalid).toBe(true);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("includes Wave 4B wipe count and fastest kill PB when present on album", () => {
      const embed = buildDiscordRecapEmbed(
        {
          ...SAMPLE_ALBUM,
          wipeCount: 4,
          fastestKillSeconds: 222,
          clearTimeSeconds: 5400,
        },
        { guildName: "Umbral Wardens" },
        "https://hearth-and-trail.vercel.app/g/us/horde/umbral-wardens",
      );
      const rosterField = embed.embeds[0]!.fields.find((f) => f.name === "Raid Roster & Album");
      expect(rosterField?.value).toContain("4 wipes");
      expect(rosterField?.value).toContain("Fastest kill:");
    });
  });
});
