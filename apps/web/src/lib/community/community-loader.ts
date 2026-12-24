import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Region } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
import { enrichRosterRows } from "@/lib/chronicle/load-chronicle";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import {
  buildGuildChroniclePath,
  normalizeFactionSlug,
} from "./slugs";

export interface PublicRosterPayload {
  profile: {
    publicHandle: string;
    displayName: string;
    publicBio: string | null;
    createdAt: string;
  };
  characters: RosterCharacterSummary[];
  stats: {
    totalCharacters: number;
    totalPlayedSeconds: number;
    highestLevel: number;
    hardcoreAlive: number;
    hardcoreFallen: number;
  };
  guilds: Array<{
    guildName: string;
    guildSlug: string;
    region: string;
    faction: string;
    href: string;
  }>;
}

export interface GuildMilestoneSummary {
  id: string;
  eventType: string;
  occurredAt: string;
  level: number;
  zoneName: string | null;
  killerName: string | null;
  character: {
    firstName: string;
    surname: string;
    classFile: string;
    sharePath: string;
  };
}

export interface GuildChroniclePayload {
  region: string;
  faction: "alliance" | "horde" | "neutral";
  guildName: string;
  guildSlug: string;
  livingMembers: RosterCharacterSummary[];
  fallenMembers: RosterCharacterSummary[];
  stats: {
    memberCount: number;
    livingCount: number;
    fallenCount: number;
    avgLevel: number;
    maxLevel: number;
    totalPlayedSeconds: number;
    hardcoreAlive: number;
  };
  classBreakdown: Array<{ classFile: string; count: number }>;
  recentMilestones: GuildMilestoneSummary[];
}

export interface ActiveGuildListing {
  region: string;
  faction: "alliance" | "horde" | "neutral";
  guildName: string;
  guildSlug: string;
  memberCount: number;
  maxLevel: number;
  fallenCount: number;
  href: string;
}

/**
 * Loads an opted-in public user roster (`/u/[handle]`).
 * Projects ONLY safe public profile columns (never emails, Battle.net tokens, or account IDs).
 */
export async function loadPublicUserRoster(
  rawHandle: string,
): Promise<PublicRosterPayload | null> {
  const handle = rawHandle.trim().toLowerCase();
  if (!handle) return null;

  const db = getDb();
  const [profile] = await db
    .select({
      id: schema.profiles.id,
      displayName: schema.profiles.displayName,
      publicHandle: schema.profiles.publicHandle,
      publicRosterEnabled: schema.profiles.publicRosterEnabled,
      publicBio: schema.profiles.publicBio,
      createdAt: schema.profiles.createdAt,
    })
    .from(schema.profiles)
    .where(
      and(
        eq(schema.profiles.publicHandle, handle),
        eq(schema.profiles.publicRosterEnabled, true),
      ),
    )
    .limit(1);

  if (!profile || !profile.publicHandle) {
    return null;
  }

  const charRows = await db
    .select()
    .from(schema.characters)
    .where(
      and(
        eq(schema.characters.userId, profile.id),
        eq(schema.characters.isPublic, true),
        eq(schema.characters.allowDirectoryListing, true),
      ),
    )
    .orderBy(desc(schema.characters.currentLevel), asc(schema.characters.firstName));

  const characters = await enrichRosterRows(charRows);

  const guildMap = new Map<
    string,
    { guildName: string; guildSlug: string; region: string; faction: string; href: string }
  >();
  let totalPlayedSeconds = 0;
  let highestLevel = 0;
  let hardcoreAlive = 0;
  let hardcoreFallen = 0;

  for (const c of characters) {
    totalPlayedSeconds += c.totalPlayedSeconds;
    if (c.currentLevel > highestLevel) {
      highestLevel = c.currentLevel;
    }
    if (c.isHardcore) {
      if (c.hcStatus === "fallen") {
        hardcoreFallen += 1;
      } else {
        hardcoreAlive += 1;
      }
    }
    if (c.guildName && c.guildSlug && c.guildOptIn) {
      const key = `${c.region}:${normalizeFactionSlug(c.faction)}:${c.guildSlug}`;
      if (!guildMap.has(key)) {
        guildMap.set(key, {
          guildName: c.guildName,
          guildSlug: c.guildSlug,
          region: c.region,
          faction: c.faction,
          href: buildGuildChroniclePath(c.region, c.faction, c.guildSlug),
        });
      }
    }
  }

  return {
    profile: {
      publicHandle: profile.publicHandle,
      displayName: profile.displayName?.trim() || `@${profile.publicHandle}`,
      publicBio: profile.publicBio,
      createdAt: profile.createdAt.toISOString(),
    },
    characters,
    stats: {
      totalCharacters: characters.length,
      totalPlayedSeconds,
      highestLevel,
      hardcoreAlive,
      hardcoreFallen,
    },
    guilds: Array.from(guildMap.values()),
  };
}

