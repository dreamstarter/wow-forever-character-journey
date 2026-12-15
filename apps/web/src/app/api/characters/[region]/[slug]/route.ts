import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { getChronicleSharePath } from "@/lib/format/wow";

const PatchCharacterSchema = z
  .object({
    isPublic: z.boolean().optional(),
    fallenEpitaph: z.string().trim().max(280, "Epitaph must be 280 characters or fewer.").nullable().optional(),
  })
  .refine((data) => data.isPublic !== undefined || data.fallenEpitaph !== undefined, {
    message: "Provide isPublic or fallenEpitaph to update.",
  });

export async function PATCH(
  request: Request,
  context: { params: Promise<{ region: string; slug: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { region: rawRegion, slug: rawSlug } = await context.params;
    const regionParsed = RegionSchema.safeParse(rawRegion.toLowerCase());
    if (!regionParsed.success) {
      return NextResponse.json({ error: "Invalid region." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = PatchCharacterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const slug = rawSlug.toLowerCase();

    const updateValues: { isPublic?: boolean; fallenEpitaph?: string | null } = {};
    if (parsed.data.isPublic !== undefined) {
      updateValues.isPublic = parsed.data.isPublic;
    }
    if (parsed.data.fallenEpitaph !== undefined) {
      updateValues.fallenEpitaph =
        parsed.data.fallenEpitaph && parsed.data.fallenEpitaph.length > 0
          ? parsed.data.fallenEpitaph
          : null;
    }

    const [updated] = await db
      .update(schema.characters)
      .set(updateValues)
      .where(
        and(
          eq(schema.characters.userId, user.userId),
          eq(schema.characters.region, regionParsed.data),
          eq(schema.characters.slug, slug),
        ),
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    return NextResponse.json({
      character: {
        id: updated.id,
        region: updated.region,
        slug: updated.slug,
        shareId: updated.shareId,
        isPublic: updated.isPublic,
        bnetVerifiedOwner: updated.bnetVerifiedOwner,
        fallenEpitaph: updated.fallenEpitaph,
      },
      sharePath: getChronicleSharePath(updated),
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    const code = (err as { code?: string } | null)?.code;
    if (code === "23505") {
      return NextResponse.json(
        {
          error:
            "Another Battle.net-verified account already holds the public canonical URL for this region and name.",
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      {
        error: "Failed to update character settings.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
