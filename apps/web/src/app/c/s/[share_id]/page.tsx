import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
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
  params: Promise<{ share_id: string }>;
}): Promise<Metadata> {
  const { share_id } = await params;
  const user = await getOptionalSessionUser().catch(() => null);
  const resolved = await resolveChronicleCharacter({
    lookup: { kind: "share", shareId: share_id },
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
    canonicalPath: `/c/s/${c.shareId}`,
  });
}

export default async function ShareChroniclePage({
  params,
}: {
  params: Promise<{ share_id: string }>;
}) {
  const { share_id } = await params;
  const user = await getOptionalSessionUser().catch(() => null);
  const workspace = await loadFullChronicleWorkspace({
    lookup: { kind: "share", shareId: share_id },
    viewerUserId: user?.userId ?? null,
  });

  if (!workspace) {
    notFound();
  }

  return <ChronicleWorkspaceClient initialData={workspace} />;
}
