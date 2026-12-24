import type { ChronicleAnalytics } from "./analytics";
import type { ChronicleBenchmarks } from "./benchmarks";

export interface ChronicleCharacterDto {
  id: string;
  shareId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: string;
  isHardcore: boolean;
  hcStatus: "alive" | "fallen";
  fallenAt: string | null;
  fallenEventId: string | null;
  fallenLevel: number | null;
  fallenZone: string | null;
  fallenKiller: string | null;
  fallenEpitaph: string | null;
  classFile: string;
  raceFile: string;
  faction: string;
  currentLevel: number;
  currentMoneyCopper: number;
  totalPlayedSeconds: number;
  isPublic: boolean;
  allowDirectoryListing?: boolean;
  guildOptIn?: boolean;
  leaderboardOptIn?: boolean;
  guildName?: string | null;
  guildSlug?: string | null;
  guildRank?: string | null;
  bnetVerifiedOwner: boolean;
  avatarUrl: string | null;
  renderUrl: string | null;
  bnetSyncStatus: string;
  profileTheme?: "standard" | "parchment" | "dark_fantasy" | "class_themed";
  lastAddonSyncAt: string | null;
  lastBnetSyncAt: string | null;
}

export interface ChronicleEventDto {
  id: string;
  eventHash: string;
  eventType: string;
  occurredAt: string;
  level: number;
  playedSeconds: number | null;
  moneyCopper: number | null;
  mapId: number | null;
  coordX: number | null;
  coordY: number | null;
  zoneName: string | null;
  subzoneName: string | null;
  instanceId: number | null;
  instanceName: string | null;
  payload: Record<string, unknown>;
  note: string | null;
}

export interface ChronicleScreenshotDto {
  id: string;
  eventId: string | null;
  originalFilename: string;
  capturedAt: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  signedUrl: string | null;
}

export interface SnapshotEquipmentEntry {
  itemId: number;
  enchantId?: number;
  name?: string;
  quality?: string | number;
  itemLevel?: number;
}

export interface ChronicleSnapshotDto {
  id: string;
  source: string;
  reason: string | null;
  capturedAt: string;
  level: number;
  playedSeconds: number | null;
  moneyCopper: number | null;
  mapId: number | null;
  coordX: number | null;
  coordY: number | null;
  zoneName: string | null;
  instanceId: number | null;
  instanceName: string | null;
  equipment: Record<string, SnapshotEquipmentEntry>;
  talents: {
    summary?: string;
    points?: number[];
    specName?: string;
    specId?: number;
    [key: string]: unknown;
  };
  stats: Record<string, unknown>;
  bnetExtras: Record<string, unknown>;
}

export interface StaticItemDto {
  itemId: number;
  name: string;
  quality: string;
  itemLevel: number | null;
  inventoryType: string | null;
  iconUrl: string | null;
  tooltipData: Record<string, unknown>;
}

export interface ChronicleWorkspacePayload {
  character: ChronicleCharacterDto;
  isOwner: boolean;
  canonicalAllowed: boolean;
  sharePath: string;
  events: ChronicleEventDto[];
  totalEvents: number;
  screenshots: ChronicleScreenshotDto[];
  snapshots: ChronicleSnapshotDto[];
  staticItems: Record<number, StaticItemDto>;
  analytics: ChronicleAnalytics;
  benchmarks?: ChronicleBenchmarks;
}

export interface RosterCharacterSummary {
  id: string;
  shareId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: string;
  isHardcore: boolean;
  hcStatus: "alive" | "fallen";
  fallenLevel: number | null;
  fallenZone: string | null;
  fallenKiller: string | null;
  fallenEpitaph: string | null;
  classFile: string;
  raceFile: string;
  faction: string;
  currentLevel: number;
  currentMoneyCopper: number;
  totalPlayedSeconds: number;
  isPublic: boolean;
  allowDirectoryListing?: boolean;
  guildOptIn?: boolean;
  leaderboardOptIn?: boolean;
  guildName?: string | null;
  guildSlug?: string | null;
  guildRank?: string | null;
  bnetVerifiedOwner: boolean;
  avatarUrl: string | null;
  renderUrl: string | null;
  bnetSyncStatus: string;
  lastZone: string | null;
  lastAddonSyncAt: string | null;
  lastBnetSyncAt: string | null;
  counts: {
    events: number;
    snapshots: number;
    screenshots: number;
  };
}
