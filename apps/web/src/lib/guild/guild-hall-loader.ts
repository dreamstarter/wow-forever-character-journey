import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Region } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
import {
  FREE_GUILD_MAX_ALBUMS,
  FREE_GUILD_MAX_PHOTOS_PER_ALBUM,
} from "@/lib/billing/constants";
import { isGuildMuseumSubscriptionActive } from "@/lib/billing/entitlements";
import { enrichRosterRows } from "@/lib/chronicle/load-chronicle";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import { normalizeFactionSlug } from "@/lib/community/slugs";
import { decryptSecret } from "@/lib/crypto/token-cipher";
import { getTokenEncryptionKey } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { maskDiscordWebhookUrl } from "./discord-recap";
import { mergeGuildRaidNights, type MergeScreenshotInput } from "./merge-engine";
import type {
  GuildHallPayload,
  GuildMilestoneSummary,
  GuildMuseumAdminMeta,
  GuildMuseumPublicMeta,
} from "./types";

export async function loadGuildHallData(params: {
  region: Region;
  faction: string;
  guildSlug: string;
  viewerUserId: string | null;
}): Promise<
  | { status: "not_found" }
  | { status: "private_denied"; guildName: string }
  | { status: "ok"; data: GuildHallPayload }
> {
  const region = params.region.toLowerCase();
  const factionSlug = normalizeFactionSlug(params.faction);
  const guildSlug = params.guildSlug.toLowerCase();
  const db = getDb();

  // 1. Check claimed Guild Museum record (server-side Drizzle; NEVER leaks encrypted secrets)
  const [museumRow] = await db
    .select()
    .from(schema.guildMuseums)
    .where(
      and(
        eq(schema.guildMuseums.region, region),
        eq(schema.guildMuseums.faction, factionSlug),
        eq(schema.guildMuseums.guildSlug, guildSlug),
      ),
    )
    .limit(1);

  let viewerRole: "gm" | "officer" | "member" | null = null;
  if (museumRow && params.viewerUserId) {
    if (museumRow.ownerUserId === params.viewerUserId) {
      viewerRole = "gm";
    } else {
      const [memberRow] = await db
        .select({ role: schema.guildMuseumMembers.role })
        .from(schema.guildMuseumMembers)
        .where(
          and(
            eq(schema.guildMuseumMembers.guildMuseumId, museumRow.id),
            eq(schema.guildMuseumMembers.userId, params.viewerUserId),
          ),
        )
        .limit(1);
      if (
        memberRow?.role === "gm" ||
        memberRow?.role === "officer" ||
        memberRow?.role === "member"
      ) {
        viewerRole = memberRow.role;
      }
    }
  }

  // Also check if viewer owns any character in this guild (for Claim button or private access)
  let viewerOwnsGuildChar = false;
  if (params.viewerUserId) {
    const [ownedInGuild] = await db
      .select({ id: schema.characters.id })
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.userId, params.viewerUserId),
          eq(schema.characters.region, region),
          sql`lower(${schema.characters.faction}) = ${factionSlug}`,
          eq(schema.characters.guildSlug, guildSlug),
        ),
      )
      .limit(1);
    viewerOwnsGuildChar = Boolean(ownedInGuild);
    if (!viewerRole && viewerOwnsGuildChar && museumRow) {
      viewerRole = "member";
    }
  }

  const isMuseumPro = museumRow ? isGuildMuseumSubscriptionActive(museumRow) : false;
  if (museumRow && museumRow.isPrivate && !viewerRole) {
    return { status: "private_denied", guildName: museumRow.guildName };
  }

  // 2. Load opted-in guild roster (or include owner's characters when private & authorized)
  const memberRows = await db
    .select()
    .from(schema.characters)
    .where(
      and(
        eq(schema.characters.region, region),
        sql`lower(${schema.characters.faction}) = ${factionSlug}`,
        eq(schema.characters.guildSlug, guildSlug),
        eq(schema.characters.isPublic, true),
        eq(schema.characters.guildOptIn, true),
      ),
    )
    .orderBy(desc(schema.characters.currentLevel), asc(schema.characters.firstName));

  if (memberRows.length === 0 && !museumRow) {
    return { status: "not_found" };
  }

  const members = await enrichRosterRows(memberRows);
  const guildName = museumRow?.guildName ?? members[0]?.guildName ?? guildSlug;

  const livingMembers: RosterCharacterSummary[] = [];
  const fallenMembers: RosterCharacterSummary[] = [];
  const classCounts = new Map<string, number>();
  let levelSum = 0;
  let maxLevel = 0;
  let totalPlayedSeconds = 0;
  let hardcoreAlive = 0;

  for (const m of members) {
    levelSum += m.currentLevel;
    if (m.currentLevel > maxLevel) maxLevel = m.currentLevel;
    totalPlayedSeconds += m.totalPlayedSeconds;
    classCounts.set(m.classFile, (classCounts.get(m.classFile) ?? 0) + 1);
    if (m.isHardcore && m.hcStatus === "fallen") {
      fallenMembers.push(m);
    } else {
      livingMembers.push(m);
      if (m.isHardcore) hardcoreAlive += 1;
    }
  }

  const memberIds = members.map((m) => m.id);
  const memberById = new Map(members.map((m) => [m.id, m]));

  // 3. Load events, pooled screenshots & recap logs
  let mergeEvents: Array<{
    id: string;
    characterId: string;
    eventType: string;
    occurredAt: Date;
    level: number;
    zoneName: string | null;
    instanceId: number | null;
    instanceName: string | null;
    payload: Record<string, unknown>;
  }> = [];
  let mergeShots: MergeScreenshotInput[] = [];
  let recentMilestones: GuildMilestoneSummary[] = [];
  const staticItemNames: Record<number, { name: string; quality: string }> = {};
  const sentRecapByAlbumKey: Record<string, string> = {};

  if (memberIds.length > 0) {
    const [eventRows, shotRows] = await Promise.all([
      db
        .select({
          id: schema.journeyEvents.id,
          characterId: schema.journeyEvents.characterId,
          eventType: schema.journeyEvents.eventType,
          occurredAt: schema.journeyEvents.occurredAt,
          level: schema.journeyEvents.level,
          zoneName: schema.journeyEvents.zoneName,
          instanceId: schema.journeyEvents.instanceId,
          instanceName: schema.journeyEvents.instanceName,
          payload: schema.journeyEvents.payload,
        })
        .from(schema.journeyEvents)
        .where(
          and(
            inArray(schema.journeyEvents.characterId, memberIds),
            inArray(schema.journeyEvents.eventType, [
              "BOSS_KILL",
              "RARE_DROP",
              "LOOT",
              "DEATH",
              "LEVEL_UP",
              "QUEST_MILESTONE",
            ]),
          ),
        )
        .orderBy(desc(schema.journeyEvents.occurredAt))
        .limit(1200),
      db
        .select({
          id: schema.screenshots.id,
          characterId: schema.screenshots.characterId,
          eventId: schema.screenshots.eventId,
          storagePath: schema.screenshots.storagePath,
          capturedAt: schema.screenshots.capturedAt,
          caption: schema.screenshots.caption,
        })
        .from(schema.screenshots)
        .where(inArray(schema.screenshots.characterId, memberIds))
        .orderBy(desc(schema.screenshots.capturedAt))
        .limit(250),
    ]);

    mergeEvents = eventRows;

    // Collect itemIds for hydration
    const itemIds = new Set<number>();
    for (const ev of eventRows) {
      if (
        (ev.eventType === "RARE_DROP" || ev.eventType === "LOOT") &&
        typeof ev.payload?.itemId === "number" &&
        Number.isInteger(ev.payload.itemId) &&
        ev.payload.itemId > 0
      ) {
        itemIds.add(ev.payload.itemId);
      }
    }
    if (itemIds.size > 0) {
      const itemRows = await db
        .select({
          itemId: schema.staticItems.itemId,
          name: schema.staticItems.name,
          quality: schema.staticItems.quality,
        })
        .from(schema.staticItems)
        .where(inArray(schema.staticItems.itemId, Array.from(itemIds)));
      for (const it of itemRows) {
        staticItemNames[it.itemId] = { name: it.name, quality: it.quality };
      }
    }

    // Generate short-lived signed URLs for pooled screenshots
    if (shotRows.length > 0) {
      try {
        const admin = createAdminSupabaseClient();
        const paths = shotRows.map((s) => s.storagePath);
        const { data: signedList } = await admin.storage
          .from("screenshots")
          .createSignedUrls(paths, 3600);
        const signedByPath = new Map<string, string>();
        for (const item of signedList ?? []) {
          if (item.path && item.signedUrl) {
            signedByPath.set(item.path, item.signedUrl);
          }
        }
        mergeShots = shotRows
          .map((s) => {
            const url = signedByPath.get(s.storagePath);
            if (!url) return null;
            return {
              id: s.id,
              characterId: s.characterId,
              eventId: s.eventId,
              capturedAt: s.capturedAt,
              caption: s.caption,
              signedUrl: url,
            };
          })
          .filter((s): s is MergeScreenshotInput => s !== null);
      } catch {
        // Gracefully degrade if storage signing is unavailable
      }
    }

    // Recent milestones sidebar
    recentMilestones = eventRows
      .filter(
        (ev) =>
          ev.eventType === "LEVEL_UP" ||
          ev.eventType === "DEATH" ||
          ev.eventType === "BOSS_KILL",
      )
      .slice(0, 18)
      .flatMap((ev) => {
        const m = memberById.get(ev.characterId);
        if (!m) return [];
        const sharePath =
          m.isPublic && m.bnetVerifiedOwner ? `/c/${m.region}/${m.slug}` : `/c/s/${m.shareId}`;
        const killerName =
          typeof ev.payload?.killerName === "string" && ev.payload.killerName
            ? ev.payload.killerName
            : typeof ev.payload?.encounterName === "string" && ev.payload.encounterName
              ? ev.payload.encounterName
              : null;
        return [
          {
            id: ev.id,
            eventType: ev.eventType,
            occurredAt: ev.occurredAt.toISOString(),
            level: ev.level,
            zoneName: ev.zoneName ?? ev.instanceName,
            killerName,
            character: {
              firstName: m.firstName,
              surname: m.surname,
              classFile: m.classFile,
              sharePath,
            },
          },
        ];
      });
  }

  if (museumRow) {
    const recapRows = await db
      .select({
        albumKey: schema.guildRecapLogs.albumKey,
        sentAt: schema.guildRecapLogs.sentAt,
      })
      .from(schema.guildRecapLogs)
      .where(
        and(
          eq(schema.guildRecapLogs.guildMuseumId, museumRow.id),
          eq(schema.guildRecapLogs.status, "sent"),
        ),
      );
    for (const r of recapRows) {
      sentRecapByAlbumKey[r.albumKey] = r.sentAt.toISOString();
    }
  }

  const merged = mergeGuildRaidNights({
    guildKey: `${region}:${factionSlug}:${guildSlug}`,
    members: members.map((m) => ({
      id: m.id,
      firstName: m.firstName,
      surname: m.surname,
      classFile: m.classFile,
      isHardcore: m.isHardcore,
      sharePath:
        m.isPublic && m.bnetVerifiedOwner ? `/c/${m.region}/${m.slug}` : `/c/s/${m.shareId}`,
    })),
    events: mergeEvents,
    screenshots: mergeShots,
    staticItemNames,
    sentRecapByAlbumKey,
  });

  // Apply Free Guild Hall vs Guild Museum Plan caps
  const visibleAlbums = isMuseumPro
    ? merged.albums
    : merged.albums.slice(0, FREE_GUILD_MAX_ALBUMS).map((album) => ({
        ...album,
        pooledPhotos: album.pooledPhotos.slice(0, FREE_GUILD_MAX_PHOTOS_PER_ALBUM),
      }));
  const albumsTruncatedByTier = !isMuseumPro && merged.albums.length > FREE_GUILD_MAX_ALBUMS;

  const isOfficer = viewerRole === "gm" || viewerRole === "officer";
  let adminMeta: GuildMuseumAdminMeta | null = null;
  if (museumRow && isOfficer) {
    let maskedWebhookUrl: string | null = null;
    if (museumRow.discordWebhookUrlEncrypted) {
      try {
        const plain = decryptSecret(
          museumRow.discordWebhookUrlEncrypted,
          getTokenEncryptionKey(),
        );
        maskedWebhookUrl = maskDiscordWebhookUrl(plain);
      } catch {
        maskedWebhookUrl = "https://discord.com/api/webhooks/••••/••••";
      }
    }
    adminMeta = {
      discordChannelLabel: museumRow.discordChannelLabel,
      discordAutoRecap: museumRow.discordAutoRecap,
      webhookConfigured: Boolean(museumRow.discordWebhookUrlEncrypted),
      maskedWebhookUrl,
    };
  }

  const museumPublic: GuildMuseumPublicMeta | null = museumRow
    ? {
        id: museumRow.id,
        planTier: isMuseumPro ? "guild_museum" : "free",
        isMuseumPro,
        isPrivate: museumRow.isPrivate,
        bannerUrl: museumRow.bannerUrl,
        motto: museumRow.motto,
        accentColor: museumRow.accentColor,
      }
    : null;

  const classBreakdown = Array.from(classCounts.entries())
    .map(([classFile, count]) => ({ classFile, count }))
    .sort((a, b) => b.count - a.count || a.classFile.localeCompare(b.classFile));

  return {
    status: "ok",
    data: {
      region,
      faction: factionSlug,
      guildName,
      guildSlug,
      museum: museumPublic,
      adminMeta,
      viewerRole,
      canClaim: !museumRow && viewerOwnsGuildChar,
      livingMembers,
      fallenMembers,
      raidNightAlbums: visibleAlbums,
      totalAlbumsAvailable: merged.albums.length,
      albumsTruncatedByTier,
      stats: {
        memberCount: members.length,
        livingCount: livingMembers.length,
        fallenCount: fallenMembers.length,
        avgLevel: members.length > 0 ? Math.round(levelSum / members.length) : 0,
        maxLevel,
        totalPlayedSeconds,
        hardcoreAlive,
        totalBossKills: merged.totalBossKills,
        totalPooledPhotos: merged.totalPooledPhotos,
      },
      classBreakdown,
      bossKillCountsByCharId: merged.bossKillCountsByCharId,
      recentMilestones,
    },
  };
}

