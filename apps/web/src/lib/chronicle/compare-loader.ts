import { asc, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { loadCompareCohortBenchmark } from "./benchmarks-loader";
import {
  buildComparisonDataset,
  type CompareCharacterInput,
  type CompareCharacterMeta,
  type CompareNormalizeMode,
  type ComparisonDataset,
} from "./compare";

function toMeta(row: typeof schema.characters.$inferSelect): CompareCharacterMeta {
  return {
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
    currentLevel: row.currentLevel,
    currentMoneyCopper: row.currentMoneyCopper,
    totalPlayedSeconds: row.totalPlayedSeconds,
    isPublic: row.isPublic,
    bnetVerifiedOwner: row.bnetVerifiedOwner,
    avatarUrl: row.avatarUrl,
  };
}

function resolveCohortTarget(
  permittedRows: Array<typeof schema.characters.$inferSelect>,
  normalizeMode: CompareNormalizeMode,
): { rulesetSlug: string | null; classFile: string | null } {
  const anchor = permittedRows[0]!;
  const sameRuleset = permittedRows.every((r) => r.rulesetSlug === anchor.rulesetSlug);
  const sameClass = permittedRows.every((r) => r.classFile === anchor.classFile);

  if (normalizeMode === "class_ruleset") {
    return { rulesetSlug: anchor.rulesetSlug, classFile: anchor.classFile };
  }
  if (normalizeMode === "class") {
    return {
      rulesetSlug: sameRuleset ? anchor.rulesetSlug : null,
      classFile: anchor.classFile,
    };
  }
  if (normalizeMode === "ruleset") {
    return {
      rulesetSlug: anchor.rulesetSlug,
      classFile: sameClass ? anchor.classFile : null,
    };
  }
  return {
    rulesetSlug: sameRuleset ? anchor.rulesetSlug : null,
    classFile: sameClass ? anchor.classFile : null,
  };
}

/**
 * Loads batched event & snapshot histories for permitted character IDs
 * (`owner === viewerUserId || isPublic === true`), plus k-anonymous public cohort benchmarks.
 */
export async function loadComparisonForCharacterIds(
  requestedIds: string[],
  viewerUserId: string | null,
  options?: { normalizeMode?: CompareNormalizeMode },
): Promise<ComparisonDataset> {
  const uniqueIds = Array.from(new Set(requestedIds)).slice(0, 6);
  if (uniqueIds.length === 0) {
    return buildComparisonDataset([]);
  }

  const db = getDb();
  const charRows = await db
    .select()
    .from(schema.characters)
    .where(inArray(schema.characters.id, uniqueIds));

  // Enforce tenant isolation + preserve caller selection order
  const rowById = new Map<string, typeof schema.characters.$inferSelect>();
  for (const row of charRows) {
    if (row.isPublic || (viewerUserId && row.userId === viewerUserId)) {
      rowById.set(row.id, row);
    }
  }

  const permittedRows = uniqueIds
    .map((id) => rowById.get(id))
    .filter((row): row is NonNullable<typeof row> => Boolean(row));

  if (permittedRows.length === 0) {
    return buildComparisonDataset([]);
  }

  const permittedIds = permittedRows.map((r) => r.id);
  const cohortTarget = resolveCohortTarget(
    permittedRows,
    options?.normalizeMode ?? "none",
  );

  const [eventRows, snapshotRows, cohortBenchmark] = await Promise.all([
    db
      .select({
        characterId: schema.journeyEvents.characterId,
        eventType: schema.journeyEvents.eventType,
        occurredAt: schema.journeyEvents.occurredAt,
        level: schema.journeyEvents.level,
        playedSeconds: schema.journeyEvents.playedSeconds,
        moneyCopper: schema.journeyEvents.moneyCopper,
        zoneName: schema.journeyEvents.zoneName,
        instanceName: schema.journeyEvents.instanceName,
      })
      .from(schema.journeyEvents)
      .where(inArray(schema.journeyEvents.characterId, permittedIds))
      .orderBy(asc(schema.journeyEvents.occurredAt)),
    db
      .select({
        characterId: schema.characterSnapshots.characterId,
        capturedAt: schema.characterSnapshots.capturedAt,
        level: schema.characterSnapshots.level,
        playedSeconds: schema.characterSnapshots.playedSeconds,
        moneyCopper: schema.characterSnapshots.moneyCopper,
        zoneName: schema.characterSnapshots.zoneName,
      })
      .from(schema.characterSnapshots)
      .where(inArray(schema.characterSnapshots.characterId, permittedIds))
      .orderBy(asc(schema.characterSnapshots.capturedAt)),
    loadCompareCohortBenchmark(cohortTarget).catch(() => null),
  ]);

  const eventsByChar = new Map<string, CompareCharacterInput["events"]>();
  const snapsByChar = new Map<string, CompareCharacterInput["snapshots"]>();
  for (const id of permittedIds) {
    eventsByChar.set(id, []);
    snapsByChar.set(id, []);
  }

  for (const ev of eventRows) {
    eventsByChar.get(ev.characterId)?.push({
      eventType: ev.eventType,
      occurredAt: ev.occurredAt.toISOString(),
      level: ev.level,
      playedSeconds: ev.playedSeconds,
      moneyCopper: ev.moneyCopper,
      zoneName: ev.zoneName,
      instanceName: ev.instanceName,
    });
  }

  for (const snap of snapshotRows) {
    snapsByChar.get(snap.characterId)?.push({
      capturedAt: snap.capturedAt.toISOString(),
      level: snap.level,
      playedSeconds: snap.playedSeconds,
      moneyCopper: snap.moneyCopper,
      zoneName: snap.zoneName,
    });
  }

  const inputs: CompareCharacterInput[] = permittedRows.map((row) => ({
    character: toMeta(row),
    events: eventsByChar.get(row.id) ?? [],
    snapshots: snapsByChar.get(row.id) ?? [],
  }));

  return buildComparisonDataset(inputs, cohortBenchmark);
}
