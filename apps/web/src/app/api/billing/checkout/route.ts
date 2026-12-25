import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireSessionUser } from "@/lib/auth/resolve-request-user";
import {
  GUILD_MUSEUM_PRICE_CENTS,
  KEEPSAKE_POSTER_PRICE_CENTS,
  PROFILE_THEMES,
  SOLO_PRO_PRICE_CENTS,
} from "@/lib/billing/constants";
import { getStripeClient, resolveAppOrigin } from "@/lib/billing/stripe";
import { getStripeEnv, isStripeConfigured } from "@/lib/env";
import { requireGuildMuseumOfficer } from "@/lib/guild/authorization";
import { handleApiError, parseJsonBody } from "@/lib/http/api-helpers";

const CheckoutRequestSchema = z.discriminatedUnion("product", [
  z.object({
    product: z.literal("solo_pro"),
  }),
  z.object({
    product: z.literal("keepsake_poster"),
    characterId: z.string().uuid(),
    posterTheme: z.enum(PROFILE_THEMES).default("parchment"),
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

    const parsed = await parseJsonBody(
      request,
      CheckoutRequestSchema,
      "Invalid checkout request.",
    );
    if (!parsed.ok) return parsed.response;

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
      const access = await requireGuildMuseumOfficer(
        db,
        parsed.data.guildMuseumId,
        user.userId,
        "Only the GM or an officer can upgrade this Guild Museum.",
      );
      if (!access.ok) {
        return NextResponse.json({ error: access.error }, { status: access.status });
      }
      const museum = access.museum;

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
    return handleApiError(err, "Failed to start Stripe checkout session.");
  }
}
