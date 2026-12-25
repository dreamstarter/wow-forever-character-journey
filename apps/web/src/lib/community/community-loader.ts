import { and, asc, desc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { enrichRosterRows } from "@/lib/chronicle/load-chronicle";
import { publicDirectoryCharacterWhere } from "@/lib/chronicle/predicates";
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
    .where(and(eq(schema.characters.userId, profile.id), publicDirectoryCharacterWhere()))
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
