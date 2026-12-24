import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ExportChroniclePayloadSchema } from "@hearth-and-trail/shared/export-codec";
import { ChronicleWorkspaceClient } from "@/components/chronicle/chronicle-workspace-client";
import { getDb, schema } from "@/db";
import { buildWorkspaceFromImportPayload } from "@/lib/chronicle/import-adapter";
import { buildChronicleMetadata } from "@/lib/og/og-meta";

export const dynamic = "force-dynamic";

async function loadImportedRow(shortId: string) {
  const [row] = await getDb()
    .select()
    .from(schema.importedChronicles)
    .where(eq(schema.importedChronicles.shortId, shortId))
    .limit(1);
  if (!row) return null;
  const parsed = ExportChroniclePayloadSchema.safeParse(row.payload);
  if (!parsed.success) return null;
  return { row, payload: parsed.data };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ import_id: string }>;
}): Promise<Metadata> {
  const { import_id } = await params;
  const loaded = await loadImportedRow(import_id).catch(() => null);
  if (!loaded) {
    return { title: "Imported Chronicle Not Found — Hearth and Trail" };
  }

  const workspace = buildWorkspaceFromImportPayload(loaded.payload, {
    importId: loaded.row.shortId,
    sharePath: `/c/i/${loaded.row.shortId}`,
    createdAt: loaded.row.createdAt.toISOString(),
  });

  return buildChronicleMetadata(workspace.character, {
    lastZone: loaded.row.lastZone,
    canonicalPath: `/c/i/${loaded.row.shortId}`,
  });
}

export default async function ImportedChroniclePage({
  params,
}: {
  params: Promise<{ import_id: string }>;
}) {
  const { import_id } = await params;
  const loaded = await loadImportedRow(import_id);
  if (!loaded) {
    notFound();
  }

  const workspace = buildWorkspaceFromImportPayload(loaded.payload, {
    importId: loaded.row.shortId,
    sharePath: `/c/i/${loaded.row.shortId}`,
    createdAt: loaded.row.createdAt.toISOString(),
  });

  return <ChronicleWorkspaceClient initialData={workspace} />;
}
