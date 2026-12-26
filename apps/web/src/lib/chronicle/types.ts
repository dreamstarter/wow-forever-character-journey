import type {
  DuelStatsRollup,
  FlightPathSummary,
  HearthChapterEntry,
  NemesisLedgerRollup,
  SkillMilestoneEntry,
} from "@hearth-and-trail/shared/canonical";
import type { EquipmentSlot } from "@hearth-and-trail/shared/vault";
import type { ProfileTheme } from "@/lib/billing/constants";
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
  profileTheme?: ProfileTheme;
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

export type SnapshotEquipmentEntry = EquipmentSlot;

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

export interface ChronicleBreadcrumbDto {
  mapId: number;
  x: number;
  y: number;
  recordedAt: string;
  level: number;
}

export interface ChronicleTrailMeta {
  totalBreadcrumbs: number;
  unlocked: boolean;
}

export interface ChronicleCloseCallSummary {
  totalCount: number;
  unlocked: boolean;
  lowestHpPct: number | null;
  survivalLuckIndex: number | null;
}

export interface ChronicleTrophyItem {
  kind: "mount" | "pet" | "title";
  collectionId: number;
  name: string;
  iconFileId: number | null;
  earnedAt: string | null;
  earnedLevel: number | null;
  earnedZone: string | null;
  rarityPct: number | null;
}

export interface ChronicleTrophiesPayload {
  unlocked: boolean;
  mountsCount: number;
  petsCount: number;
  titlesCount: number;
  items: ChronicleTrophyItem[];
}

export interface ChronicleExtrasPayload {
  hearthChapters: HearthChapterEntry[];
  skillMilestones: SkillMilestoneEntry[];
  nemesisSummary: NemesisLedgerRollup;
  duelSummary: DuelStatsRollup & { unlocked: boolean };
  trophies: ChronicleTrophiesPayload;
  flightSummary: FlightPathSummary & { unlocked: boolean };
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
  breadcrumbs?: ChronicleBreadcrumbDto[];
  trailMeta?: ChronicleTrailMeta;
  closeCallSummary?: ChronicleCloseCallSummary;
  extras?: ChronicleExtrasPayload;
}

export interface RosterCharacterSummary
  extends Omit<ChronicleCharacterDto, "fallenAt" | "fallenEventId" | "profileTheme"> {
  lastZone: string | null;
  counts: {
    events: number;
    snapshots: number;
    screenshots: number;
  };
}
