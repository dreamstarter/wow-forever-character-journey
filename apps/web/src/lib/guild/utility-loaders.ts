import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { rollupDuelStats } from "@hearth-and-trail/shared/canonical";
import * as schema from "@/db/schema";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import { getChronicleSharePath } from "@/lib/format/wow";
import { mergeEncounterAttempts, type MergeMemberInput } from "./merge-engine";
import type {
  GuildAttunementMemberRow,
  GuildAttunementRaidDef,
  GuildAttunementsPayload,
  GuildCraftersPayload,
  GuildDuelistEntry,
  GuildDuelistsPayload,
  GuildInstanceRunSplitItem,
  GuildInstanceRunSummary,
  GuildProgressionPayload,
  GuildRecipeDirectoryItem,
} from "./types";

const RAID_ATTUNEMENT_CATALOG: Array<{ key: string; label: string; shortLabel: string }> = [
  { key: "molten_core", label: "Molten Core", shortLabel: "MC" },
  { key: "onyxia", label: "Onyxia's Lair", shortLabel: "Onyxia" },
  { key: "bwl", label: "Blackwing Lair", shortLabel: "BWL" },
  { key: "aq_scepter", label: "Ahn'Qiraj Gate", shortLabel: "AQ" },
  { key: "naxxramas", label: "Naxxramas", shortLabel: "Naxx" },
];

export function toMergeMembers(members: RosterCharacterSummary[]): MergeMemberInput[] {
  return members.map((m) => ({
    id: m.id,
    firstName: m.firstName,
    surname: m.surname,
    classFile: m.classFile,
    isHardcore: m.isHardcore,
    sharePath: getChronicleSharePath(m),
  }));
}

/**
 * Loads deduplicated boss pulls/wipes and dungeon/raid clear-time splits for a guild.
 * Server-gates full breakdown arrays behind `isMuseumPro`.
 */
export async function loadGuildProgression(
  db: PostgresJsDatabase<typeof schema>,
  memberIds: string[],
  members: RosterCharacterSummary[],
  isMuseumPro: boolean,
): Promise<GuildProgressionPayload> {
  if (memberIds.length === 0) {
    return {
      unlocked: isMuseumPro,
      totalAttempts: 0,
      totalWipes: 0,
      totalRuns: 0,
      bosses: [],
      recentRuns: [],
    };
  }

  const [attemptRows, runRows] = await Promise.all([
    db
      .select()
      .from(schema.encounterAttempts)
      .where(inArray(schema.encounterAttempts.characterId, memberIds))
      .orderBy(desc(schema.encounterAttempts.occurredAt))
      .limit(1000)
      .catch(() => []),
    db
      .select()
      .from(schema.instanceRuns)
      .where(inArray(schema.instanceRuns.characterId, memberIds))
      .orderBy(desc(schema.instanceRuns.endedAt))
      .limit(150)
      .catch(() => []),
  ]);

  const merged = mergeEncounterAttempts({
    members: toMergeMembers(members),
    attempts: attemptRows.map((row) => ({
      id: row.id,
      characterId: row.characterId,
      encounterId: row.encounterId,
      encounterName: row.encounterName,
      instanceId: row.instanceId,
      instanceName: row.instanceName,
      success: row.success,
      durationSeconds: row.durationSeconds,
      pullIndex: row.pullIndex,
      occurredAt: row.occurredAt,
      party: row.party,
    })),
  });

  if (!isMuseumPro) {
    return {
      unlocked: false,
      totalAttempts: merged.totalAttempts,
      totalWipes: merged.totalWipes,
      totalRuns: runRows.length,
      bosses: [],
      recentRuns: [],
    };
  }

  const memberById = new Map(members.map((m) => [m.id, m]));
  const recentRuns: GuildInstanceRunSummary[] = runRows.flatMap((row) => {
    const member = memberById.get(row.characterId);
    if (!member) return [];
    const splitsRaw = Array.isArray(row.splits) ? row.splits : [];
    const splits: GuildInstanceRunSplitItem[] = splitsRaw
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
      .map((s) => ({
        bossName: typeof s.bossName === "string" ? s.bossName : "Boss",
        encounterId:
          typeof s.encounterId === "number" && Number.isInteger(s.encounterId)
            ? s.encounterId
            : null,
        splitSeconds:
          typeof s.splitSeconds === "number" && Number.isFinite(s.splitSeconds)
            ? Math.max(0, Math.floor(s.splitSeconds))
            : 0,
        fightSeconds:
          typeof s.fightSeconds === "number" && Number.isFinite(s.fightSeconds)
            ? Math.max(0, Math.floor(s.fightSeconds))
            : null,
      }));

    return [
      {
        id: row.id,
        characterName: `${member.firstName} ${member.surname}`.trim(),
        characterClass: member.classFile,
        characterSharePath: getChronicleSharePath(member),
        instanceName: row.instanceName,
        endedAt: row.endedAt.toISOString(),
        durationSeconds: row.durationSeconds,
        deathCount: row.deathCount,
        bossCount: row.bossCount,
        deathless: row.deathless,
        splits,
      },
    ];
  });

  return {
    unlocked: true,
    totalAttempts: merged.totalAttempts,
    totalWipes: merged.totalWipes,
    totalRuns: recentRuns.length,
    bosses: merged.bosses,
    recentRuns: recentRuns.slice(0, 50),
  };
}