/**
 * Loads a realmless Guild Chronicle (`/g/[region]/[faction]/[guild_slug]`) containing
 * only members who opted into `is_public = true AND guild_opt_in = true`.
 */
export async function loadGuildChronicle(params: {
  region: Region;
  faction: string;
  guildSlug: string;
}): Promise<GuildChroniclePayload | null> {
  const region = params.region.toLowerCase();
  const factionSlug = normalizeFactionSlug(params.faction);
  const guildSlug = params.guildSlug.toLowerCase();

  const db = getDb();
  const rows = await db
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

  if (rows.length === 0) {
    return null;
  }

  const members = await enrichRosterRows(rows);
  const guildName = members[0]!.guildName ?? guildSlug;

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
      if (m.isHardcore) {
        hardcoreAlive += 1;
      }
    }
  }

  const memberById = new Map(members.map((m) => [m.id, m]));
  const memberIds = members.map((m) => m.id);

  const milestoneRows = await db
    .select({
      id: schema.journeyEvents.id,
      characterId: schema.journeyEvents.characterId,
      eventType: schema.journeyEvents.eventType,
      occurredAt: schema.journeyEvents.occurredAt,
      level: schema.journeyEvents.level,
      zoneName: schema.journeyEvents.zoneName,
      payload: schema.journeyEvents.payload,
    })
    .from(schema.journeyEvents)
    .where(
      and(
        inArray(schema.journeyEvents.characterId, memberIds),
        inArray(schema.journeyEvents.eventType, ["LEVEL_UP", "DEATH"]),
      ),
    )
    .orderBy(desc(schema.journeyEvents.occurredAt))
    .limit(18);

  const recentMilestones: GuildMilestoneSummary[] = [];
  for (const ev of milestoneRows) {
    const member = memberById.get(ev.characterId);
    if (!member) continue;
    const rawKiller = ev.payload?.killerName;
    const sharePath =
      member.isPublic && member.bnetVerifiedOwner
        ? `/c/${member.region}/${member.slug}`
        : `/c/s/${member.shareId}`;

    recentMilestones.push({
      id: ev.id,
      eventType: ev.eventType,
      occurredAt: ev.occurredAt.toISOString(),
      level: ev.level,
      zoneName: ev.zoneName,
      killerName: typeof rawKiller === "string" && rawKiller ? rawKiller : null,
      character: {
        firstName: member.firstName,
        surname: member.surname,
        classFile: member.classFile,
        sharePath,
      },
    });
  }

  const classBreakdown = Array.from(classCounts.entries())
    .map(([classFile, count]) => ({ classFile, count }))
    .sort((a, b) => b.count - a.count || a.classFile.localeCompare(b.classFile));

  return {
    region,
    faction: factionSlug,
    guildName,
    guildSlug,
    livingMembers,
    fallenMembers,
    stats: {
      memberCount: members.length,
      livingCount: livingMembers.length,
      fallenCount: fallenMembers.length,
      avgLevel: Math.round(levelSum / members.length),
      maxLevel,
      totalPlayedSeconds,
      hardcoreAlive,
    },
    classBreakdown,
    recentMilestones,
  };
}

/**
 * Lists top active opted-in public Guild Chronicles for community discovery.
 */
export async function listActivePublicGuilds(limit = 12): Promise<ActiveGuildListing[]> {
  const db = getDb();
  const rows = await db
    .select({
      region: schema.characters.region,
      faction: sql<string>`lower(${schema.characters.faction})`,
      guildSlug: schema.characters.guildSlug,
      guildName: sql<string>`max(${schema.characters.guildName})`,
      memberCount: sql<number>`count(*)::int`,
      maxLevel: sql<number>`max(${schema.characters.currentLevel})::int`,
      fallenCount: sql<number>`count(*) filter (where ${schema.characters.isHardcore} = true and ${schema.characters.hcStatus} = 'fallen')::int`,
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
        eq(schema.characters.isPublic, true),
        eq(schema.characters.guildOptIn, true),
        isNotNull(schema.characters.guildSlug),
        or(isNull(schema.guildMuseums.isPrivate), eq(schema.guildMuseums.isPrivate, false)),
      ),
    )
    .groupBy(
      schema.characters.region,
      sql`lower(${schema.characters.faction})`,
      schema.characters.guildSlug,
    )
    .orderBy(desc(sql`count(*)`), desc(sql`max(${schema.characters.currentLevel})`))
    .limit(limit);

  return rows
    .filter((r): r is typeof r & { guildSlug: string } => Boolean(r.guildSlug))
    .map((r) => {
      const faction = normalizeFactionSlug(r.faction);
      return {
        region: r.region,
        faction,
        guildName: r.guildName || r.guildSlug,
        guildSlug: r.guildSlug,
        memberCount: Number(r.memberCount ?? 0),
        maxLevel: Number(r.maxLevel ?? 1),
        fallenCount: Number(r.fallenCount ?? 0),
        href: buildGuildChroniclePath(r.region, faction, r.guildSlug),
      };
    });
}
