import { and, eq, inArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { z } from "zod";
import {
  computeEventHash,
  computeSnapshotHash,
  normalizeRulesetSlug as normalizeSharedRulesetSlug,
  SyncBatchSchema,
  type CharacterMeta,
  type Region,
  type RulesetSlug,
  type SyncBatch,
  type SyncedEventRef,
} from "@hearth-and-trail/shared";

export type { SyncedEventRef };
import * as schema from "@/db/schema";
import { slugifyGuildName } from "@/lib/community/slugs";

export const EmptySyncPayloadSchema = z.object({
  source: z.enum(["browser_fsa", "drag_drop", "node_watcher"]),
  emptyFile: z.literal(true),
  warnings: z.array(z.string()).max(20).optional(),
});

export const SyncEventsRequestSchema = z.union([EmptySyncPayloadSchema, SyncBatchSchema]);

export type EmptySyncPayload = z.infer<typeof EmptySyncPayloadSchema>;
export type SyncEventsRequest = z.infer<typeof SyncEventsRequestSchema>;

export interface CharacterRecordSummary {
  id: string;
  userId: string;
  shareId: string;
  region: Region;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: string;
  isHardcore: boolean;
  hcStatus: "alive" | "fallen";
  fallenAt: Date | null;
  fallenEventId: string | null;
  fallenLevel: number | null;
  fallenZone: string | null;
  fallenKiller: string | null;
  currentLevel: number;
  currentMoneyCopper: number;
  totalPlayedSeconds: number;
}

export interface UpsertCharacterInput {
  userId: string;
  region: Region;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: RulesetSlug;
  isHardcore: boolean;
  classFile: string;
  raceFile: string;
  faction: string;
  guildName?: string | null;
  guildSlug?: string | null;
  guildRank?: string | null;
  currentLevel: number;
  currentMoneyCopper: number | null;
  totalPlayedSeconds: number;
  preserveIfExists: boolean;
}

export interface EventInsertRow {
  characterId: string;
  eventHash: string;
  eventType: string;
  occurredAt: Date;
  level: number;
  playedSeconds: number | null;
  moneyCopper: number | null;
  mapId: number | null;
  coordX: string | null;
  coordY: string | null;
  zoneName: string | null;
  subzoneName: string | null;
  instanceId: number | null;
  instanceName: string | null;
  ghostSeconds?: number | null;
  corpseRunYards?: number | null;
  screenshotRequestedAt: Date | null;
  payload: Record<string, unknown>;
}

export interface SnapshotInsertRow {
  characterId: string;
  snapshotHash: string;
  source: "addon";
  reason: string;
  capturedAt: Date;
  level: number;
  playedSeconds: number | null;
  moneyCopper: number | null;
  mapId: number | null;
  coordX: string | null;
  coordY: string | null;
  zoneName: string | null;
  instanceId: number | null;
  instanceName: string | null;
  equipment: Record<string, unknown>;
  talents: Record<string, unknown>;
}

export interface BreadcrumbInsertRow {
  characterId: string;
  mapId: number;
  coordX: string;
  coordY: string;
  recordedAt: Date;
  level: number;
}

export interface EncounterAttemptInsertRow {
  characterId: string;
  attemptHash: string;
  encounterId: number | null;
  encounterName: string;
  instanceId: number | null;
  instanceName: string | null;
  difficultyId: number | null;
  groupSize: number | null;
  success: boolean;
  durationSeconds: number | null;
  pullIndex: number | null;
  occurredAt: Date;
  party: Array<Record<string, unknown>>;
}

export interface InstanceRunInsertRow {
  characterId: string;
  runHash: string;
  instanceId: number | null;
  instanceName: string;
  difficultyId: number | null;
  startedAt: Date | null;
  endedAt: Date;
  durationSeconds: number;
  deathCount: number;
  bossCount: number;
  deathless: boolean;
  splits: Array<Record<string, unknown>>;
}

export interface EconomyLedgerInsertRow {
  userId: string;
  characterId: string;
  entryHash: string;
  category: string;
  subCategory: string | null;
  deltaCopper: number;
  zoneName: string | null;
  instanceId: number | null;
  instanceName: string | null;
  sessionId: string | null;
  occurredAt: Date;
}

export interface AuctionTransactionInsertRow {
  userId: string;
  characterId: string;
  txHash: string;
  action: string;
  itemName: string | null;
  amountCopper: number | null;
  sessionId: string | null;
  occurredAt: Date;
}

export interface CharacterDuelInsertRow {
  userId: string;
  characterId: string;
  duelHash: string;
  outcome: "win" | "loss";
  opponentName: string;
  opponentClass: string | null;
  opponentLevel: number | null;
  reason: string | null;
  zoneName: string | null;
  occurredAt: Date;
}

export interface CharacterCollectionUpsertRow {
  userId: string;
  characterId: string;
  kind: "mount" | "pet" | "title";
  collectionId: number;
  name: string;
  iconFileId: number | null;
  earnedAt: Date | null;
  earnedLevel: number | null;
  earnedZone: string | null;
}

export interface HardcoreDeathUpdate {
  fallenAt: Date;
  fallenEventId: string | null;
  fallenLevel: number;
  fallenZone: string;
  fallenKiller: string;
}

export interface SyncRunInsert {
  userId: string;
  source: SyncBatch["source"];
  status: "success" | "warning" | "error";
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  screenshotsUploaded: number;
  warnings: string[];
  errorMessage?: string | null;
}

export interface SyncIngestStore {
  ensureProfile(userId: string): Promise<void>;
  upsertCharacter(input: UpsertCharacterInput): Promise<CharacterRecordSummary>;
  insertJourneyEvents(rows: EventInsertRow[]): Promise<{ insertedHashes: string[] }>;
  findEventRefsByHash(characterId: string, hashes: string[]): Promise<SyncedEventRef[]>;
  insertCharacterSnapshots(rows: SnapshotInsertRow[]): Promise<{ insertedCount: number }>;
  insertCharacterBreadcrumbs?(rows: BreadcrumbInsertRow[]): Promise<{ insertedCount: number }>;
  insertEncounterAttempts?(rows: EncounterAttemptInsertRow[]): Promise<{ insertedCount: number }>;
  insertInstanceRuns?(rows: InstanceRunInsertRow[]): Promise<{ insertedCount: number }>;
  insertEconomyLedgerEntries?(rows: EconomyLedgerInsertRow[]): Promise<{ insertedCount: number }>;
  insertAuctionTransactions?(rows: AuctionTransactionInsertRow[]): Promise<{ insertedCount: number }>;
  insertCharacterDuels?(rows: CharacterDuelInsertRow[]): Promise<{ insertedCount: number }>;
  upsertCharacterCollections?(rows: CharacterCollectionUpsertRow[]): Promise<{ upsertedCount: number }>;
  markCharacterFallen(
    characterId: string,
    death: HardcoreDeathUpdate,
  ): Promise<CharacterRecordSummary>;
  insertSyncRun(run: SyncRunInsert): Promise<{ id: string }>;
}

export interface IngestSyncResult {
  status: "success" | "warning";
  preservedCloudData: boolean;
  syncRunId: string;
  character: CharacterRecordSummary | null;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  breadcrumbsInserted: number;
  breadcrumbsSkipped: number;
  warnings: string[];
  eventRefs: SyncedEventRef[];
  hcTransitionedToFallen: boolean;
}

export function normalizeRulesetSlug(ruleset: CharacterMeta["ruleset"]): RulesetSlug {
  return normalizeSharedRulesetSlug(ruleset);
}

function collectReferencedItemIds(batch: SyncBatch): number[] {
  const ids = new Set<number>();

  for (const event of batch.events) {
    if (event.type === "LOOT") {
      const rawId = event.payload?.itemId;
      if (typeof rawId === "number" && Number.isInteger(rawId) && rawId > 0) {
        ids.add(rawId);
      }
    }
  }

  for (const snapshot of batch.snapshots) {
    for (const slot of Object.values(snapshot.equipment ?? {})) {
      if (Number.isInteger(slot.itemId) && slot.itemId > 0) {
        ids.add(slot.itemId);
      }
    }
  }

  return Array.from(ids);
}

function computeHighestPlayedSeconds(batch: SyncBatch): number {
  let maxPlayed = Math.max(
    batch.meta.lastKnownPlayedSeconds ?? 0,
    batch.meta.lastPlayedSync?.totalSeconds ?? 0,
  );

  for (const event of batch.events) {
    if (typeof event.played === "number" && event.played > maxPlayed) {
      maxPlayed = event.played;
    }
  }
  for (const snapshot of batch.snapshots) {
    if (typeof snapshot.played === "number" && snapshot.played > maxPlayed) {
      maxPlayed = snapshot.played;
    }
  }

  return maxPlayed;
}

function computeLatestMoneyCopper(batch: SyncBatch): number | null {
  let latestTs = -1;
  let latestMoney: number | null = null;
  let hasNonZero = false;

  for (const event of batch.events) {
    if (typeof event.money === "number" && event.money > 0) {
      hasNonZero = true;
    }
  }
  for (const snapshot of batch.snapshots) {
    if (typeof snapshot.money === "number" && snapshot.money > 0) {
      hasNonZero = true;
    }
  }

  for (const event of batch.events) {
    if (typeof event.money === "number") {
      if (event.type === "LOGOUT" && event.money === 0) {
        continue;
      }
      if (event.ts >= latestTs) {
        latestTs = event.ts;
        latestMoney = event.money;
      }
    }
  }
  for (const snapshot of batch.snapshots) {
    if (typeof snapshot.money === "number") {
      if (snapshot.reason === "LOGOUT" && snapshot.money === 0) {
        continue;
      }
      if (snapshot.ts >= latestTs) {
        latestTs = snapshot.ts;
        latestMoney = snapshot.money;
      }
    }
  }

  if (latestMoney === null && !hasNonZero) {
    return null;
  }

  return latestMoney;
}

export function createDrizzleSyncIngestStore(
  db: PostgresJsDatabase<typeof schema>,
): SyncIngestStore {
  return {
    async ensureProfile(userId) {
      await db
        .insert(schema.profiles)
        .values({ id: userId })
        .onConflictDoNothing({ target: schema.profiles.id });
    },

    async upsertCharacter(input) {
      if (input.preserveIfExists) {
        await db
          .insert(schema.characters)
          .values({
            userId: input.userId,
            region: input.region,
            firstName: input.firstName,
            surname: input.surname,
            slug: input.slug,
            rulesetSlug: input.rulesetSlug,
            isHardcore: input.isHardcore,
            classFile: input.classFile,
            raceFile: input.raceFile,
            faction: input.faction,
            guildName: input.guildName ?? null,
            guildSlug: input.guildSlug ?? null,
            guildRank: input.guildRank ?? null,
            currentLevel: input.currentLevel,
            currentMoneyCopper: input.currentMoneyCopper ?? 0,
            totalPlayedSeconds: input.totalPlayedSeconds,
          })
          .onConflictDoNothing({
            target: [schema.characters.userId, schema.characters.region, schema.characters.slug],
          });

        const [existing] = await db
          .select()
          .from(schema.characters)
          .where(
            and(
              eq(schema.characters.userId, input.userId),
              eq(schema.characters.region, input.region),
              eq(schema.characters.slug, input.slug),
            ),
          )
          .limit(1);

        return existing as unknown as CharacterRecordSummary;
      }

      const [row] = await db
        .insert(schema.characters)
        .values({
          userId: input.userId,
          region: input.region,
          firstName: input.firstName,
          surname: input.surname,
          slug: input.slug,
          rulesetSlug: input.rulesetSlug,
          isHardcore: input.isHardcore,
          classFile: input.classFile,
          raceFile: input.raceFile,
          faction: input.faction,
          guildName: input.guildName ?? null,
          guildSlug: input.guildSlug ?? null,
          guildRank: input.guildRank ?? null,
          currentLevel: input.currentLevel,
          currentMoneyCopper: input.currentMoneyCopper ?? 0,
          totalPlayedSeconds: input.totalPlayedSeconds,
          lastAddonSyncAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [schema.characters.userId, schema.characters.region, schema.characters.slug],
          set: {
            firstName: sql`excluded.first_name`,
            surname: sql`excluded.surname`,
            rulesetSlug: sql`excluded.ruleset_slug`,
            isHardcore: sql`${schema.characters.isHardcore} OR excluded.is_hardcore`,
            classFile: sql`excluded.class_file`,
            raceFile: sql`excluded.race_file`,
            faction: sql`excluded.faction`,
            guildName: sql`COALESCE(excluded.guild_name, ${schema.characters.guildName})`,
            guildSlug: sql`COALESCE(excluded.guild_slug, ${schema.characters.guildSlug})`,
            guildRank: sql`COALESCE(excluded.guild_rank, ${schema.characters.guildRank})`,
            currentLevel: sql`GREATEST(${schema.characters.currentLevel}, excluded.current_level)`,
            totalPlayedSeconds: sql`GREATEST(${schema.characters.totalPlayedSeconds}, excluded.total_played_seconds)`,
            currentMoneyCopper:
              input.currentMoneyCopper !== null
                ? sql`excluded.current_money_copper`
                : sql`${schema.characters.currentMoneyCopper}`,
            lastAddonSyncAt: new Date(),
          },
        })
        .returning();

      return row as unknown as CharacterRecordSummary;
    },

    async insertJourneyEvents(rows) {
      if (rows.length === 0) {
        return { insertedHashes: [] };
      }

      const inserted = await db
        .insert(schema.journeyEvents)
        .values(rows)
        .onConflictDoNothing({
          target: [schema.journeyEvents.characterId, schema.journeyEvents.eventHash],
        })
        .returning({ eventHash: schema.journeyEvents.eventHash });

      return { insertedHashes: inserted.map((row) => row.eventHash) };
    },

    async findEventRefsByHash(characterId, hashes) {
      if (hashes.length === 0) {
        return [];
      }

      const rows = await db
        .select({
          id: schema.journeyEvents.id,
          eventHash: schema.journeyEvents.eventHash,
          eventType: schema.journeyEvents.eventType,
          occurredAt: schema.journeyEvents.occurredAt,
          screenshotRequestedAt: schema.journeyEvents.screenshotRequestedAt,
          level: schema.journeyEvents.level,
          zoneName: schema.journeyEvents.zoneName,
        })
        .from(schema.journeyEvents)
        .where(
          and(
            eq(schema.journeyEvents.characterId, characterId),
            inArray(schema.journeyEvents.eventHash, hashes),
          ),
        );

      return rows.map((row) => ({
        eventId: row.id,
        eventHash: row.eventHash,
        type: row.eventType,
        ts: Math.floor(row.occurredAt.getTime() / 1000),
        screenshotRequestedAt: row.screenshotRequestedAt
          ? Math.floor(row.screenshotRequestedAt.getTime() / 1000)
          : undefined,
        level: row.level,
        zone: row.zoneName ?? undefined,
      }));
    },

    async insertCharacterSnapshots(rows) {
      if (rows.length === 0) {
        return { insertedCount: 0 };
      }

      const inserted = await db
        .insert(schema.characterSnapshots)
        .values(rows)
        .onConflictDoNothing({
          target: [schema.characterSnapshots.characterId, schema.characterSnapshots.snapshotHash],
        })
        .returning({ id: schema.characterSnapshots.id });

      return { insertedCount: inserted.length };
    },

    async insertCharacterBreadcrumbs(rows) {
      if (rows.length === 0) {
        return { insertedCount: 0 };
      }

      const inserted = await db
        .insert(schema.characterBreadcrumbs)
        .values(rows)
        .onConflictDoNothing({
          target: [
            schema.characterBreadcrumbs.characterId,
            schema.characterBreadcrumbs.recordedAt,
            schema.characterBreadcrumbs.mapId,
          ],
        })
        .returning({ id: schema.characterBreadcrumbs.id });

      return { insertedCount: inserted.length };
    },

    async insertEncounterAttempts(rows) {
      if (rows.length === 0) {
        return { insertedCount: 0 };
      }
      try {
        const inserted = await db
          .insert(schema.encounterAttempts)
          .values(rows)
          .onConflictDoNothing({
            target: [schema.encounterAttempts.characterId, schema.encounterAttempts.attemptHash],
          })
          .returning({ id: schema.encounterAttempts.id });
        return { insertedCount: inserted.length };
      } catch {
        return { insertedCount: 0 };
      }
    },

    async insertInstanceRuns(rows) {
      if (rows.length === 0) {
        return { insertedCount: 0 };
      }
      try {
        const inserted = await db
          .insert(schema.instanceRuns)
          .values(rows)
          .onConflictDoNothing({
            target: [schema.instanceRuns.characterId, schema.instanceRuns.runHash],
          })
          .returning({ id: schema.instanceRuns.id });
        return { insertedCount: inserted.length };
      } catch {
        return { insertedCount: 0 };
      }
    },

    async insertEconomyLedgerEntries(rows) {
      if (rows.length === 0) {
        return { insertedCount: 0 };
      }
      try {
        const inserted = await db
          .insert(schema.economyLedgerEntries)
          .values(rows)
          .onConflictDoNothing({
            target: [
              schema.economyLedgerEntries.characterId,
              schema.economyLedgerEntries.entryHash,
            ],
          })
          .returning({ id: schema.economyLedgerEntries.id });
        return { insertedCount: inserted.length };
      } catch {
        return { insertedCount: 0 };
      }
    },

    async insertAuctionTransactions(rows) {
      if (rows.length === 0) {
        return { insertedCount: 0 };
      }
      try {
        const inserted = await db
          .insert(schema.auctionTransactions)
          .values(rows)
          .onConflictDoNothing({
            target: [
              schema.auctionTransactions.characterId,
              schema.auctionTransactions.txHash,
            ],
          })
          .returning({ id: schema.auctionTransactions.id });
        return { insertedCount: inserted.length };
      } catch {
        return { insertedCount: 0 };
      }
    },

    async insertCharacterDuels(rows) {
      if (rows.length === 0) {
        return { insertedCount: 0 };
      }
      try {
        const inserted = await db
          .insert(schema.characterDuels)
          .values(rows)
          .onConflictDoNothing({
            target: [schema.characterDuels.characterId, schema.characterDuels.duelHash],
          })
          .returning({ id: schema.characterDuels.id });
        return { insertedCount: inserted.length };
      } catch {
        return { insertedCount: 0 };
      }
    },

    async upsertCharacterCollections(rows) {
      if (rows.length === 0) {
        return { upsertedCount: 0 };
      }
      let upsertedCount = 0;
      try {
        for (const row of rows) {
          await db
            .insert(schema.characterCollections)
            .values(row)
            .onConflictDoUpdate({
              target: [
                schema.characterCollections.characterId,
                schema.characterCollections.kind,
                schema.characterCollections.collectionId,
              ],
              set: {
                name: row.name,
                iconFileId: sql`COALESCE(excluded.icon_file_id, ${schema.characterCollections.iconFileId})`,
                earnedAt: sql`COALESCE(${schema.characterCollections.earnedAt}, excluded.earned_at)`,
                earnedLevel: sql`COALESCE(${schema.characterCollections.earnedLevel}, excluded.earned_level)`,
                earnedZone: sql`COALESCE(${schema.characterCollections.earnedZone}, excluded.earned_zone)`,
              },
            });
          upsertedCount += 1;
        }
      } catch {
        return { upsertedCount };
      }
      return { upsertedCount };
    },

    async markCharacterFallen(characterId, death) {
      const [updated] = await db
        .update(schema.characters)
        .set({
          hcStatus: "fallen",
          fallenAt: sql`COALESCE(${schema.characters.fallenAt}, ${death.fallenAt})`,
          fallenEventId: death.fallenEventId
            ? sql`COALESCE(${schema.characters.fallenEventId}, ${death.fallenEventId})`
            : sql`${schema.characters.fallenEventId}`,
          fallenLevel: sql`COALESCE(${schema.characters.fallenLevel}, ${death.fallenLevel})`,
          fallenZone: sql`COALESCE(${schema.characters.fallenZone}, ${death.fallenZone})`,
          fallenKiller: sql`COALESCE(${schema.characters.fallenKiller}, ${death.fallenKiller})`,
        })
        .where(eq(schema.characters.id, characterId))
        .returning();

      return updated as unknown as CharacterRecordSummary;
    },

    async insertSyncRun(run) {
      const [inserted] = await db
        .insert(schema.syncRuns)
        .values({
          userId: run.userId,
          source: run.source,
          status: run.status,
          eventsInserted: run.eventsInserted,
          eventsSkipped: run.eventsSkipped,
          snapshotsInserted: run.snapshotsInserted,
          snapshotsSkipped: run.snapshotsSkipped,
          screenshotsUploaded: run.screenshotsUploaded,
          warnings: run.warnings,
          errorMessage: run.errorMessage ?? null,
        })
        .returning({ id: schema.syncRuns.id });

      if (!inserted) {
        throw new Error("Failed to insert sync_runs row.");
      }

      return { id: inserted.id };
    },
  };
}

function isEmptySyncPayload(payload: SyncEventsRequest): payload is EmptySyncPayload {
  return "emptyFile" in payload && payload.emptyFile === true;
}

/**
 * Ingests a validated sync payload idempotently using append-only canonical hashes.
 * Preserves all existing cloud data when receiving an empty/wiped file and transitions
 * Hardcore characters to `fallen` when a `DEATH` event is recorded.
 */
export async function ingestSyncPayload({
  store,
  userId,
  payload,
  hydrateItems,
}: {
  store: SyncIngestStore;
  userId: string;
  payload: SyncEventsRequest;
  hydrateItems?: (region: Region, itemIds: number[]) => Promise<unknown>;
}): Promise<IngestSyncResult> {
  await store.ensureProfile(userId);

  if (isEmptySyncPayload(payload)) {
    const warnings =
      payload.warnings && payload.warnings.length > 0
        ? payload.warnings
        : [
            "Local HearthAndTrail.lua contained 0 characters or 0 events — cloud history preserved safely (0 records deleted).",
          ];
    const run = await store.insertSyncRun({
      userId,
      source: payload.source,
      status: "warning",
      eventsInserted: 0,
      eventsSkipped: 0,
      snapshotsInserted: 0,
      snapshotsSkipped: 0,
      screenshotsUploaded: 0,
      warnings,
    });

    return {
      status: "warning",
      preservedCloudData: true,
      syncRunId: run.id,
      character: null,
      eventsInserted: 0,
      eventsSkipped: 0,
      snapshotsInserted: 0,
      snapshotsSkipped: 0,
      breadcrumbsInserted: 0,
      breadcrumbsSkipped: 0,
      warnings,
      eventRefs: [],
      hcTransitionedToFallen: false,
    };
  }

  const rulesetSlug = normalizeRulesetSlug(payload.meta.ruleset);
  const isHardcore = Boolean(payload.meta.isHardcore || rulesetSlug === "hardcore");
  const guildName = payload.meta.guildName?.trim() || null;
  const guildSlug = guildName ? slugifyGuildName(guildName) : null;
  const guildRank = payload.meta.guildRank?.trim() || null;

  if (
    payload.events.length === 0 &&
    payload.snapshots.length === 0 &&
    (payload.breadcrumbs?.length ?? 0) === 0
  ) {
    const warnings = [
      `Received 0 events and 0 snapshots for ${payload.characterKey}. Existing cloud chronicle was preserved untouched.`,
    ];
    const character = await store.upsertCharacter({
      userId,
      region: payload.meta.region,
      firstName: payload.meta.firstName,
      surname: payload.meta.surname,
      slug: payload.meta.slug.toLowerCase(),
      rulesetSlug,
      isHardcore,
      classFile: payload.meta.classFile,
      raceFile: payload.meta.raceFile,
      faction: payload.meta.faction,
      guildName,
      guildSlug,
      guildRank,
      currentLevel: 1,
      currentMoneyCopper: 0,
      totalPlayedSeconds: computeHighestPlayedSeconds(payload),
      preserveIfExists: true,
    });
    const run = await store.insertSyncRun({
      userId,
      source: payload.source,
      status: "warning",
      eventsInserted: 0,
      eventsSkipped: 0,
      snapshotsInserted: 0,
      snapshotsSkipped: 0,
      screenshotsUploaded: 0,
      warnings,
    });

    return {
      status: "warning",
      preservedCloudData: true,
      syncRunId: run.id,
      character,
      eventsInserted: 0,
      eventsSkipped: 0,
      snapshotsInserted: 0,
      snapshotsSkipped: 0,
      breadcrumbsInserted: 0,
      breadcrumbsSkipped: 0,
      warnings,
      eventRefs: [],
      hcTransitionedToFallen: false,
    };
  }

  const highestLevel = Math.max(
    1,
    ...payload.events.map((event) => event.level),
    ...payload.snapshots.map((snapshot) => snapshot.level),
    ...(payload.breadcrumbs ?? []).map((pt) => pt.level),
  );
  const highestPlayed = computeHighestPlayedSeconds(payload);
  const latestMoney = computeLatestMoneyCopper(payload);

  let character = await store.upsertCharacter({
    userId,
    region: payload.meta.region,
    firstName: payload.meta.firstName,
    surname: payload.meta.surname,
    slug: payload.meta.slug.toLowerCase(),
    rulesetSlug,
    isHardcore,
    classFile: payload.meta.classFile,
    raceFile: payload.meta.raceFile,
    faction: payload.meta.faction,
    guildName,
    guildSlug,
    guildRank,
    currentLevel: highestLevel,
    currentMoneyCopper: latestMoney,
    totalPlayedSeconds: highestPlayed,
    preserveIfExists: false,
  });

  const eventRowsMap = new Map<string, { row: EventInsertRow; seq: number; ts: number }>();
  for (const event of payload.events) {
    const eventHash = computeEventHash({
      characterKey: payload.characterKey,
      type: event.type,
      ts: event.ts,
      seq: event.seq,
      level: event.level,
      mapId: event.mapId,
      instanceId: event.instanceId,
      x: event.x,
      y: event.y,
      payload: event.payload,
    });

    if (!eventRowsMap.has(eventHash)) {
      const p = event.payload ?? {};
      const ghostSeconds =
        typeof p.ghostSeconds === "number" && Number.isFinite(p.ghostSeconds) && p.ghostSeconds >= 0
          ? Math.floor(p.ghostSeconds)
          : null;
      const corpseRunYards =
        typeof p.corpseRunYards === "number" && Number.isFinite(p.corpseRunYards) && p.corpseRunYards >= 0
          ? Math.floor(p.corpseRunYards)
          : null;

      eventRowsMap.set(eventHash, {
        seq: event.seq,
        ts: event.ts,
        row: {
          characterId: character.id,
          eventHash,
          eventType: event.type,
          occurredAt: new Date(event.ts * 1000),
          level: event.level,
          playedSeconds: event.played ?? null,
          moneyCopper: event.money ?? null,
          mapId: event.mapId ?? null,
          coordX: event.x !== undefined ? event.x.toFixed(2) : null,
          coordY: event.y !== undefined ? event.y.toFixed(2) : null,
          zoneName: event.zone ?? null,
          subzoneName: event.subzone ?? null,
          instanceId: event.instanceId ?? null,
          instanceName: event.instanceName ?? null,
          ghostSeconds,
          corpseRunYards,
          screenshotRequestedAt:
            event.screenshotRequestedAt !== undefined
              ? new Date(event.screenshotRequestedAt * 1000)
              : null,
          payload: event.payload ?? {},
        },
      });
    }
  }

  const eventEntries = Array.from(eventRowsMap.values());
  const eventRows = eventEntries.map((entry) => entry.row);
  const { insertedHashes } = await store.insertJourneyEvents(eventRows);

  const submittedHashes = eventRows.map((row) => row.eventHash);
  const eventRefs = await store.findEventRefsByHash(character.id, submittedHashes);

  const snapshotRowsMap = new Map<string, SnapshotInsertRow>();
  for (const snapshot of payload.snapshots) {
    const snapshotHash = computeSnapshotHash({
      characterKey: payload.characterKey,
      reason: snapshot.reason,
      ts: snapshot.ts,
      seq: snapshot.seq,
      level: snapshot.level,
      mapId: snapshot.mapId,
      zone: snapshot.zone,
      equipment: snapshot.equipment,
      talents: snapshot.talents,
    });

    if (!snapshotRowsMap.has(snapshotHash)) {
      snapshotRowsMap.set(snapshotHash, {
        characterId: character.id,
        snapshotHash,
        source: "addon",
        reason: snapshot.reason,
        capturedAt: new Date(snapshot.ts * 1000),
        level: snapshot.level,
        playedSeconds: snapshot.played ?? null,
        moneyCopper: snapshot.money ?? null,
        mapId: snapshot.mapId ?? null,
        coordX: snapshot.x !== undefined ? snapshot.x.toFixed(2) : null,
        coordY: snapshot.y !== undefined ? snapshot.y.toFixed(2) : null,
        zoneName: snapshot.zone ?? null,
        instanceId: snapshot.instanceId ?? null,
        instanceName: snapshot.instanceName ?? null,
        equipment: snapshot.equipment ?? {},
        talents: snapshot.talents ?? {},
      });
    }
  }

  const snapshotRows = Array.from(snapshotRowsMap.values());
  const { insertedCount: snapshotsInserted } = await store.insertCharacterSnapshots(snapshotRows);

  const submittedBreadcrumbs = payload.breadcrumbs ?? [];
  const breadcrumbRowsMap = new Map<string, BreadcrumbInsertRow>();
  for (const pt of submittedBreadcrumbs) {
    const dedupeKey = `${pt.ts}:${pt.mapId}`;
    if (!breadcrumbRowsMap.has(dedupeKey)) {
      breadcrumbRowsMap.set(dedupeKey, {
        characterId: character.id,
        mapId: pt.mapId,
        coordX: pt.x.toFixed(2),
        coordY: pt.y.toFixed(2),
        recordedAt: new Date(pt.ts * 1000),
        level: pt.level,
      });
    }
  }
  const breadcrumbRows = Array.from(breadcrumbRowsMap.values());
  let breadcrumbsInserted = 0;
  if (breadcrumbRows.length > 0 && store.insertCharacterBreadcrumbs) {
    const res = await store.insertCharacterBreadcrumbs(breadcrumbRows);
    breadcrumbsInserted = res.insertedCount;
  }
  const breadcrumbsSkipped = Math.max(0, submittedBreadcrumbs.length - breadcrumbsInserted);

  // Wave 4B: derive encounter_attempts from BOSS_KILL / BOSS_WIPE and instance_runs from INSTANCE_SPLIT
  // Wave 4C: derive strictly owner-only economy_ledger_entries & auction_transactions
  const attemptRows: EncounterAttemptInsertRow[] = [];
  const runRows: InstanceRunInsertRow[] = [];
  const ledgerRows: EconomyLedgerInsertRow[] = [];
  const auctionRows: AuctionTransactionInsertRow[] = [];
  const duelRows: CharacterDuelInsertRow[] = [];
  const collectionRows: CharacterCollectionUpsertRow[] = [];
  const validMoneyCategories = new Set([
    "vendor",
    "repair",
    "auction_sale",
    "auction_buy",
    "mail",
    "trade",
    "trainer",
    "quest",
    "loot",
    "other",
  ]);
  const validAuctionActions = new Set(["sold", "won", "outbid", "payout", "buyout"]);
  for (const entry of eventEntries) {
    const r = entry.row;
    const p = r.payload ?? {};
    if (r.eventType === "BOSS_KILL" || r.eventType === "BOSS_WIPE") {
      const encId =
        typeof p.encounterId === "number" && Number.isInteger(p.encounterId) && p.encounterId > 0
          ? p.encounterId
          : null;
      const encName =
        typeof p.encounterName === "string" && p.encounterName.trim()
          ? p.encounterName.trim()
          : typeof p.note === "string" && p.note.trim()
            ? p.note.trim()
            : "Boss Encounter";
      const diffId =
        typeof p.difficultyId === "number" && Number.isInteger(p.difficultyId)
          ? p.difficultyId
          : null;
      const groupSize =
        typeof p.groupSize === "number" && Number.isInteger(p.groupSize) && p.groupSize > 0
          ? p.groupSize
          : null;
      const durationSeconds =
        typeof p.durationSeconds === "number" && Number.isFinite(p.durationSeconds) && p.durationSeconds >= 0
          ? Math.floor(p.durationSeconds)
          : null;
      const pullIndex =
        typeof p.pullIndex === "number" && Number.isInteger(p.pullIndex) && p.pullIndex >= 1
          ? p.pullIndex
          : null;
      const party = Array.isArray(p.party)
        ? (p.party.filter((m) => m && typeof m === "object") as Array<Record<string, unknown>>)
        : [];

      attemptRows.push({
        characterId: character.id,
        attemptHash: r.eventHash,
        encounterId: encId,
        encounterName: encName,
        instanceId: r.instanceId,
        instanceName: r.instanceName ?? r.zoneName,
        difficultyId: diffId,
        groupSize,
        success: r.eventType === "BOSS_KILL",
        durationSeconds,
        pullIndex,
        occurredAt: r.occurredAt,
        party,
      });
    } else if (r.eventType === "INSTANCE_SPLIT") {
      const instName =
        typeof p.instanceName === "string" && p.instanceName.trim()
          ? p.instanceName.trim()
          : r.instanceName ?? r.zoneName ?? "Dungeon";
      const startedAtSec =
        typeof p.startedAt === "number" && Number.isFinite(p.startedAt) && p.startedAt > 0
          ? p.startedAt
          : null;
      const durationSeconds =
        typeof p.durationSeconds === "number" && Number.isFinite(p.durationSeconds) && p.durationSeconds >= 0
          ? Math.floor(p.durationSeconds)
          : 0;
      const deathCount =
        typeof p.deathCount === "number" && Number.isInteger(p.deathCount) && p.deathCount >= 0
          ? p.deathCount
          : 0;
      const bossCount =
        typeof p.bossCount === "number" && Number.isInteger(p.bossCount) && p.bossCount >= 0
          ? p.bossCount
          : Array.isArray(p.bossSplits)
            ? p.bossSplits.length
            : 0;
      const splits = Array.isArray(p.bossSplits)
        ? (p.bossSplits.filter((s) => s && typeof s === "object") as Array<Record<string, unknown>>)
        : [];

      runRows.push({
        characterId: character.id,
        runHash: r.eventHash,
        instanceId:
          typeof p.instanceId === "number" && Number.isInteger(p.instanceId)
            ? p.instanceId
            : r.instanceId,
        instanceName: instName,
        difficultyId:
          typeof p.difficultyId === "number" && Number.isInteger(p.difficultyId)
            ? p.difficultyId
            : null,
        startedAt: startedAtSec ? new Date(startedAtSec * 1000) : null,
        endedAt: r.occurredAt,
        durationSeconds,
        deathCount,
        bossCount,
        deathless: Boolean(p.deathless === true || (deathCount === 0 && bossCount > 0)),
        splits,
      });
    } else if (r.eventType === "MONEY_DELTA") {
      const deltaCopper =
        typeof p.deltaCopper === "number" && Number.isFinite(p.deltaCopper)
          ? Math.round(p.deltaCopper)
          : 0;
      if (deltaCopper !== 0) {
        const rawCat = typeof p.category === "string" ? p.category.trim().toLowerCase() : "";
        const category = validMoneyCategories.has(rawCat)
          ? rawCat
          : deltaCopper >= 0
            ? "loot"
            : "other";
        ledgerRows.push({
          userId,
          characterId: character.id,
          entryHash: r.eventHash,
          category,
          subCategory:
            typeof p.subCategory === "string" && p.subCategory.trim()
              ? p.subCategory.trim()
              : null,
          deltaCopper,
          zoneName: r.zoneName,
          instanceId: r.instanceId,
          instanceName: r.instanceName,
          sessionId:
            typeof p.sessionId === "string" && p.sessionId.trim()
              ? p.sessionId.trim()
              : null,
          occurredAt: r.occurredAt,
        });
      }
    } else if (r.eventType === "AH_TRANSACTION") {
      const rawAction = typeof p.action === "string" ? p.action.trim().toLowerCase() : "";
      if (validAuctionActions.has(rawAction)) {
        const amountCopper =
          typeof p.amountCopper === "number" &&
          Number.isFinite(p.amountCopper) &&
          p.amountCopper >= 0
            ? Math.round(p.amountCopper)
            : null;
        auctionRows.push({
          userId,
          characterId: character.id,
          txHash: r.eventHash,
          action: rawAction,
          itemName:
            typeof p.itemName === "string" && p.itemName.trim()
              ? p.itemName.trim()
              : null,
          amountCopper,
          sessionId:
            typeof p.sessionId === "string" && p.sessionId.trim()
              ? p.sessionId.trim()
              : null,
          occurredAt: r.occurredAt,
        });
      }
    } else if (r.eventType === "DUEL_RESULT") {
      const rawOutcome = typeof p.outcome === "string" ? p.outcome.trim().toLowerCase() : "";
      const oppName = typeof p.opponentName === "string" ? p.opponentName.trim() : "";
      if ((rawOutcome === "win" || rawOutcome === "loss") && oppName) {
        const oppLevel =
          typeof p.opponentLevel === "number" && Number.isInteger(p.opponentLevel) && p.opponentLevel >= 1
            ? p.opponentLevel
            : null;
        duelRows.push({
          userId,
          characterId: character.id,
          duelHash: r.eventHash,
          outcome: rawOutcome,
          opponentName: oppName,
          opponentClass:
            typeof p.opponentClass === "string" && p.opponentClass.trim()
              ? p.opponentClass.trim().toUpperCase()
              : null,
          opponentLevel: oppLevel,
          reason: typeof p.reason === "string" && p.reason.trim() ? p.reason.trim() : null,
          zoneName:
            (typeof p.zone === "string" && p.zone.trim()) || r.zoneName || null,
          occurredAt: r.occurredAt,
        });
      }
    } else if (r.eventType === "COLLECTION_EARNED") {
      const rawKind = typeof p.kind === "string" ? p.kind.trim().toLowerCase() : "";
      const colId =
        typeof p.collectionId === "number" && Number.isInteger(p.collectionId) && p.collectionId >= 0
          ? p.collectionId
          : null;
      const colName = typeof p.name === "string" ? p.name.trim() : "";
      if ((rawKind === "mount" || rawKind === "pet" || rawKind === "title") && colId !== null && colName) {
        const iconId =
          typeof p.iconFileId === "number" && Number.isInteger(p.iconFileId) && p.iconFileId > 0
            ? p.iconFileId
            : null;
        collectionRows.push({
          userId,
          characterId: character.id,
          kind: rawKind,
          collectionId: colId,
          name: colName,
          iconFileId: iconId,
          earnedAt: r.occurredAt,
          earnedLevel: r.level,
          earnedZone: r.zoneName ?? r.instanceName ?? null,
        });
      }
    }
  }

  if (attemptRows.length > 0 && store.insertEncounterAttempts) {
    await store.insertEncounterAttempts(attemptRows);
  }
  if (runRows.length > 0 && store.insertInstanceRuns) {
    await store.insertInstanceRuns(runRows);
  }
  if (ledgerRows.length > 0 && store.insertEconomyLedgerEntries) {
    await store.insertEconomyLedgerEntries(ledgerRows);
  }
  if (auctionRows.length > 0 && store.insertAuctionTransactions) {
    await store.insertAuctionTransactions(auctionRows);
  }
  if (duelRows.length > 0 && store.insertCharacterDuels) {
    await store.insertCharacterDuels(duelRows);
  }
  if (collectionRows.length > 0 && store.upsertCharacterCollections) {
    await store.upsertCharacterCollections(collectionRows);
  }

  let hcTransitionedToFallen = false;
  if (character.isHardcore) {
    const deathEntries = eventEntries
      .filter((entry) => entry.row.eventType === "DEATH")
      .sort((a, b) => a.ts - b.ts || a.seq - b.seq);

    const earliestDeath = deathEntries[0];
    if (earliestDeath) {
      const matchingRef = eventRefs.find(
        (ref) => ref.eventHash === earliestDeath.row.eventHash,
      );
      const rawKiller = earliestDeath.row.payload?.killerName;
      const killerName =
        typeof rawKiller === "string" && rawKiller.trim().length > 0
          ? rawKiller.trim()
          : "Unknown";

      const wasAlive = character.hcStatus !== "fallen";
      character = await store.markCharacterFallen(character.id, {
        fallenAt: earliestDeath.row.occurredAt,
        fallenEventId: matchingRef?.eventId ?? null,
        fallenLevel: earliestDeath.row.level,
        fallenZone:
          earliestDeath.row.zoneName ?? earliestDeath.row.instanceName ?? "Unknown",
        fallenKiller: killerName,
      });
      hcTransitionedToFallen = wasAlive && character.hcStatus === "fallen";
    }
  }

  if (hydrateItems) {
    const itemIds = collectReferencedItemIds(payload);
    if (itemIds.length > 0) {
      await hydrateItems(payload.meta.region, itemIds.slice(0, 25)).catch(() => undefined);
    }
  }

  const eventsInserted = insertedHashes.length;
  const eventsSkipped = Math.max(0, payload.events.length - eventsInserted);
  const snapshotsSkipped = Math.max(0, payload.snapshots.length - snapshotsInserted);

  const run = await store.insertSyncRun({
    userId,
    source: payload.source,
    status: "success",
    eventsInserted,
    eventsSkipped,
    snapshotsInserted,
    snapshotsSkipped,
    screenshotsUploaded: 0,
    warnings: [],
  });

  return {
    status: "success",
    preservedCloudData: false,
    syncRunId: run.id,
    character,
    eventsInserted,
    eventsSkipped,
    snapshotsInserted,
    snapshotsSkipped,
    breadcrumbsInserted,
    breadcrumbsSkipped,
    warnings: [],
    eventRefs,
    hcTransitionedToFallen,
  };
}
