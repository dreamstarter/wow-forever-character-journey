import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import {
  GUILD_MUSEUM_PRICE_CENTS,
  KEEPSAKE_POSTER_PRICE_CENTS,
  SOLO_PRO_PRICE_CENTS,
} from "@/lib/billing/constants";
import { getStripeClient, resolveAppOrigin } from "@/lib/billing/stripe";
import { getStripeEnv, isStripeConfigured } from "@/lib/env";

const CheckoutRequestSchema = z.discriminatedUnion("product", [
  z.object({
    product: z.literal("solo_pro"),
  }),
  z.object({
    product: z.literal("keepsake_poster"),
    characterId: z.string().uuid(),
    posterTheme: z
      .enum(["standard", "parchment", "dark_fantasy", "class_themed"])
      .default("parchment"),
  }),
  z.object({
    product: z.literal("guild_museum"),
    guildMuseumId: z.string().uuid(),
  }),
]);

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();

    if (!isStripeConfigured()) {
      return NextResponse.json(
        {
          error:
            "Stripe checkout is not yet configured on this server. Add STRIPE_SECRET_KEY in apps/web/.env.local to enable live payments.",
          code: "stripe_not_configured",
        },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = CheckoutRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid checkout request.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const stripe = getStripeClient();
    const stripeEnv = getStripeEnv();
    const appOrigin = resolveAppOrigin(request);

    const [profile] = await db
      .select({
        id: schema.profiles.id,
        stripeCustomerId: schema.profiles.stripeCustomerId,
      })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, user.userId))
      .limit(1);

    let customerId = profile?.stripeCustomerId ?? null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email ?? undefined,
        metadata: { userId: user.userId },
      });
      customerId = customer.id;
      await db
        .update(schema.profiles)
        .set({ stripeCustomerId: customerId })
        .where(eq(schema.profiles.id, user.userId));
    }

    if (parsed.data.product === "solo_pro") {
      const lineItem = stripeEnv.soloProPriceId
        ? { price: stripeEnv.soloProPriceId, quantity: 1 }
        : {
            price_data: {
              currency: "usd",
              recurring: { interval: "month" as const },
              unit_amount: SOLO_PRO_PRICE_CENTS,
              product_data: {
                name: "Hearth and Trail — Solo Pro",
                description:
                  "Unlimited characters, unlimited HD screenshot storage, full-res map replays, and custom Chronicle themes.",
              },
            },
            quantity: 1,
          };

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        line_items: [lineItem],
        success_url: `${appOrigin}/pricing?checkout=success&product=solo_pro`,
        cancel_url: `${appOrigin}/pricing?checkout=cancelled`,
        metadata: {
          userId: user.userId,
          product: "solo_pro",
        },
        subscription_data: {
          metadata: {
            userId: user.userId,
            product: "solo_pro",
          },
        },
      });

      return NextResponse.json({ url: session.url, sessionId: session.id });
    }

    if (parsed.data.product === "guild_museum") {
      const [museum] = await db
        .select({
          id: schema.guildMuseums.id,
          region: schema.guildMuseums.region,
          faction: schema.guildMuseums.faction,
          guildSlug: schema.guildMuseums.guildSlug,
          guildName: schema.guildMuseums.guildName,
          ownerUserId: schema.guildMuseums.ownerUserId,
        })
        .from(schema.guildMuseums)
        .where(eq(schema.guildMuseums.id, parsed.data.guildMuseumId))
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
          { error: "Only the GM or an officer can upgrade this Guild Museum." },
          { status: 403 },
        );
      }

      const guildPath = `/g/${museum.region}/${museum.faction}/${museum.guildSlug}`;
      const lineItem = stripeEnv.guildMuseumPriceId
        ? { price: stripeEnv.guildMuseumPriceId, quantity: 1 }
        : {
            price_data: {
              currency: "usd",
              recurring: { interval: "month" as const },
              unit_amount: GUILD_MUSEUM_PRICE_CENTS,
              product_data: {
                name: `Guild Museum — <${museum.guildName}>`,
                description:
                  "Unlimited raid-night photo albums, custom branding, private guild mode, and Discord raid-night recaps.",
              },
            },
            quantity: 1,
          };

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        line_items: [lineItem],
        success_url: `${appOrigin}${guildPath}?checkout=success&product=guild_museum`,
        cancel_url: `${appOrigin}${guildPath}?checkout=cancelled`,
        metadata: {
          userId: user.userId,
          product: "guild_museum",
          guildMuseumId: museum.id,
        },
        subscription_data: {
          metadata: {
            userId: user.userId,
            product: "guild_museum",
            guildMuseumId: museum.id,
          },
        },
      });

      return NextResponse.json({ url: session.url, sessionId: session.id });
    }

    const [character] = await db
      .select({
        id: schema.characters.id,
        region: schema.characters.region,
        slug: schema.characters.slug,
        firstName: schema.characters.firstName,
        surname: schema.characters.surname,
        currentLevel: schema.characters.currentLevel,
      })
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.id, parsed.data.characterId),
          eq(schema.characters.userId, user.userId),
        ),
      )
      .limit(1);

    if (!character) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    const charLabel = `${character.firstName} ${character.surname}`.trim();
    const lineItem = stripeEnv.keepsakePosterPriceId
      ? { price: stripeEnv.keepsakePosterPriceId, quantity: 1 }
      : {
          price_data: {
            currency: "usd",
            unit_amount: KEEPSAKE_POSTER_PRICE_CENTS,
            product_data: {
              name: `Journey Poster Keepsake — ${charLabel}`,
              description: `High-resolution Level 1–${character.currentLevel} Journey infographic PNG & print-ready PDF.`,
            },
          },
          quantity: 1,
        };

    const posterPath = `/c/${character.region}/${character.slug}/poster`;
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer: customerId,
      line_items: [lineItem],
      success_url: `${appOrigin}${posterPath}?checkout=success&theme=${encodeURIComponent(parsed.data.posterTheme)}`,
      cancel_url: `${appOrigin}${posterPath}?checkout=cancelled`,
      metadata: {
        userId: user.userId,
        product: "keepsake_poster",
        characterId: character.id,
        posterTheme: parsed.data.posterTheme,
      },
    });

    await db.insert(schema.keepsakeOrders).values({
      userId: user.userId,
      characterId: character.id,
      stripeCheckoutSessionId: session.id,
      status: "pending",
      amountCents: KEEPSAKE_POSTER_PRICE_CENTS,
      currency: "usd",
      posterTheme: parsed.data.posterTheme,
    });

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      {
        error: "Failed to start Stripe checkout session.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
