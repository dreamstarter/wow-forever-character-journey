import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { isGuildMuseumSubscriptionActive } from "@/lib/billing/entitlements";
import { encryptSecret } from "@/lib/crypto/token-cipher";
import { getTokenEncryptionKey } from "@/lib/env";
import { maskDiscordWebhookUrl, validateDiscordWebhookUrl } from "@/lib/guild/discord-recap";

const PatchGuildSchema = z.object({
  motto: z.string().trim().max(200).nullable().optional(),
  bannerUrl: z.string().trim().url().max(500).or(z.literal("")).nullable().optional(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Accent color must be a 6-digit hex code (e.g. #e5b85c).")
    .nullable()
    .optional(),
  isPrivate: z.boolean().optional(),
  discordWebhookUrl: z.string().trim().max(500).nullable().optional(),
  discordChannelLabel: z.string().trim().max(80).nullable().optional(),
  discordAutoRecap: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Invalid guild museum ID." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = PatchGuildSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid guild settings payload.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const [museum] = await db
      .select()
      .from(schema.guildMuseums)
      .where(eq(schema.guildMuseums.id, id))
      .limit(1);

    if (!museum) {
      return NextResponse.json({ error: "Guild museum not found." }, { status: 404 });
    }

    let authorized = museum.ownerUserId === user.userId;
    if (!authorized) {
      const [member] = await db
        .select({ role: schema.guildMuseumMembers.role })
        .from(schema.guildMuseumMembers)
        .where(
          and(
            eq(schema.guildMuseumMembers.guildMuseumId, museum.id),
            eq(schema.guildMuseumMembers.userId, user.userId),
          ),
        )
        .limit(1);
      authorized = member?.role === "gm" || member?.role === "officer";
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "Only the GM or an officer can edit Guild Museum settings." },
        { status: 403 },
      );
    }

    const isMuseumPro = isGuildMuseumSubscriptionActive(museum);
    const requestsPaidFeature =
      parsed.data.isPrivate === true ||
      (parsed.data.bannerUrl !== undefined && parsed.data.bannerUrl !== null && parsed.data.bannerUrl !== "") ||
      parsed.data.discordAutoRecap === true;

    if (requestsPaidFeature && !isMuseumPro) {
      return NextResponse.json(
        {
          error:
            "Private Guild Mode, custom banners, and automated Discord recaps require the Guild Museum Plan ($12/mo).",
          upgradeUrl: "/pricing",
        },
        { status: 403 },
      );
    }

    const updates: Partial<typeof schema.guildMuseums.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (parsed.data.motto !== undefined) {
      updates.motto = parsed.data.motto && parsed.data.motto.length > 0 ? parsed.data.motto : null;
    }
    if (parsed.data.bannerUrl !== undefined) {
      if (parsed.data.bannerUrl && !/^https:\/\//i.test(parsed.data.bannerUrl)) {
        return NextResponse.json(
          { error: "Banner URL must use HTTPS." },
          { status: 400 },
        );
      }
      updates.bannerUrl =
        parsed.data.bannerUrl && parsed.data.bannerUrl.length > 0 ? parsed.data.bannerUrl : null;
    }
    if (parsed.data.accentColor !== undefined) {
      updates.accentColor = parsed.data.accentColor || null;
    }
    if (parsed.data.isPrivate !== undefined) {
      updates.isPrivate = parsed.data.isPrivate;
    }
    if (parsed.data.discordChannelLabel !== undefined) {
      updates.discordChannelLabel = parsed.data.discordChannelLabel || null;
    }
    if (parsed.data.discordAutoRecap !== undefined) {
      updates.discordAutoRecap = parsed.data.discordAutoRecap;
    }

    let maskedWebhookUrl: string | null = null;
    if (parsed.data.discordWebhookUrl !== undefined) {
      if (!parsed.data.discordWebhookUrl || parsed.data.discordWebhookUrl === "") {
        updates.discordWebhookUrlEncrypted = null;
        maskedWebhookUrl = null;
      } else {
        if (!validateDiscordWebhookUrl(parsed.data.discordWebhookUrl)) {
          return NextResponse.json(
            {
              error:
                "Invalid Discord webhook URL. Must be an HTTPS https://discord.com/api/webhooks/... URL.",
            },
            { status: 400 },
          );
        }
        updates.discordWebhookUrlEncrypted = encryptSecret(
          parsed.data.discordWebhookUrl,
          getTokenEncryptionKey(),
        );
        maskedWebhookUrl = maskDiscordWebhookUrl(parsed.data.discordWebhookUrl);
      }
    }

    const [updated] = await db
      .update(schema.guildMuseums)
      .set(updates)
      .where(eq(schema.guildMuseums.id, museum.id))
      .returning();

    return NextResponse.json({
      ok: true,
      museum: {
        id: updated!.id,
        motto: updated!.motto,
        bannerUrl: updated!.bannerUrl,
        accentColor: updated!.accentColor,
        isPrivate: updated!.isPrivate,
        discordChannelLabel: updated!.discordChannelLabel,
        discordAutoRecap: updated!.discordAutoRecap,
        webhookConfigured: Boolean(updated!.discordWebhookUrlEncrypted),
        ...(maskedWebhookUrl !== null || parsed.data.discordWebhookUrl === ""
          ? { maskedWebhookUrl }
          : {}),
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to update guild museum." }, { status: 500 });
  }
}
