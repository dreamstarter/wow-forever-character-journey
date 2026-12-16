import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { buildGuildChroniclePath } from "./slugs";
import {
  evaluateLeaderboardEligibility,
  type LeaderboardBoardSummary,
  type LeaderboardCandidate,
  type LeaderboardEntryDto,
} from "./leaderboards";

function toDto(
  candidate: LeaderboardCandidate,
  rank: number,
): LeaderboardEntryDto {
  const hours = candidate.totalPlayedSeconds / 3600;
  return {
    rank,
    id: candidate.id,
    region: candidate.region,
    firstName: candidate.firstName,
    surname: candidate.surname,
    slug: candidate.slug,
    sharePath: `/c/${candidate.region}/${candidate.slug}`,
    rulesetSlug: candidate.rulesetSlug,
    isHardcore: candidate.isHardcore,
    hcStatus: candidate.hcStatus,
    classFile: candidate.classFile,
    faction: candidate.faction,
    guildName: candidate.guildOptIn ? candidate.guildName : null,
    guildHref:
      candidate.guildOptIn && candidate.guildSlug
        ? buildGuildChroniclePath(
            candidate.region,
            candidate.faction,
            candidate.guildSlug,
          )
        : null,
    currentLevel: candidate.currentLevel,
    totalPlayedSeconds: candidate.totalPlayedSeconds,
    hoursPerLevel: Number((hours / Math.max(1, candidate.currentLevel)).toFixed(2)),
    avatarUrl: candidate.avatarUrl,
    bnetSnapshotLevel: candidate.bnetSnapshotLevel,
  };
}

/**
 * Loads Battle.net-verified, opted-in, anti-tamper-screened public leaderboards.
 */
export async function loadPublicLeaderboards(filters?: {
  rulesetSlug?: string | null;
  classFile?: string | null;
}): Promise<LeaderboardBoardSummary> {
  const db = getDb();
  const conditions = [
    eq(schema.characters.isPublic, true),
    eq(schema.characters.bnetVerifiedOwner, true),
    eq(schema.characters.leaderboardOptIn, true),
    eq(schema.characters.moderationStatus, "active"),
  ];

  if (filters?.rulesetSlug && filters.rulesetSlug !== "all") {
    conditions.push(eq(schema.characters.rulesetSlug, filters.rulesetSlug));
  }
  if (filters?.classFile && filters.classFile !== "all") {
    conditions.push(eq(schema.characters.classFile, filters.classFile.toUpperCase()));
  }

  const rows = await db
    .select()
    .from(schema.characters)
    .where(and(...conditions))
    .orderBy(
      desc(schema.characters.currentLevel),
      desc(schema.characters.totalPlayedSeconds),
    )
    .limit(400);

  const charIds = rows.map((r) => r.id);
  const bnetLevelMap = new Map<string, number>();

  if (charIds.length > 0) {
    const bnetSnaps = await db
      .select({
        characterId: schema.characterSnapshots.characterId,
        maxLevel: sql<number>`max(${schema.characterSnapshots.level})::int`,
      })
      .from(schema.characterSnapshots)
      .where(
        and(
          inArray(schema.characterSnapshots.characterId, charIds),
          eq(schema.characterSnapshots.source, "blizzard_api"),
        ),
      )
      .groupBy(schema.characterSnapshots.characterId);

    for (const s of bnetSnaps) {
      bnetLevelMap.set(s.characterId, Number(s.maxLevel ?? 0));
    }
  }

  const eligible: LeaderboardCandidate[] = [];
  let excludedAnomalyCount = 0;

  for (const row of rows) {
    const candidate: LeaderboardCandidate = {
      id: row.id,
      shareId: row.shareId,
      region: row.region,
      firstName: row.firstName,
      surname: row.surname,
      slug: row.slug,
      rulesetSlug: row.rulesetSlug,
      isHardcore: row.isHardcore,
      hcStatus: row.hcStatus === "fallen" ? "fallen" : "alive",
      classFile: row.classFile,
      raceFile: row.raceFile,
      faction: row.faction,
      guildName: row.guildName,
      guildSlug: row.guildSlug,
      guildOptIn: row.guildOptIn,
      currentLevel: row.currentLevel,
      totalPlayedSeconds: row.totalPlayedSeconds,
      isPublic: row.isPublic,
      bnetVerifiedOwner: row.bnetVerifiedOwner,
      leaderboardOptIn: row.leaderboardOptIn,
      moderationStatus: row.moderationStatus,
      bnetSyncStatus: row.bnetSyncStatus,
      bnetSnapshotLevel: bnetLevelMap.get(row.id) ?? null,
      avatarUrl: row.avatarUrl,
    };

    const verdict = evaluateLeaderboardEligibility(candidate);
    if (verdict.eligible) {
      eligible.push(candidate);
    } else {
      excludedAnomalyCount += 1;
    }
  }

  const fastest60 = eligible
    .filter((c) => c.currentLevel >= 60)
    .sort((a, b) => a.totalPlayedSeconds - b.totalPlayedSeconds)
    .slice(0, 25)
    .map((c, idx) => toDto(c, idx + 1));

  const fastestPace = eligible
    .filter((c) => c.currentLevel >= 20)
    .sort(
      (a, b) =>
        a.totalPlayedSeconds / a.currentLevel -
        b.totalPlayedSeconds / b.currentLevel,
    )
    .slice(0, 25)
    .map((c, idx) => toDto(c, idx + 1));

  const hcLongestSurvival = eligible
    .filter((c) => c.isHardcore)
    .sort((a, b) => b.totalPlayedSeconds - a.totalPlayedSeconds)
    .slice(0, 25)
    .map((c, idx) => toDto(c, idx + 1));

  const hcActiveStreaks = eligible
    .filter((c) => c.isHardcore && c.hcStatus === "alive")
    .sort(
      (a, b) =>
        b.currentLevel - a.currentLevel ||
        b.totalPlayedSeconds - a.totalPlayedSeconds,
    )
    .slice(0, 25)
    .map((c, idx) => toDto(c, idx + 1));

  return {
    excludedAnomalyCount,
    totalEligibleCount: eligible.length,
    boards: {
      fastest_60: fastest60,
      fastest_pace: fastestPace,
      hc_longest_survival: hcLongestSurvival,
      hc_active_streaks: hcActiveStreaks,
    },
  };
}
