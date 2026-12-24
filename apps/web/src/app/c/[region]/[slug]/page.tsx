import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { RegionSchema } from "@hearth-and-trail/shared";
import { ExportChroniclePayloadSchema } from "@hearth-and-trail/shared/export-codec";
import { ChronicleWorkspaceClient } from "@/components/chronicle/chronicle-workspace-client";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { buildWorkspaceFromImportPayload } from "@/lib/chronicle/import-adapter";
import {
  loadFullChronicleWorkspace,
  resolveChronicleCharacter,
} from "@/lib/chronicle/load-chronicle";
import { buildChronicleMetadata } from "@/lib/og/og-meta";

export const dynamic = "force-dynamic";

async function loadImportedFallback(realmSlug: string, characterSlug: string) {
  const [row] = await getDb()
    .select()
    .from(schema.importedChronicles)
    .where(
      and(
        eq(schema.importedChronicles.realmSlug, realmSlug),
        eq(schema.importedChronicles.characterSlug, characterSlug),
      ),
    )
    .orderBy(desc(schema.importedChronicles.createdAt))
    .limit(1)
    .catch(() => []);

  if (!row) return null;
  const parsed = ExportChroniclePayloadSchema.safeParse(row.payload);
  if (!parsed.success) return null;
  return { row, payload: parsed.data };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ region: string; slug: string }>;
}): Promise<Metadata> {
  const { region: rawRegion, slug: rawSlug } = await params;
  const regionSlug = rawRegion.toLowerCase();
  const slug = rawSlug.toLowerCase();
  const regionParsed = RegionSchema.safeParse(regionSlug);

  if (regionParsed.success) {
    const user = await getOptionalSessionUser().catch(() => null);
    const resolved = await resolveChronicleCharacter({
      lookup: {
        kind: "canonical",
        region: regionParsed.data,
        slug,
      },
      viewerUserId: user?.userId ?? null,
    });

    if (resolved) {
      const c = resolved.character;
      const [latestZone] = await getDb()
        .select({ zoneName: schema.journeyEvents.zoneName })
        .from(schema.journeyEvents)
        .where(eq(schema.journeyEvents.characterId, c.id))
        .orderBy(desc(schema.journeyEvents.occurredAt))
        .limit(1)
        .catch(() => []);

      return buildChronicleMetadata(c, {
        lastZone: latestZone?.zoneName ?? null,
        canonicalPath: `/c/${c.region}/${c.slug}`,
      });
    }
  }

  const imported = await loadImportedFallback(regionSlug, slug);
  if (!imported) {
    return { title: "Chronicle Not Found — Hearth and Trail" };
  }

  const workspace = buildWorkspaceFromImportPayload(imported.payload, {
    importId: imported.row.shortId,
    sharePath: `/c/${regionSlug}/${slug}`,
    createdAt: imported.row.createdAt.toISOString(),
  });

  return buildChronicleMetadata(workspace.character, {
    lastZone: imported.row.lastZone,
    canonicalPath: `/c/${regionSlug}/${slug}`,
  });
}

export default async function CanonicalChroniclePage({
  params,
}: {
  params: Promise<{ region: string; slug: string }>;
}) {
  const { region: rawRegion, slug: rawSlug } = await params;
  const regionSlug = rawRegion.toLowerCase();
  const slug = rawSlug.toLowerCase();
  const regionParsed = RegionSchema.safeParse(regionSlug);

  // Verified Battle.net canonical chronicles always take precedence so anonymous
  // Phase 1 imports can never squat verified character slugs.
  if (regionParsed.success) {
    const user = await getOptionalSessionUser().catch(() => null);
    const workspace = await loadFullChronicleWorkspace({
      lookup: {
        kind: "canonical",
        region: regionParsed.data,
        slug,
      },
      viewerUserId: user?.userId ?? null,
    });

    if (workspace) {
      return <ChronicleWorkspaceClient initialData={workspace} />;
    }
  }

  const imported = await loadImportedFallback(regionSlug, slug);
  if (!imported) {
    notFound();
  }

  const workspace = buildWorkspaceFromImportPayload(imported.payload, {
    importId: imported.row.shortId,
    sharePath: `/c/${regionSlug}/${slug}`,
    createdAt: imported.row.createdAt.toISOString(),
  });

  return <ChronicleWorkspaceClient initialData={workspace} />;
}
