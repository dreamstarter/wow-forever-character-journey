import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getDb, schema } from "@/db";
import { getStripeClient } from "@/lib/billing/stripe";
import { getStripeEnv, isStripeConfigured } from "@/lib/env";

function extractSubscriptionPeriodEnd(sub: Stripe.Subscription): Date | null {
  const legacyEnd = (sub as unknown as { current_period_end?: number }).current_period_end;
  const itemEnd = sub.items?.data?.[0]?.current_period_end;
  const unix = typeof itemEnd === "number" ? itemEnd : typeof legacyEnd === "number" ? legacyEnd : null;
  return unix ? new Date(unix * 1000) : null;
}

export async function POST(request: Request) {
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "Stripe is not configured." }, { status: 503 });
  }

  const { webhookSecret } = getStripeEnv();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured." },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature header." }, { status: 400 });
  }

  const rawBody = await request.text();
  const stripe = getStripeClient();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    return NextResponse.json(
      { error: `Invalid webhook signature: ${err instanceof Error ? err.message : "unknown"}` },
      { status: 400 },
    );
  }

  const db = getDb();

  // Atomic idempotency guard: prevent concurrent duplicate deliveries from double-fulfilling
  const inserted = await db
    .insert(schema.stripeWebhookEvents)
    .values({
      eventId: event.id,
      eventType: event.type,
    })
    .onConflictDoNothing({ target: schema.stripeWebhookEvents.eventId })
    .returning({ eventId: schema.stripeWebhookEvents.eventId });

  if (inserted.length === 0) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      if (
        event.type === "checkout.session.completed" &&
        session.payment_status !== undefined &&
        session.payment_status !== "paid" &&
        session.payment_status !== "no_payment_required"
      ) {
        return NextResponse.json({ received: true, deferred: true });
      }

      const product = session.metadata?.product;
      const userId = session.metadata?.userId;

      if (product === "solo_pro" && userId) {
        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id ?? null;
        const customerId =
          typeof session.customer === "string" ? session.customer : session.customer?.id ?? null;

        await db
          .update(schema.profiles)
          .set({
            planTier: "solo_pro",
            stripeCustomerId: customerId ?? undefined,
            stripeSubscriptionId: subscriptionId,
            subscriptionStatus: "active",
          })
          .where(eq(schema.profiles.id, userId));
      } else if (product === "guild_museum" && session.metadata?.guildMuseumId) {
        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id ?? null;
        const customerId =
          typeof session.customer === "string" ? session.customer : session.customer?.id ?? null;

        await db
          .update(schema.guildMuseums)
          .set({
            planTier: "guild_museum",
            stripeCustomerId: customerId ?? undefined,
            stripeSubscriptionId: subscriptionId,
            subscriptionStatus: "active",
            updatedAt: new Date(),
          })
          .where(eq(schema.guildMuseums.id, session.metadata.guildMuseumId));
      } else if (product === "keepsake_poster") {
        const paymentIntentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

        await db
          .update(schema.keepsakeOrders)
          .set({
            status: "paid",
            stripePaymentIntentId: paymentIntentId,
            paidAt: new Date(),
          })
          .where(eq(schema.keepsakeOrders.stripeCheckoutSessionId, session.id));
      }
    } else if (
      event.type === "customer.subscription.updated" ||
      event.type === "customer.subscription.deleted"
    ) {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
      const isActive =
        event.type !== "customer.subscription.deleted" &&
        (sub.status === "active" || sub.status === "trialing");

      if (customerId) {
        if (sub.metadata?.product === "guild_museum" && sub.metadata?.guildMuseumId) {
          await db
            .update(schema.guildMuseums)
            .set({
              planTier: isActive ? "guild_museum" : "free",
              stripeSubscriptionId: sub.id,
              subscriptionStatus: sub.status,
              subscriptionCurrentPeriodEnd: extractSubscriptionPeriodEnd(sub),
              updatedAt: new Date(),
            })
            .where(eq(schema.guildMuseums.id, sub.metadata.guildMuseumId));
        } else {
          let handledAsGuildMuseum = false;
          if (sub.metadata?.product !== "solo_pro") {
            const [matchingMuseum] = await db
              .select({ id: schema.guildMuseums.id })
              .from(schema.guildMuseums)
              .where(eq(schema.guildMuseums.stripeSubscriptionId, sub.id))
              .limit(1);

            if (matchingMuseum) {
              handledAsGuildMuseum = true;
              await db
                .update(schema.guildMuseums)
                .set({
                  planTier: isActive ? "guild_museum" : "free",
                  stripeSubscriptionId: sub.id,
                  subscriptionStatus: sub.status,
                  subscriptionCurrentPeriodEnd: extractSubscriptionPeriodEnd(sub),
                  updatedAt: new Date(),
                })
                .where(eq(schema.guildMuseums.id, matchingMuseum.id));
            }
          }

          if (!handledAsGuildMuseum) {
            await db
              .update(schema.profiles)
              .set({
                planTier: isActive ? "solo_pro" : "free",
                stripeSubscriptionId: sub.id,
                subscriptionStatus: sub.status,
                subscriptionCurrentPeriodEnd: extractSubscriptionPeriodEnd(sub),
              })
              .where(eq(schema.profiles.stripeCustomerId, customerId));
          }
        }
      }
    }
  } catch (err) {
    // Allow Stripe to retry fulfillment if processing failed after claiming the event row
    await db
      .delete(schema.stripeWebhookEvents)
      .where(eq(schema.stripeWebhookEvents.eventId, event.id))
      .catch(() => undefined);
    throw err;
  }

  return NextResponse.json({ received: true });
}
