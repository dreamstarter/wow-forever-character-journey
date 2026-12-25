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
  const [latestRows, countRows] = await Promise.all([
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
  ]);

  return {
    lastZone: latestRows[0]?.zoneName ?? null,
    summaryStats: {
      totalDeaths: countRows[0]?.totalDeaths ?? 0,
      bossKills: countRows[0]?.bossKills ?? 0,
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
