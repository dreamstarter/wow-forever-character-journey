import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { serializeCharacter } from "@/lib/chronicle/load-chronicle";
import {
  renderGenericOgCard,
  renderMilestoneOgCard,
  type MilestoneCardKind,
} from "@/lib/og/chronicle-card";
import { signScreenshotPaths } from "@/lib/supabase/storage";

export const runtime = "nodejs";

const UUID_SCHEMA = z.string().uuid();
const KIND_SCHEMA = z.enum(["level", "hc_survival", "fallen", "pace"]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const shareId = searchParams.get("shareId") ?? "";
  const rawKind = searchParams.get("kind") ?? "level";
  const rawEventId = searchParams.get("eventId");

  if (!UUID_SCHEMA.safeParse(shareId).success) {
    return renderGenericOgCard("Milestone Card Not Found");
  }
  const parsedKind = KIND_SCHEMA.safeParse(rawKind);
  const kind: MilestoneCardKind = parsedKind.success ? parsedKind.data : "level";

  const db = getDb();
  const [row] = await db
    .select()
    .from(schema.characters)
    .where(and(eq(schema.characters.shareId, shareId), eq(schema.characters.isPublic, true)))
    .limit(1);

  if (!row) {
    return renderGenericOgCard("Private Chronicle");
  }

  const dto = serializeCharacter(row);

  let targetEventId: string | null =
    rawEventId && UUID_SCHEMA.safeParse(rawEventId).success ? rawEventId : null;
  if (!targetEventId && kind === "fallen" && row.fallenEventId) {
    targetEventId = row.fallenEventId;
  }

  let level =
    kind === "fallen" && row.fallenLevel ? row.fallenLevel : row.currentLevel;
  let zone =
    kind === "fallen" ? row.fallenZone || "Azeroth" : "Azeroth";
  let playedSeconds = row.totalPlayedSeconds;
  let killerName = row.fallenKiller;
  let deathScreenshotUrl: string | null = null;

  if (targetEventId) {
    const [ev] = await db
      .select()
      .from(schema.journeyEvents)
      .where(
        and(
          eq(schema.journeyEvents.id, targetEventId),
          eq(schema.journeyEvents.characterId, row.id),
        ),
      )
      .limit(1);

    if (ev) {
      level = ev.level;
      zone = ev.zoneName ?? ev.instanceName ?? zone;
      playedSeconds = ev.playedSeconds ?? playedSeconds;
      const rawKiller = ev.payload?.killerName;
      if (typeof rawKiller === "string" && rawKiller) {
        killerName = rawKiller;
      }

      const [shot] = await db
        .select({ storagePath: schema.screenshots.storagePath })
        .from(schema.screenshots)
        .where(eq(schema.screenshots.eventId, ev.id))
        .limit(1);

      if (shot) {
        const signed = await signScreenshotPaths([shot.storagePath], 300);
        deathScreenshotUrl = signed.get(shot.storagePath) ?? null;
      }
    }
  } else {
    const [latest] = await db
      .select({ zoneName: schema.journeyEvents.zoneName })
      .from(schema.journeyEvents)
      .where(eq(schema.journeyEvents.characterId, row.id))
      .orderBy(desc(schema.journeyEvents.occurredAt))
      .limit(1);
    if (latest?.zoneName) {
      zone = latest.zoneName;
    }
  }

  return renderMilestoneOgCard({
    character: dto,
    kind,
    level,
    zone,
    playedSeconds,
    killerName,
    epitaph: row.fallenEpitaph,
    deathScreenshotUrl,
  });
}
