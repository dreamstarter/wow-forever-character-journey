import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChronicleWorkspaceClient } from "@/components/chronicle/chronicle-workspace-client";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import {
  loadFullChronicleWorkspace,
  resolveChronicleCharacter,
} from "@/lib/chronicle/load-chronicle";
import { formatClassName } from "@/lib/format/wow";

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
  const fallenTag = c.isHardcore && c.hcStatus === "fallen" ? " [Fallen Hardcore]" : "";
  const title = `${c.firstName} ${c.surname} (Lv ${c.currentLevel} ${formatClassName(c.classFile)})${fallenTag} — Hearth and Trail`;
  const description = `Shared Chronicle of ${c.firstName} ${c.surname} (${c.region.toUpperCase()} • ${c.rulesetSlug}) on World of Warcraft: Forever.`;
  return {
    title,
    description,
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "Hearth and Trail",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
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
