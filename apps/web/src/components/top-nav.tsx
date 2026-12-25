import { eq } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { evaluateEntitlements } from "@/lib/billing/entitlements";
import { AccountSettingsLink, TopNavLinks } from "./top-nav-links";

export async function TopNav() {
  let user: { userId: string; email?: string; displayName?: string } | null = null;
  try {
    user = await getOptionalSessionUser();
  } catch {
    user = null;
  }

  let isFreeTier = true;
  if (user) {
    try {
      const db = getDb();
      const [profile] = await db
        .select({
          planTier: schema.profiles.planTier,
          subscriptionStatus: schema.profiles.subscriptionStatus,
          subscriptionCurrentPeriodEnd: schema.profiles.subscriptionCurrentPeriodEnd,
        })
        .from(schema.profiles)
        .where(eq(schema.profiles.id, user.userId))
        .limit(1);

      if (profile) {
        const entitlements = evaluateEntitlements({
          planTier: profile.planTier,
          subscriptionStatus: profile.subscriptionStatus,
          currentPeriodEnd: profile.subscriptionCurrentPeriodEnd,
          activeCharacters: 0,
          cloudScreenshots: 0,
        });
        isFreeTier = !entitlements.isSoloPro;
      }
    } catch {
      isFreeTier = true;
    }
  }

  const accountLabel = user
    ? user.displayName ??
      (user.email && !user.email.endsWith("@users.hearthandtrail.app")
        ? user.email
        : user.userId.slice(0, 8))
    : null;

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border-subtle)]/90 bg-[var(--bg-canvas)]/90 shadow-[0_4px_20px_rgba(0,0,0,0.35)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3 lg:gap-6">
          <Link
            href="/"
            aria-label="Hearth and Trail Home"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-sm font-semibold tracking-wide text-[var(--accent-gold)]"
          >
            <Image
              src="/brand/hearth-and-trail-icon.png"
              alt="Hearth and Trail"
              width={28}
              height={28}
              className="h-7 w-7 rounded-md border border-[var(--border-brass)]/70 object-cover shadow-[0_0_12px_rgba(229,184,92,0.2)]"
              priority
            />
            <span className="hidden font-display tracking-wider sm:inline">
              Hearth &amp; Trail
            </span>
          </Link>

          <TopNavLinks isAuthenticated={Boolean(user)} isFreeTier={isFreeTier} />
        </div>

        <div className="flex shrink-0 items-center gap-2 text-xs sm:gap-2.5">
          {user ? (
            <>
              <span className="hidden max-w-[150px] truncate font-mono-tabular text-[var(--text-secondary)] xl:inline">
                {accountLabel}
              </span>
              <AccountSettingsLink label={accountLabel} />
              <form action="/auth/signout" method="post" className="shrink-0">
                <button
                  type="submit"
                  className="shrink-0 whitespace-nowrap rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)] sm:px-3"
                >
                  Sign Out
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/login?next=/"
              className="shrink-0 whitespace-nowrap rounded-md border border-[var(--border-brass)] bg-[var(--bg-surface)] px-3 py-1.5 font-medium text-[var(--accent-gold)] transition hover:bg-[var(--bg-elevated)]"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
