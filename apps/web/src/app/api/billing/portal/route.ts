import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { getStripeClient, resolveAppOrigin } from "@/lib/billing/stripe";
import { isStripeConfigured } from "@/lib/env";

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();

    if (!isStripeConfigured()) {
      return NextResponse.json(
        { error: "Stripe is not configured on this server." },
        { status: 503 },
      );
    }

    const db = getDb();
    const [profile] = await db
      .select({ stripeCustomerId: schema.profiles.stripeCustomerId })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, user.userId))
      .limit(1);

    if (!profile?.stripeCustomerId) {
      return NextResponse.json(
        { error: "No active billing profile found for this account yet." },
        { status: 404 },
      );
    }

    const stripe = getStripeClient();
    const appOrigin = resolveAppOrigin(request);
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: profile.stripeCustomerId,
      return_url: `${appOrigin}/settings`,
    });

    return NextResponse.json({ url: portalSession.url });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to open billing portal." },
      { status: 500 },
    );
  }
}
