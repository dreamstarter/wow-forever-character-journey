import type { Metadata } from "next";
import { PricingClient } from "@/components/billing/pricing-client";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { loadOwnedRosterCharacters } from "@/lib/chronicle/load-chronicle";
import { isStripeConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing & Keepsakes — Hearth and Trail",
  description:
    "Compare Free, Solo Pro, and Level 1–60 Journey Poster keepsakes. The in-game HearthAndTrail addon stays 100% free forever.",
};

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const query = await searchParams;
  const user = await getOptionalSessionUser().catch(() => null);
  const stripeConfigured = isStripeConfigured();

  if (!user) {
    return (
      <PricingClient
        isAuthenticated={false}
        planTier="free"
        isSoloPro={false}
        cloudScreenshots={0}
        activeCharacters={0}
        stripeConfigured={stripeConfigured}
        characters={[]}
        checkoutStatus={query.checkout ?? null}
      />
    );
  }

  const [entitlements, roster] = await Promise.all([
    getUserEntitlements(user.userId),
    loadOwnedRosterCharacters(user.userId),
  ]);

  return (
    <PricingClient
      isAuthenticated
      planTier={entitlements.planTier}
      isSoloPro={entitlements.isSoloPro}
      cloudScreenshots={entitlements.usage.cloudScreenshots}
      activeCharacters={entitlements.usage.activeCharacters}
      stripeConfigured={stripeConfigured}
      characters={roster.map((c) => ({
        id: c.id,
        region: c.region,
        slug: c.slug,
        label: `${c.firstName} ${c.surname}`.trim(),
        level: c.currentLevel,
      }))}
      checkoutStatus={query.checkout ?? null}
    />
  );
}
