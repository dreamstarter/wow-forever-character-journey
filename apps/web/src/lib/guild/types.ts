import type { RosterCharacterSummary } from "@/lib/chronicle/types";

export interface GuildEncounterPerspective {
  characterId: string;
  eventId: string;
  name: string;
  classFile: string;
  sharePath: string;
}

export interface GuildRosterAttendee {
  name: string;
  classFile: string;
  guild: string | null;
  sharePath: string | null;
  killCount: number;
}

export interface PooledScreenshot {
  id: string;
  eventId: string | null;
  characterId: string;
  photographerName: string;
  photographerClass: string;
  capturedAt: string;
  caption: string | null;
  signedUrl: string;
}

export interface SharedEncounter {
  encounterKey: string;
  bossKey: string;
  bossName: string;
  encounterId: number | null;
  instanceId: number | null;
  instanceName: string | null;
  killedAt: string;
  isFirstKill: boolean;
  perspectives: GuildEncounterPerspective[];
  roster: GuildRosterAttendee[];
  photos: PooledScreenshot[];
}

export interface GuildNotableDrop {
  id: string;
  itemName: string;
  itemId: number | null;
  quality: number;
  occurredAt: string;
  looterName: string;
  looterClass: string;
  looterSharePath: string;
}

export interface GuildRaidDeath {
  id: string;
  characterName: string;
  characterClass: string;
  characterSharePath: string;
  level: number;
  zoneName: string | null;
  killerName: string | null;
  isHardcore: boolean;
  occurredAt: string;
}

export interface RaidNightAlbum {
  albumKey: string;
  title: string;
  instanceName: string | null;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  encounters: SharedEncounter[];
  notableDrops: GuildNotableDrop[];
  deaths: GuildRaidDeath[];
  pooledPhotos: PooledScreenshot[];
  attendees: GuildRosterAttendee[];
  recapSentAt: string | null;
  wipeCount?: number;
  fastestKillSeconds?: number | null;
  clearTimeSeconds?: number | null;
}

export interface MergedEncounterAttempt {
  attemptKey: string;
  bossKey: string;
  bossName: string;
  encounterId: number | null;
  instanceName: string | null;
  success: boolean;
  durationSeconds: number | null;
  pullIndex: number | null;
  occurredAt: string;
  uploaderCount: number;
}

export interface BossProgressionSummary {
  bossKey: string;
  bossName: string;
  encounterId: number | null;
  instanceName: string | null;
  totalPulls: number;
  wipeCount: number;
  killCount: number;
  pullsBeforeFirstKill: number | null;
  fastestKillSeconds: number | null;
  longestWipeSeconds: number | null;
  firstKillAt: string | null;
  attempts: MergedEncounterAttempt[];
}

export interface GuildInstanceRunSplitItem {
  bossName: string;
  encounterId: number | null;
  splitSeconds: number;
  fightSeconds: number | null;
}

export interface GuildInstanceRunSummary {
  id: string;
  characterName: string;
  characterClass: string;
  characterSharePath: string;
  instanceName: string;
  endedAt: string;
  durationSeconds: number;
  deathCount: number;
  bossCount: number;
  deathless: boolean;
  splits: GuildInstanceRunSplitItem[];
}

export interface GuildProgressionPayload {
  unlocked: boolean;
  totalAttempts: number;
  totalWipes: number;
  totalRuns: number;
  bosses: BossProgressionSummary[];
  recentRuns: GuildInstanceRunSummary[];
}

export interface GuildCrafterEntry {
  characterId: string;
  name: string;
  classFile: string;
  sharePath: string;
  lastSyncedAt: string | null;
}

export interface GuildRecipeDirectoryItem {
  professionName: string;
  recipeId: number;
  itemId: number | null;
  recipeName: string;
  category: string | null;
  quality: number | null;
  crafters: GuildCrafterEntry[];
}

export interface GuildCraftersPayload {
  unlocked: boolean;
  totalRecipes: number;
  professions: string[];
  recipes: GuildRecipeDirectoryItem[];
}

export interface GuildAttunementRaidDef {
  key: string;
  label: string;
  shortLabel: string;
  completedCount: number;
  totalMembers: number;
  readyPct: number;
}

export interface GuildAttunementMemberRow {
  characterId: string;
  name: string;
  classFile: string;
  level: number;
  sharePath: string;
  statuses: Record<string, { completed: boolean; source: string | null }>;
}

export interface GuildAttunementsPayload {
  unlocked: boolean;
  totalAttunedChecks: number;
  raids: GuildAttunementRaidDef[];
  members: GuildAttunementMemberRow[];
}

export interface GuildDuelistEntry {
  characterId: string;
  name: string;
  classFile: string;
  sharePath: string;
  wins: number;
  losses: number;
  total: number;
  winRatePct: number;
  bestWinStreak: number;
}

export interface GuildDuelistsPayload {
  unlocked: boolean;
  totalDuels: number;
  totalDuelists: number;
  leaderboard: GuildDuelistEntry[];
}

export interface GuildMuseumPublicMeta {
  id: string;
  planTier: "free" | "guild_museum";
  isMuseumPro: boolean;
  isPrivate: boolean;
  bannerUrl: string | null;
  motto: string | null;
  accentColor: string | null;
}

export interface GuildMuseumAdminMeta {
  discordChannelLabel: string | null;
  discordAutoRecap: boolean;
  webhookConfigured: boolean;
  maskedWebhookUrl: string | null;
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

export interface GuildHallPayload {
  region: string;
  faction: "alliance" | "horde" | "neutral";
  guildName: string;
  guildSlug: string;
  museum: GuildMuseumPublicMeta | null;
  adminMeta: GuildMuseumAdminMeta | null;
  viewerRole: "gm" | "officer" | "member" | null;
  canClaim: boolean;
  livingMembers: RosterCharacterSummary[];
  fallenMembers: RosterCharacterSummary[];
  raidNightAlbums: RaidNightAlbum[];
  totalAlbumsAvailable: number;
  albumsTruncatedByTier: boolean;
  stats: {
    memberCount: number;
    livingCount: number;
    fallenCount: number;
    avgLevel: number;
    maxLevel: number;
    totalPlayedSeconds: number;
    hardcoreAlive: number;
    totalBossKills: number;
    totalPooledPhotos: number;
  };
  classBreakdown: Array<{ classFile: string; count: number }>;
  bossKillCountsByCharId: Record<string, number>;
  recentMilestones: GuildMilestoneSummary[];
  progression?: GuildProgressionPayload;
  crafters?: GuildCraftersPayload;
  attunements?: GuildAttunementsPayload;
  duelists?: GuildDuelistsPayload;
}
