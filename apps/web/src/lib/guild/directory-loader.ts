import { and, eq, isNotNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { isGuildMuseumSubscriptionActive } from "@/lib/billing/entitlements";
import {
  buildGuildChroniclePath,
  normalizeFactionSlug,
} from "@/lib/community/slugs";

export interface GuildDirectoryEntry {
  region: string;
  faction: "alliance" | "horde" | "neutral";
  guildSlug: string;
  guildName: string;
  memberCount: number;
  isClaimed: boolean;
  isMuseumPro: boolean;
  isPrivate: boolean;
  motto: string | null;
  accentColor: string | null;
  viewerRole: "gm" | "officer" | "member" | null;
  href: string;
}

function makeKey(region: string, faction: string, guildSlug: string): string {
  return `${region.toLowerCase()}:${normalizeFactionSlug(faction)}:${guildSlug.toLowerCase()}`;
}

function compareEntries(a: GuildDirectoryEntry, b: GuildDirectoryEntry): number {
  if (a.isMuseumPro !== b.isMuseumPro) return a.isMuseumPro ? -1 : 1;
  if (a.isClaimed !== b.isClaimed) return a.isClaimed ? -1 : 1;
  if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
  return a.guildName.localeCompare(b.guildName);
}

/**
 * Loads the Guild Museums & Halls directory:
 * - `myGuilds`: all guilds the signed-in user owns characters in or holds a Guild Museum role for
 *   (including private/unclaimed guilds).
 * - `publicGuilds`: all non-private claimed Guild Museums and opted-in public Guild Halls.
 */
export async function loadGuildDirectory(viewerUserId: string | null): Promise<{
  myGuilds: GuildDirectoryEntry[];
  publicGuilds: GuildDirectoryEntry[];
}> {
  const db = getDb();

  const [museumRows, publicGuildRows] = await Promise.all([
    db
      .select({
        id: schema.guildMuseums.id,
        region: schema.guildMuseums.region,
        faction: schema.guildMuseums.faction,
        guildSlug: schema.guildMuseums.guildSlug,
        guildName: schema.guildMuseums.guildName,
        ownerUserId: schema.guildMuseums.ownerUserId,
        planTier: schema.guildMuseums.planTier,
        subscriptionStatus: schema.guildMuseums.subscriptionStatus,
        subscriptionCurrentPeriodEnd: schema.guildMuseums.subscriptionCurrentPeriodEnd,
        isPrivate: schema.guildMuseums.isPrivate,
        motto: schema.guildMuseums.motto,
        accentColor: schema.guildMuseums.accentColor,
      })
      .from(schema.guildMuseums),
    db
      .select({
        region: schema.characters.region,
        faction: sql<string>`lower(${schema.characters.faction})`,
        guildSlug: schema.characters.guildSlug,
        guildName: sql<string>`max(${schema.characters.guildName})`,
        memberCount: sql<number>`count(*)::int`,
      })
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.isPublic, true),
          eq(schema.characters.guildOptIn, true),
          isNotNull(schema.characters.guildSlug),
        ),
      )
      .groupBy(
        schema.characters.region,
        sql`lower(${schema.characters.faction})`,
        schema.characters.guildSlug,
      ),
  ]);

  const museumByKey = new Map<string, (typeof museumRows)[number]>();
  const museumById = new Map<string, (typeof museumRows)[number]>();
  for (const m of museumRows) {
    const key = makeKey(m.region, m.faction, m.guildSlug);
    museumByKey.set(key, m);
    museumById.set(m.id, m);
  }

  const publicCountByKey = new Map<string, { guildName: string; memberCount: number }>();
  for (const row of publicGuildRows) {
    if (!row.guildSlug) continue;
    const key = makeKey(row.region, row.faction, row.guildSlug);
    publicCountByKey.set(key, {
      guildName: row.guildName || row.guildSlug,
      memberCount: Number(row.memberCount ?? 0),
    });
  }

  const roleByKey = new Map<string, "gm" | "officer" | "member">();
  const myGuildMap = new Map<string, GuildDirectoryEntry>();

  if (viewerUserId) {
    const [memberRows, ownedGuildRows] = await Promise.all([
      db
        .select({
          guildMuseumId: schema.guildMuseumMembers.guildMuseumId,
          role: schema.guildMuseumMembers.role,
        })
        .from(schema.guildMuseumMembers)
        .where(eq(schema.guildMuseumMembers.userId, viewerUserId)),
      db
        .select({
          region: schema.characters.region,
          faction: sql<string>`lower(${schema.characters.faction})`,
          guildSlug: schema.characters.guildSlug,
          guildName: sql<string>`max(${schema.characters.guildName})`,
        })
        .from(schema.characters)
        .where(
          and(
            eq(schema.characters.userId, viewerUserId),
            isNotNull(schema.characters.guildSlug),
          ),
        )
        .groupBy(
          schema.characters.region,
          sql`lower(${schema.characters.faction})`,
          schema.characters.guildSlug,
        ),
    ]);

    for (const m of museumRows) {
      if (m.ownerUserId === viewerUserId) {
        roleByKey.set(makeKey(m.region, m.faction, m.guildSlug), "gm");
      }
    }

    for (const mr of memberRows) {
      const museum = museumById.get(mr.guildMuseumId);
      if (!museum) continue;
      const key = makeKey(museum.region, museum.faction, museum.guildSlug);
      const role =
        mr.role === "gm" || mr.role === "officer" || mr.role === "member"
          ? mr.role
          : "member";
      const existing = roleByKey.get(key);
      if (!existing || (role === "gm" && existing !== "gm") || (role === "officer" && existing === "member")) {
        roleByKey.set(key, role);
      }
      if (!myGuildMap.has(key)) {
        const pub = publicCountByKey.get(key);
        const faction = normalizeFactionSlug(museum.faction);
        myGuildMap.set(key, {
          region: museum.region.toLowerCase(),
          faction,
          guildSlug: museum.guildSlug.toLowerCase(),
          guildName: museum.guildName || pub?.guildName || museum.guildSlug,
          memberCount: pub?.memberCount ?? 0,
          isClaimed: true,
          isMuseumPro: isGuildMuseumSubscriptionActive(museum),
          isPrivate: museum.isPrivate,
          motto: museum.motto,
          accentColor: museum.accentColor,
          viewerRole: roleByKey.get(key) ?? role,
          href: buildGuildChroniclePath(museum.region, faction, museum.guildSlug),
        });
      }
    }

    for (const row of ownedGuildRows) {
      if (!row.guildSlug) continue;
      const key = makeKey(row.region, row.faction, row.guildSlug);
      const museum = museumByKey.get(key);
      const pub = publicCountByKey.get(key);
      const faction = normalizeFactionSlug(row.faction);
      const viewerRole = roleByKey.get(key) ?? (museum ? "member" : null);

      myGuildMap.set(key, {
        region: row.region.toLowerCase(),
        faction,
        guildSlug: row.guildSlug.toLowerCase(),
        guildName: museum?.guildName ?? pub?.guildName ?? row.guildName ?? row.guildSlug,
        memberCount: pub?.memberCount ?? 0,
        isClaimed: Boolean(museum),
        isMuseumPro: museum ? isGuildMuseumSubscriptionActive(museum) : false,
        isPrivate: Boolean(museum?.isPrivate),
        motto: museum?.motto ?? null,
        accentColor: museum?.accentColor ?? null,
        viewerRole,
        href: buildGuildChroniclePath(row.region, faction, row.guildSlug),
      });
    }
  }

  const publicGuildMap = new Map<string, GuildDirectoryEntry>();

  for (const m of museumRows) {
    if (m.isPrivate) continue;
    const key = makeKey(m.region, m.faction, m.guildSlug);
    const pub = publicCountByKey.get(key);
    const faction = normalizeFactionSlug(m.faction);
    publicGuildMap.set(key, {
      region: m.region.toLowerCase(),
      faction,
      guildSlug: m.guildSlug.toLowerCase(),
      guildName: m.guildName || pub?.guildName || m.guildSlug,
      memberCount: pub?.memberCount ?? 0,
      isClaimed: true,
      isMuseumPro: isGuildMuseumSubscriptionActive(m),
      isPrivate: false,
      motto: m.motto,
      accentColor: m.accentColor,
      viewerRole: roleByKey.get(key) ?? null,
      href: buildGuildChroniclePath(m.region, faction, m.guildSlug),
    });
  }

  for (const row of publicGuildRows) {
    if (!row.guildSlug) continue;
    const key = makeKey(row.region, row.faction, row.guildSlug);
    const museum = museumByKey.get(key);
    if (museum?.isPrivate) continue;
    if (publicGuildMap.has(key)) continue;
    const faction = normalizeFactionSlug(row.faction);
    publicGuildMap.set(key, {
      region: row.region.toLowerCase(),
      faction,
      guildSlug: row.guildSlug.toLowerCase(),
      guildName: row.guildName || row.guildSlug,
      memberCount: Number(row.memberCount ?? 0),
      isClaimed: false,
      isMuseumPro: false,
      isPrivate: false,
      motto: null,
      accentColor: null,
      viewerRole: roleByKey.get(key) ?? null,
      href: buildGuildChroniclePath(row.region, faction, row.guildSlug),
    });
  }

  return {
    myGuilds: Array.from(myGuildMap.values()).sort(compareEntries),
    publicGuilds: Array.from(publicGuildMap.values()).sort(compareEntries),
  };
}
