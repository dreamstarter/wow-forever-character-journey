import { eq } from "drizzle-orm";
import { ExportChroniclePayloadSchema } from "@hearth-and-trail/shared/export-codec";
import { getDb, schema } from "@/db";
import { buildWorkspaceFromImportPayload } from "@/lib/chronicle/import-adapter";
import {
  OG_SIZE,
  renderChronicleOgCard,
  renderGenericOgCard,
} from "@/lib/og/chronicle-card";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function ImportedChronicleOgImage({
  params,
}: {
  params: Promise<{ import_id: string }>;
}) {
  const { import_id } = await params;
  const [row] = await getDb()
    .select()
    .from(schema.importedChronicles)
    .where(eq(schema.importedChronicles.shortId, import_id))
    .limit(1);

  if (!row) {
    return renderGenericOgCard("Chronicle Not Found");
  }

  const parsed = ExportChroniclePayloadSchema.safeParse(row.payload);
  if (!parsed.success) {
    return renderGenericOgCard("Chronicle Unavailable");
  }

  const workspace = buildWorkspaceFromImportPayload(parsed.data, {
    importId: row.shortId,
    sharePath: `/c/i/${row.shortId}`,
    createdAt: row.createdAt.toISOString(),
  });

  return renderChronicleOgCard(workspace.character, row.lastZone, {
    totalDeaths: row.totalDeaths,
    bossKills: row.bossKills,
    topLootName: row.topLootName,
    topLootQuality: row.topLootQuality,
  });
}
