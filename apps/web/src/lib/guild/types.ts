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
}
