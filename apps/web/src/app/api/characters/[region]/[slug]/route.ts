import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { getChronicleSharePath } from "@/lib/format/wow";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const PatchCharacterSchema = z
  .object({
    isPublic: z.boolean().optional(),
    allowDirectoryListing: z.boolean().optional(),
    guildOptIn: z.boolean().optional(),
    leaderboardOptIn: z.boolean().optional(),
    leaveGuild: z.boolean().optional(),
    fallenEpitaph: z
      .string()
      .trim()
      .max(280, "Epitaph must be 280 characters or fewer.")
      .nullable()
      .optional(),
    profileTheme: z
      .enum(["standard", "parchment", "dark_fantasy", "class_themed"])
      .optional(),
  })
  .refine(
    (data) =>
      data.isPublic !== undefined ||
      data.allowDirectoryListing !== undefined ||
      data.guildOptIn !== undefined ||
      data.leaderboardOptIn !== undefined ||
      data.leaveGuild !== undefined ||
      data.fallenEpitaph !== undefined ||
      data.profileTheme !== undefined,
    {
      message: "Provide at least one character setting to update.",
    },
  );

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

    if (parsed.data.leaderboardOptIn === true) {
      const [existing] = await db
        .select({
          id: schema.characters.id,
          isPublic: schema.characters.isPublic,
          bnetVerifiedOwner: schema.characters.bnetVerifiedOwner,
        })
        .from(schema.characters)
        .where(
          and(
            eq(schema.characters.userId, user.userId),
            eq(schema.characters.region, regionParsed.data),
            eq(schema.characters.slug, slug),
          ),
        )
        .limit(1);

      if (!existing) {
        return NextResponse.json({ error: "Character not found." }, { status: 404 });
      }
      if (!existing.bnetVerifiedOwner) {
        return NextResponse.json(
          {
            error:
              "Verify character ownership via Battle.net before opting into public leaderboards.",
          },
          { status: 400 },
        );
      }
    }

    const updateValues: Partial<typeof schema.characters.$inferInsert> = {};
    if (parsed.data.isPublic !== undefined) {
      updateValues.isPublic = parsed.data.isPublic;
      if (!parsed.data.isPublic) {
        updateValues.allowDirectoryListing = false;
        updateValues.guildOptIn = false;
        updateValues.leaderboardOptIn = false;
      }
    }
    if (parsed.data.allowDirectoryListing !== undefined && parsed.data.isPublic !== false) {
      updateValues.allowDirectoryListing = parsed.data.allowDirectoryListing;
    }
    if (parsed.data.guildOptIn !== undefined && parsed.data.isPublic !== false) {
      updateValues.guildOptIn = parsed.data.guildOptIn;
    }
    if (parsed.data.leaderboardOptIn !== undefined && parsed.data.isPublic !== false) {
      updateValues.leaderboardOptIn = parsed.data.leaderboardOptIn;
    }
    if (parsed.data.leaveGuild === true) {
      updateValues.guildOptIn = false;
      updateValues.guildName = null;
      updateValues.guildSlug = null;
      updateValues.guildRank = null;
    }
    if (parsed.data.fallenEpitaph !== undefined) {
      updateValues.fallenEpitaph =
        parsed.data.fallenEpitaph && parsed.data.fallenEpitaph.length > 0
          ? parsed.data.fallenEpitaph
          : null;
    }

    if (parsed.data.profileTheme !== undefined) {
      if (parsed.data.profileTheme !== "standard") {
        const entitlements = await getUserEntitlements(user.userId);
        if (!entitlements.canUseCustomTheme) {
          return NextResponse.json(
            {
              error: "Custom Chronicle themes require Solo Pro.",
              upgradeUrl: "/pricing",
            },
            { status: 403 },
          );
        }
      }
      updateValues.profileTheme = parsed.data.profileTheme;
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
        allowDirectoryListing: updated.allowDirectoryListing,
        guildOptIn: updated.guildOptIn,
        leaderboardOptIn: updated.leaderboardOptIn,
        guildName: updated.guildName,
        guildSlug: updated.guildSlug,
        guildRank: updated.guildRank,
        bnetVerifiedOwner: updated.bnetVerifiedOwner,
        fallenEpitaph: updated.fallenEpitaph,
        profileTheme: updated.profileTheme,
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

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ region: string; slug: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { region: rawRegion, slug: rawSlug } = await context.params;
    const regionParsed = RegionSchema.safeParse(rawRegion.toLowerCase());
    if (!regionParsed.success) {
      return NextResponse.json({ error: "Invalid region." }, { status: 400 });
    }

    const db = getDb();
    const slug = rawSlug.toLowerCase();

    const [owned] = await db
      .select({ id: schema.characters.id })
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.userId, user.userId),
          eq(schema.characters.region, regionParsed.data),
          eq(schema.characters.slug, slug),
        ),
      )
      .limit(1);

    if (!owned) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    const shotRows = await db
      .select({ storagePath: schema.screenshots.storagePath })
      .from(schema.screenshots)
      .where(eq(schema.screenshots.characterId, owned.id));

    if (shotRows.length > 0) {
      try {
        const admin = createAdminSupabaseClient();
        await admin.storage
          .from("screenshots")
          .remove(shotRows.map((s) => s.storagePath));
      } catch {
        // Soft-fail storage removal so database cascade delete always completes
      }
    }

    await db
      .delete(schema.characters)
      .where(and(eq(schema.characters.id, owned.id), eq(schema.characters.userId, user.userId)));

    return NextResponse.json({
      deleted: true,
      id: owned.id,
      region: regionParsed.data,
      slug,
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      {
        error: "Failed to remove character.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