/**
 * Resolves 2-segment shorthand URLs (`/g/[region-or-realm]/[guild_slug]`) without
 * colliding with `/g/[region]/[faction]/[guild_slug]`.
 */
export async function resolveTwoSegmentGuild(
  regionOrRealm: string,
  guildSlugRaw: string,
): Promise<
  Array<{
    region: string;
    faction: "alliance" | "horde" | "neutral";
    guildName: string;
    guildSlug: string;
    memberCount: number;
    isPrivate: boolean;
  }>
> {
  const normalizedPrefix = regionOrRealm.trim().toLowerCase().split("-")[0] ?? "";
  if (!["us", "eu", "kr", "tw"].includes(normalizedPrefix)) {
    return [];
  }
  const guildSlug = guildSlugRaw.trim().toLowerCase();
  const db = getDb();

  const rows = await db
    .select({
      region: schema.characters.region,
      faction: sql<string>`lower(${schema.characters.faction})`,
      guildSlug: schema.characters.guildSlug,
      guildName: sql<string>`max(${schema.characters.guildName})`,
      memberCount: sql<number>`count(*)::int`,
      isPrivate: sql<boolean>`coalesce(bool_or(${schema.guildMuseums.isPrivate}), false)`,
    })
    .from(schema.characters)
    .leftJoin(
      schema.guildMuseums,
      and(
        eq(schema.guildMuseums.region, schema.characters.region),
        eq(schema.guildMuseums.faction, sql`lower(${schema.characters.faction})`),
        eq(schema.guildMuseums.guildSlug, schema.characters.guildSlug),
      ),
    )
    .where(
      and(
        eq(schema.characters.region, normalizedPrefix),
        eq(schema.characters.guildSlug, guildSlug),
        eq(schema.characters.isPublic, true),
        eq(schema.characters.guildOptIn, true),
      ),
    )
    .groupBy(
      schema.characters.region,
      sql`lower(${schema.characters.faction})`,
      schema.characters.guildSlug,
    );

  return rows
    .filter((r): r is typeof r & { guildSlug: string } => Boolean(r.guildSlug))
    .map((r) => {
      const isPrivate = Boolean(r.isPrivate);
      return {
        region: r.region,
        faction: normalizeFactionSlug(r.faction),
        guildName: r.guildName || r.guildSlug,
        guildSlug: r.guildSlug,
        memberCount: isPrivate ? 0 : Number(r.memberCount ?? 0),
        isPrivate,
      };
    });
}
