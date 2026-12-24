import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { isGuildMuseumSubscriptionActive } from "@/lib/billing/entitlements";
import { resolveAppOrigin } from "@/lib/billing/stripe";
import { decryptSecret } from "@/lib/crypto/token-cipher";
import { getTokenEncryptionKey } from "@/lib/env";
import { buildDiscordRecapEmbed, sendDiscordRecap } from "@/lib/guild/discord-recap";
import { loadGuildHallData } from "@/lib/guild/guild-hall-loader";
import type { RaidNightAlbum } from "@/lib/guild/types";

const RecapRequestSchema = z.object({
  albumKey: z.string().min(1).max(200).optional(),
  test: z.boolean().optional(),
  force: z.boolean().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Invalid guild museum ID." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = RecapRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid recap request." }, { status: 400 });
    }

    const db = getDb();
    const [museum] = await db
      .select()
      .from(schema.guildMuseums)
      .where(eq(schema.guildMuseums.id, id))
      .limit(1);

    if (!museum) {
      return NextResponse.json({ error: "Guild museum not found." }, { status: 404 });
    }

    let authorized = museum.ownerUserId === user.userId;
    if (!authorized) {
      const [member] = await db
        .select({ role: schema.guildMuseumMembers.role })
        .from(schema.guildMuseumMembers)
        .where(
          and(
            eq(schema.guildMuseumMembers.guildMuseumId, museum.id),
            eq(schema.guildMuseumMembers.userId, user.userId),
          ),
        )
        .limit(1);
      authorized = member?.role === "gm" || member?.role === "officer";
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "Only the GM or an officer can dispatch Discord recaps." },
        { status: 403 },
      );
    }

    if (!isGuildMuseumSubscriptionActive(museum) && !parsed.data.test) {
      return NextResponse.json(
        {
          error: "Posting Raid Night Recaps to Discord requires the Guild Museum Plan ($12/mo).",
          upgradeUrl: "/pricing",
        },
        { status: 403 },
      );
    }

    if (!museum.discordWebhookUrlEncrypted) {
      return NextResponse.json(
        { error: "Configure a Discord webhook URL in Museum Settings first." },
        { status: 400 },
      );
    }

    let webhookUrl: string;
    try {
      webhookUrl = decryptSecret(museum.discordWebhookUrlEncrypted, getTokenEncryptionKey());
    } catch {
      return NextResponse.json(
        { error: "Stored Discord webhook could not be decrypted. Please re-save it." },
        { status: 500 },
      );
    }

    const origin = resolveAppOrigin(request);
    const baseGuildUrl = `${origin}/g/${museum.region}/${museum.faction}/${museum.guildSlug}`;

    let targetAlbum: RaidNightAlbum;
    let albumKey: string;

    if (parsed.data.test) {
      albumKey = `test-${Date.now()}`;
      targetAlbum = {
        albumKey,
        title: "Test Recap — Molten Core",
        instanceName: "Molten Core",
        startedAt: new Date(Date.now() - 7200_000).toISOString(),
        endedAt: new Date().toISOString(),
        durationSeconds: 7200,
        encounters: [
          {
            encounterKey: "test:672",
            bossKey: "enc:672",
            bossName: "Ragnaros (Test)",
            encounterId: 672,
            instanceId: 409,
            instanceName: "Molten Core",
            killedAt: new Date().toISOString(),
            isFirstKill: true,
            perspectives: [],
            roster: [
              { name: "Guildmate", classFile: "PALADIN", guild: museum.guildName, sharePath: null, killCount: 1 },
            ],
            photos: [],
          },
        ],
        notableDrops: [
          {
            id: "test-drop",
            itemName: "Eye of Sulfuras (Sample)",
            itemId: 17182,
            quality: 5,
            occurredAt: new Date().toISOString(),
            looterName: "Champion",
            looterClass: "PALADIN",
            looterSharePath: baseGuildUrl,
          },
        ],
        deaths: [],
        pooledPhotos: [],
        attendees: [
          { name: "Guildmate", classFile: "PALADIN", guild: museum.guildName, sharePath: null, killCount: 1 },
        ],
        recapSentAt: null,
      };
    } else {
      const regionParsed = RegionSchema.safeParse(museum.region);
      if (!regionParsed.success) {
        return NextResponse.json({ error: "Invalid guild region." }, { status: 400 });
      }
      const hall = await loadGuildHallData({
        region: regionParsed.data,
        faction: museum.faction,
        guildSlug: museum.guildSlug,
        viewerUserId: user.userId,
      });
      if (hall.status !== "ok") {
        return NextResponse.json({ error: "Guild hall data unavailable." }, { status: 404 });
      }

      const found = parsed.data.albumKey
        ? hall.data.raidNightAlbums.find((a) => a.albumKey === parsed.data.albumKey)
        : hall.data.raidNightAlbums[0];
      if (!found) {
        return NextResponse.json({ error: "Raid night album not found." }, { status: 404 });
      }
      targetAlbum = found;
      albumKey = found.albumKey;

      if (!parsed.data.force) {
        const [alreadySent] = await db
          .select({ id: schema.guildRecapLogs.id, sentAt: schema.guildRecapLogs.sentAt })
          .from(schema.guildRecapLogs)
          .where(
            and(
              eq(schema.guildRecapLogs.guildMuseumId, museum.id),
              eq(schema.guildRecapLogs.albumKey, albumKey),
              eq(schema.guildRecapLogs.status, "sent"),
            ),
          )
          .limit(1);
        if (alreadySent) {
          return NextResponse.json({
            ok: true,
            duplicate: true,
            albumKey,
            sentAt: alreadySent.sentAt.toISOString(),
          });
        }
      }
    }

    const albumUrl = parsed.data.test
      ? baseGuildUrl
      : `${baseGuildUrl}?album=${encodeURIComponent(albumKey)}`;
    const embedPayload = buildDiscordRecapEmbed(
      targetAlbum,
      { guildName: museum.guildName, accentColor: museum.accentColor },
      albumUrl,
    );

    const delivery = await sendDiscordRecap(webhookUrl, embedPayload);
    const now = new Date();

    if (!parsed.data.test) {
      await db.insert(schema.guildRecapLogs).values({
        guildMuseumId: museum.id,
        albumKey,
        sentByUserId: user.userId,
        bossesCount: targetAlbum.encounters.length,
        dropsCount: targetAlbum.notableDrops.length,
        deathsCount: targetAlbum.deaths.length,
        status: delivery.ok ? "sent" : "failed",
        errorMessage: delivery.ok ? null : delivery.error,
        sentAt: now,
      });
    }

    if (!delivery.ok) {
      if (delivery.rateLimited) {
        const headers =
          delivery.retryAfterMs !== undefined
            ? { "Retry-After": String(Math.max(1, Math.ceil(delivery.retryAfterMs / 1000))) }
            : undefined;
        return NextResponse.json(
          { ok: false, error: delivery.error, rateLimited: true },
          { status: 429, headers },
        );
      }
      if (delivery.webhookInvalid) {
        return NextResponse.json(
          { ok: false, error: delivery.error, webhookInvalid: true },
          { status: 422 },
        );
      }
      return NextResponse.json({ ok: false, error: delivery.error }, { status: 502 });
    }

    return NextResponse.json({ ok: true, albumKey, sentAt: now.toISOString() });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to dispatch Discord recap." }, { status: 500 });
  }
}
