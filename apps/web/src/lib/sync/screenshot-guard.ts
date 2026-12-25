import { and, eq } from "drizzle-orm";
import { schema, type getDb } from "@/db";
import { getUserEntitlements } from "@/lib/billing/entitlements";

type DbClient = ReturnType<typeof getDb>;

export type ScreenshotAccessResult =
  | { ok: true; characterId: string; isOverwrite: boolean }
  | { ok: false; status: 404 | 400 | 402; error: string; upgradeUrl?: string };

/**
 * Shared authorization & Free-tier screenshot cap gate for `/sign` and `/commit` endpoints.
 */
export async function verifyScreenshotUploadAccess(params: {
  db: DbClient;
  userId: string;
  characterId: string;
  eventId?: string | null;
  storagePath: string;
}): Promise<ScreenshotAccessResult> {
  const { db, userId, characterId, eventId, storagePath } = params;

  const [character] = await db
    .select({ id: schema.characters.id, userId: schema.characters.userId })
    .from(schema.characters)
    .where(and(eq(schema.characters.id, characterId), eq(schema.characters.userId, userId)))
    .limit(1);

  if (!character) {
    return { ok: false, status: 404, error: "Character not found." };
  }

  if (eventId) {
    const [event] = await db
      .select({ id: schema.journeyEvents.id })
      .from(schema.journeyEvents)
      .where(
        and(
          eq(schema.journeyEvents.id, eventId),
          eq(schema.journeyEvents.characterId, character.id),
        ),
      )
      .limit(1);

    if (!event) {
      return { ok: false, status: 400, error: "Event does not belong to target character." };
    }
  }

  // Allow overwriting an existing screenshot path without counting against the Free tier cap.
  const [existingShot] = await db
    .select({ id: schema.screenshots.id })
    .from(schema.screenshots)
    .where(eq(schema.screenshots.storagePath, storagePath))
    .limit(1);

  if (!existingShot) {
    const entitlements = await getUserEntitlements(userId);
    if (!entitlements.canUploadScreenshot) {
      return {
        ok: false,
        status: 402,
        error:
          "Free tier limit reached (20 cloud screenshots). Upgrade to Solo Pro for unlimited HD screenshot storage.",
        upgradeUrl: "/pricing",
      };
    }
  }

  return { ok: true, characterId: character.id, isOverwrite: Boolean(existingShot) };
}
