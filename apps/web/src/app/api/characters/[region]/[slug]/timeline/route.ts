import { NextResponse } from "next/server";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { buildChronicleAnalytics } from "@/lib/chronicle/analytics";
import {
  loadChronicleTimelineData,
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
    const eventType = url.searchParams.get("type");
    const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "1000", 10);
    const rawOffset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 2000) : 1000;
    const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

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

    const timeline = await loadChronicleTimelineData(resolved.character.id, {
      limit,
      offset,
      eventType,
    });

    const analytics = buildChronicleAnalytics(
      timeline.events.map((ev) => ({
        eventType: ev.eventType,
        occurredAt: ev.occurredAt,
        level: ev.level,
        playedSeconds: ev.playedSeconds,
        moneyCopper: ev.moneyCopper,
        zoneName: ev.zoneName,
      })),
      [],
    );

    return NextResponse.json({
      character: resolved.character,
      isOwner: resolved.isOwner,
      events: timeline.events,
      totalEvents: timeline.totalEvents,
      screenshots: timeline.screenshots,
      analytics,
      limit,
      offset,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to load character timeline.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
