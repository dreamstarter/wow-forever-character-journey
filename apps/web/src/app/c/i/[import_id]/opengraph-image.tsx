import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { OG_SIZE, renderGenericOgCard } from "@/lib/og/chronicle-card";
import { renderImportedRowOgCard } from "@/lib/og/load-og-data";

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

  return renderImportedRowOgCard(row, `/c/i/${row.shortId}`);
}