/**
 * Loads the searchable Guild Crafter Directory across guild-opted-in characters.
 * Server-gates full recipe list behind `isMuseumPro`.
 */
export async function loadGuildCrafters(
  db: PostgresJsDatabase<typeof schema>,
  memberIds: string[],
  members: RosterCharacterSummary[],
  isMuseumPro: boolean,
  filters?: { query?: string; profession?: string },
): Promise<GuildCraftersPayload> {
  if (memberIds.length === 0) {
    return {
      unlocked: isMuseumPro,
      totalRecipes: 0,
      professions: [],
      recipes: [],
    };
  }

  const rows = await db
    .select()
    .from(schema.characterRecipes)
    .where(inArray(schema.characterRecipes.characterId, memberIds))
    .limit(2000)
    .catch(() => []);

  const memberById = new Map(members.map((m) => [m.id, m]));
  const profSet = new Set<string>();
  const grouped = new Map<string, GuildRecipeDirectoryItem>();

  for (const row of rows) {
    const member = memberById.get(row.characterId);
    if (!member) continue;
    profSet.add(row.professionName);
    const key = `${row.professionName.toLowerCase()}:${row.recipeId}`;
    let item = grouped.get(key);
    if (!item) {
      item = {
        professionName: row.professionName,
        recipeId: row.recipeId,
        itemId: row.itemId,
        recipeName: row.recipeName,
        category: row.category,
        quality: row.quality,
        crafters: [],
      };
      grouped.set(key, item);
    }
    if (!item.crafters.some((c) => c.characterId === member.id)) {
      item.crafters.push({
        characterId: member.id,
        name: `${member.firstName} ${member.surname}`.trim(),
        classFile: member.classFile,
        sharePath: getChronicleSharePath(member),
        lastSyncedAt: member.lastAddonSyncAt,
      });
    }
  }

  const professions = Array.from(profSet).sort((a, b) => a.localeCompare(b));
  const totalRecipes = grouped.size;

  if (!isMuseumPro) {
    return {
      unlocked: false,
      totalRecipes,
      professions,
      recipes: [],
    };
  }

  const q = filters?.query?.trim().toLowerCase() ?? "";
  const profFilter = filters?.profession?.trim().toLowerCase() ?? "";

  const recipes = Array.from(grouped.values())
    .filter((item) => {
      if (profFilter && profFilter !== "all" && item.professionName.toLowerCase() !== profFilter) {
        return false;
      }
      if (q) {
        const matchesName = item.recipeName.toLowerCase().includes(q);
        const matchesProf = item.professionName.toLowerCase().includes(q);
        const matchesCrafter = item.crafters.some((c) => c.name.toLowerCase().includes(q));
        if (!matchesName && !matchesProf && !matchesCrafter) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const qa = a.quality ?? 0;
      const qb = b.quality ?? 0;
      if (qb !== qa) return qb - qa;
      return a.recipeName.localeCompare(b.recipeName);
    });

  return {
    unlocked: true,
    totalRecipes,
    professions,
    recipes: recipes.slice(0, 500),
  };
}

/**
 * Loads the roster-wide Raid Attunement & Readiness Matrix.
 * Server-gates member-by-member matrix rows behind `isMuseumPro`.
 */
export async function loadGuildAttunements(
  db: PostgresJsDatabase<typeof schema>,
  memberIds: string[],
  members: RosterCharacterSummary[],
  isMuseumPro: boolean,
): Promise<GuildAttunementsPayload> {
  if (memberIds.length === 0) {
    return {
      unlocked: isMuseumPro,
      totalAttunedChecks: 0,
      raids: RAID_ATTUNEMENT_CATALOG.map((r) => ({
        ...r,
        completedCount: 0,
        totalMembers: 0,
        readyPct: 0,
      })),
      members: [],
    };
  }

  const rows = await db
    .select()
    .from(schema.characterAttunements)
    .where(inArray(schema.characterAttunements.characterId, memberIds))
    .catch(() => []);

  const byChar = new Map<string, Record<string, { completed: boolean; source: string | null }>>();
  let totalAttunedChecks = 0;

  for (const row of rows) {
    if (row.completed) totalAttunedChecks += 1;
    let map = byChar.get(row.characterId);
    if (!map) {
      map = {};
      byChar.set(row.characterId, map);
    }
    map[row.attunementKey] = { completed: row.completed, source: row.source };
  }

  const totalMembers = members.length;
  const raids: GuildAttunementRaidDef[] = RAID_ATTUNEMENT_CATALOG.map((def) => {
    let completedCount = 0;
    for (const m of members) {
      if (byChar.get(m.id)?.[def.key]?.completed) {
        completedCount += 1;
      }
    }
    return {
      ...def,
      completedCount,
      totalMembers,
      readyPct: totalMembers > 0 ? Math.round((completedCount / totalMembers) * 100) : 0,
    };
  });

  if (!isMuseumPro) {
    return {
      unlocked: false,
      totalAttunedChecks,
      raids,
      members: [],
    };
  }

  const memberRows: GuildAttunementMemberRow[] = members.map((m) => ({
    characterId: m.id,
    name: `${m.firstName} ${m.surname}`.trim(),
    classFile: m.classFile,
    level: m.currentLevel,
    sharePath: getChronicleSharePath(m),
    statuses: byChar.get(m.id) ?? {},
  }));

  return {
    unlocked: true,
    totalAttunedChecks,
    raids,
    members: memberRows,
  };
}

/**
 * Loads the Guild Duelist Leaderboard across opted-in members.
 * Server-gates ranked rows behind `isMuseumPro`.
 */
export async function loadGuildDuelists(
  db: PostgresJsDatabase<typeof schema>,
  memberIds: string[],
  members: RosterCharacterSummary[],
  isMuseumPro: boolean,
): Promise<GuildDuelistsPayload> {
  if (memberIds.length === 0) {
    return {
      unlocked: isMuseumPro,
      totalDuels: 0,
      totalDuelists: 0,
      leaderboard: [],
    };
  }

  const rows = await db
    .select()
    .from(schema.characterDuels)
    .where(inArray(schema.characterDuels.characterId, memberIds))
    .limit(2000)
    .catch(() => []);

  const byChar = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = byChar.get(row.characterId) ?? [];
    list.push(row);
    byChar.set(row.characterId, list);
  }

  const totalDuels = rows.length;
  const totalDuelists = byChar.size;

  if (!isMuseumPro) {
    return {
      unlocked: false,
      totalDuels,
      totalDuelists,
      leaderboard: [],
    };
  }

  const memberById = new Map(members.map((m) => [m.id, m]));
  const leaderboard: GuildDuelistEntry[] = [];

  for (const [charId, charDuels] of byChar.entries()) {
    const member = memberById.get(charId);
    if (!member) continue;
    const stats = rollupDuelStats(
      charDuels.map((d) => ({
        outcome: (d.outcome === "loss" ? "loss" : "win") as "win" | "loss",
        opponentName: d.opponentName,
        opponentClass: d.opponentClass,
        occurredAt: d.occurredAt,
      })),
    );
    leaderboard.push({
      characterId: charId,
      name: `${member.firstName} ${member.surname}`.trim(),
      classFile: member.classFile,
      sharePath: getChronicleSharePath(member),
      wins: stats.wins,
      losses: stats.losses,
      total: stats.total,
      winRatePct: stats.winRatePct,
      bestWinStreak: stats.bestWinStreak,
    });
  }

  leaderboard.sort(
    (a, b) =>
      b.wins - a.wins ||
      b.winRatePct - a.winRatePct ||
      b.bestWinStreak - a.bestWinStreak ||
      a.name.localeCompare(b.name),
  );

  return {
    unlocked: true,
    totalDuels,
    totalDuelists,
    leaderboard,
  };
}

/**
 * Helper to fetch opted-in guild member characters for `/api/guilds/[id]/*` utility routes.
 */
export async function loadOptedInGuildMembersForMuseum(
  db: PostgresJsDatabase<typeof schema>,
  museum: { region: string; faction: string; guildSlug: string },
): Promise<typeof schema.characters.$inferSelect[]> {
  return db
    .select()
    .from(schema.characters)
    .where(
      and(
        eq(schema.characters.region, museum.region),
        sql`lower(${schema.characters.faction}) = ${museum.faction.toLowerCase()}`,
        eq(schema.characters.guildSlug, museum.guildSlug),
        eq(schema.characters.isPublic, true),
        eq(schema.characters.guildOptIn, true),
      ),
    )
    .orderBy(desc(schema.characters.currentLevel));
}
