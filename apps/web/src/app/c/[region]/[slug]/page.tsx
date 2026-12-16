import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { RegionSchema } from "@hearth-and-trail/shared";
import { ChronicleWorkspaceClient } from "@/components/chronicle/chronicle-workspace-client";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import {
  loadFullChronicleWorkspace,
  resolveChronicleCharacter,
} from "@/lib/chronicle/load-chronicle";
import { buildChronicleMetadata } from "@/lib/og/og-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ region: string; slug: string }>;
}): Promise<Metadata> {
  const { region: rawRegion, slug } = await params;
  const regionParsed = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!regionParsed.success) {
    return { title: "Chronicle Not Found — Hearth and Trail" };
  }

  const user = await getOptionalSessionUser().catch(() => null);
  const resolved = await resolveChronicleCharacter({
    lookup: {
      kind: "canonical",
      region: regionParsed.data,
      slug: slug.toLowerCase(),
    },
    viewerUserId: user?.userId ?? null,
  });

  if (!resolved) {
    return { title: "Chronicle Not Found — Hearth and Trail" };
  }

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

export default async function CanonicalChroniclePage({
  params,
}: {
  params: Promise<{ region: string; slug: string }>;
}) {
  const { region: rawRegion, slug } = await params;
  const regionParsed = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!regionParsed.success) {
    notFound();
  }

  const user = await getOptionalSessionUser().catch(() => null);
  const workspace = await loadFullChronicleWorkspace({
    lookup: {
      kind: "canonical",
      region: regionParsed.data,
      slug: slug.toLowerCase(),
    },
    viewerUserId: user?.userId ?? null,
  });

  if (!workspace) {
    notFound();
  }

  return <ChronicleWorkspaceClient initialData={workspace} />;
}
