import { NextResponse } from "next/server";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import {
  loadChronicleSnapshotsData,
  resolveChronicleCharacter,
  type ChronicleLookup,
} from "@/lib/chronicle/load-chronicle";
import { handleApiError, parseRegionParam } from "@/lib/http/api-helpers";

export async function GET(
  request: Request,
  context: { params: Promise<{ region: string; slug: string }> },
) {
  try {
    const { region: rawRegion, slug } = await context.params;
    const regionParsed = parseRegionParam(rawRegion);
    if (!regionParsed.ok) return regionParsed.response;

    const url = new URL(request.url);
    const shareId = url.searchParams.get("shareId");
    const user = await getOptionalSessionUser();

    const lookup: ChronicleLookup = shareId
      ? { kind: "share", shareId }
      : { kind: "canonical", region: regionParsed.region, slug: slug.toLowerCase() };

    const resolved = await resolveChronicleCharacter({
      lookup,
      viewerUserId: user?.userId ?? null,
    });

    if (!resolved) {
      return NextResponse.json({ error: "Chronicle not found." }, { status: 404 });
    }

    const data = await loadChronicleSnapshotsData(resolved.character.id);

    return NextResponse.json({
      characterId: resolved.character.id,
      isOwner: resolved.isOwner,
      snapshots: data.snapshots,
      staticItems: data.staticItems,
    });
  } catch (err) {
    return handleApiError(err, "Failed to load character snapshots.");
  }
}
