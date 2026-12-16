export type LeaderboardCategoryKey =
  | "fastest_60"
  | "fastest_pace"
  | "hc_longest_survival"
  | "hc_active_streaks";

export interface LeaderboardCandidate {
  id: string;
  shareId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: string;
  isHardcore: boolean;
  hcStatus: "alive" | "fallen";
  classFile: string;
  raceFile: string;
  faction: string;
  guildName: string | null;
  guildSlug: string | null;
  guildOptIn: boolean;
  currentLevel: number;
  totalPlayedSeconds: number;
  isPublic: boolean;
  bnetVerifiedOwner: boolean;
  leaderboardOptIn: boolean;
  moderationStatus: string;
  bnetSyncStatus: string;
  bnetSnapshotLevel: number | null;
  avatarUrl: string | null;
}

export interface LeaderboardEntryDto {
  rank: number;
  id: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  sharePath: string;
  rulesetSlug: string;
  isHardcore: boolean;
  hcStatus: "alive" | "fallen";
  classFile: string;
  faction: string;
  guildName: string | null;
  guildHref: string | null;
  currentLevel: number;
  totalPlayedSeconds: number;
  hoursPerLevel: number;
  avatarUrl: string | null;
  bnetSnapshotLevel: number | null;
}

export interface LeaderboardBoardSummary {
  excludedAnomalyCount: number;
  totalEligibleCount: number;
  boards: Record<LeaderboardCategoryKey, LeaderboardEntryDto[]>;
}

/**
 * Evaluates Battle.net ownership verification, moderation status, and monotonic
 * anti-tamper sanity checks before admitting a character to public leaderboards.
 */
export function evaluateLeaderboardEligibility(candidate: LeaderboardCandidate): {
  eligible: boolean;
  anomalyFlags: string[];
} {
  const flags: string[] = [];

  if (!candidate.isPublic) flags.push("not_public");
  if (!candidate.leaderboardOptIn) flags.push("not_opted_in");
  if (!candidate.bnetVerifiedOwner) flags.push("unverified_owner");
  if (candidate.moderationStatus !== "active") {
    flags.push(`moderation_${candidate.moderationStatus}`);
  }
  if (candidate.currentLevel < 10) flags.push("under_level_10");
  if (!Number.isFinite(candidate.totalPlayedSeconds) || candidate.totalPlayedSeconds <= 0) {
    flags.push("missing_played");
  }

  // Competitive anti-tamper guards against edited local SavedVariables
  const totalHours = candidate.totalPlayedSeconds / 3600;
  if (candidate.currentLevel >= 60 && candidate.totalPlayedSeconds < 144_000) {
    flags.push("impossible_1_to_60_pace");
  }
  if (candidate.currentLevel >= 20 && totalHours / candidate.currentLevel < 0.35) {
    flags.push("implausible_leveling_pace");
  }

  if (candidate.bnetSyncStatus !== "synced") {
    flags.push("armory_not_synced");
  } else if (
    candidate.bnetSnapshotLevel !== null &&
    candidate.currentLevel > candidate.bnetSnapshotLevel + 5
  ) {
    flags.push("armory_level_mismatch");
  }

  return {
    eligible: flags.length === 0,
    anomalyFlags: flags,
  };
}
