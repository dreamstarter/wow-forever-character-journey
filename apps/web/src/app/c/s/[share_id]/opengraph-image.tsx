import { resolveChronicleCharacter } from "@/lib/chronicle/load-chronicle";
import {
  OG_SIZE,
  renderChronicleOgCard,
  renderGenericOgCard,
} from "@/lib/og/chronicle-card";
import { loadCharacterOgSummary } from "@/lib/og/load-og-data";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function ShareChronicleOgImage({
  params,
}: {
  params: Promise<{ share_id: string }>;
}) {
  const { share_id } = await params;

  const resolved = await resolveChronicleCharacter({
    lookup: {
      kind: "share",
      shareId: share_id,
    },
    viewerUserId: null,
  });

  if (!resolved) {
    return renderGenericOgCard("Private Chronicle");
  }

  const { lastZone, summaryStats } = await loadCharacterOgSummary(resolved.character.id);
  return renderChronicleOgCard(resolved.character, lastZone, summaryStats);
}
