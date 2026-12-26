import { desc, eq, sql } from "drizzle-orm";
import { ExportChroniclePayloadSchema } from "@hearth-and-trail/shared/export-codec";
import { getDb, schema } from "@/db";
import { buildWorkspaceFromImportPayload } from "@/lib/chronicle/import-adapter";
import {
  renderChronicleOgCard,
  renderGenericOgCard,
  type OgChronicleSummaryStats,
} from "./chronicle-card";

type ImportedChronicleRow = typeof schema.importedChronicles.$inferSelect;

export async function loadCharacterOgSummary(characterId: string): Promise<{
  lastZone: string | null;
  summaryStats: OgChronicleSummaryStats;
}> {
  const db = getDb();
  const [latestRows, countRows, nemesisRows, duelRows, titleRows] = await Promise.all([
    db
      .select({ zoneName: schema.journeyEvents.zoneName })
      .from(schema.journeyEvents)
      .where(eq(schema.journeyEvents.characterId, characterId))
      .orderBy(desc(schema.journeyEvents.occurredAt))
      .limit(1),
    db
      .select({
        totalDeaths: sql<number>`count(*) filter (where ${schema.journeyEvents.eventType} = 'DEATH')::int`,
        bossKills: sql<number>`count(*) filter (where ${schema.journeyEvents.eventType} = 'BOSS_KILL')::int`,
      })
      .from(schema.journeyEvents)
      .where(eq(schema.journeyEvents.characterId, characterId)),
    db
      .select({
        killerName: sql<string>`${schema.journeyEvents.payload}->>'killerName'`,
        kills: sql<number>`count(*)::int`,
      })
      .from(schema.journeyEvents)
      .where(eq(schema.journeyEvents.characterId, characterId))
      .groupBy(sql`${schema.journeyEvents.payload}->>'killerName'`)
      .orderBy(desc(sql`count(*)`))
      .limit(5)
      .catch(() => []),
    db
      .select({
        wins: sql<number>`count(*) filter (where ${schema.characterDuels.outcome} = 'win')::int`,
        losses: sql<number>`count(*) filter (where ${schema.characterDuels.outcome} = 'loss')::int`,
      })
      .from(schema.characterDuels)
      .where(eq(schema.characterDuels.characterId, characterId))
      .catch(() => []),
    db
      .select({ name: schema.characterCollections.name })
      .from(schema.characterCollections)
      .where(eq(schema.characterCollections.characterId, characterId))
      .orderBy(desc(schema.characterCollections.earnedAt))
      .limit(5)
      .catch(() => []),
  ]);

  const topNemesisRow = nemesisRows.find(
    (r) =>
      typeof r.killerName === "string" &&
      r.killerName.trim().length > 0 &&
      r.killerName.trim().toLowerCase() !== "unknown",
  );
  const duelCounts = duelRows[0];
  const duelWins = duelCounts?.wins ?? 0;
  const duelLosses = duelCounts?.losses ?? 0;

  return {
    lastZone: latestRows[0]?.zoneName ?? null,
    summaryStats: {
      totalDeaths: countRows[0]?.totalDeaths ?? 0,
      bossKills: countRows[0]?.bossKills ?? 0,
      topNemesis: topNemesisRow?.killerName ? topNemesisRow.killerName.trim().slice(0, 28) : null,
      duelWins: duelWins + duelLosses > 0 ? duelWins : undefined,
      duelLosses: duelWins + duelLosses > 0 ? duelLosses : undefined,
      latestTitle: titleRows[0]?.name ? titleRows[0].name.replace("%s", "").trim().slice(0, 28) : null,
    },
  };
}

export async function renderImportedRowOgCard(
  row: ImportedChronicleRow,
  sharePath: string,
) {
  const parsed = ExportChroniclePayloadSchema.safeParse(row.payload);
  if (!parsed.success) {
    return renderGenericOgCard("Chronicle Unavailable");
  }

  const workspace = buildWorkspaceFromImportPayload(parsed.data, {
    importId: row.shortId,
    sharePath,
    createdAt: row.createdAt.toISOString(),
  });

  return renderChronicleOgCard(workspace.character, row.lastZone, {
    totalDeaths: row.totalDeaths,
    bossKills: row.bossKills,
    topLootName: row.topLootName,
    topLootQuality: row.topLootQuality,
  });
}
