import { NextResponse } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import {
  loadChronicleSnapshotsData,
  resolveChronicleCharacter,
  type ChronicleLookup,
} from "@/lib/chronicle/load-chronicle";

export async function GET(
  request: Request,
  context: { params: Promise<{ region: string; slug: string }> },
) {
  try {
    const { region: rawRegion, slug } = await context.params;
    const regionParsed = RegionSchema.safeParse(rawRegion.toLowerCase());
    if (!regionParsed.success) {
      return NextResponse.json({ error: "Invalid region." }, { status: 400 });
    }

    const url = new URL(request.url);
    const shareId = url.searchParams.get("shareId");
    const user = await getOptionalSessionUser();

    const lookup: ChronicleLookup = shareId
      ? { kind: "share", shareId }
      : { kind: "canonical", region: regionParsed.data, slug: slug.toLowerCase() };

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
    return NextResponse.json(
      {
        error: "Failed to load character snapshots.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
