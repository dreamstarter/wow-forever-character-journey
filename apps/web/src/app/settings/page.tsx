import { desc, eq } from "drizzle-orm";
import { SettingsClient, type SyncTokenItem } from "@/components/settings/settings-client";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { loadOwnedRosterCharacters } from "@/lib/chronicle/load-chronicle";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getOptionalSessionUser().catch(() => null);

  if (!user) {
    return (
      <SettingsClient
        isAuthenticated={false}
        email={null}
        bnetBattletag={null}
        initialPublicHandle={null}
        initialPublicRosterEnabled={false}
        initialPublicBio={null}
        initialCharacters={[]}
        initialTokens={[]}
      />
    );
  }

  const db = getDb();
  const [[profile], ownedCharacters, tokenRows, entitlements] = await Promise.all([
    db
      .select({
        bnetBattletag: schema.profiles.bnetBattletag,
        publicHandle: schema.profiles.publicHandle,
        publicRosterEnabled: schema.profiles.publicRosterEnabled,
        publicBio: schema.profiles.publicBio,
      })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, user.userId))
      .limit(1),
    loadOwnedRosterCharacters(user.userId),
    db
      .select({
        id: schema.syncTokens.id,
        label: schema.syncTokens.label,
        lastUsedAt: schema.syncTokens.lastUsedAt,
        revokedAt: schema.syncTokens.revokedAt,
        createdAt: schema.syncTokens.createdAt,
      })
      .from(schema.syncTokens)
      .where(eq(schema.syncTokens.userId, user.userId))
      .orderBy(desc(schema.syncTokens.createdAt)),
    getUserEntitlements(user.userId),
  ]);

  const initialTokens: SyncTokenItem[] = tokenRows.map((t) => ({
    id: t.id,
    label: t.label,
    lastUsedAt: t.lastUsedAt ? t.lastUsedAt.toISOString() : null,
    revokedAt: t.revokedAt ? t.revokedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
  }));

  return (
    <SettingsClient
      isAuthenticated
      email={user.email ?? null}
      bnetBattletag={profile?.bnetBattletag ?? null}
      initialPublicHandle={profile?.publicHandle ?? null}
      initialPublicRosterEnabled={profile?.publicRosterEnabled ?? false}
      initialPublicBio={profile?.publicBio ?? null}
      initialCharacters={ownedCharacters}
      initialTokens={initialTokens}
      billingSummary={{
        planTier: entitlements.planTier,
        isSoloPro: entitlements.isSoloPro,
        activeCharacters: entitlements.usage.activeCharacters,
        cloudScreenshots: entitlements.usage.cloudScreenshots,
        maxScreenshots: entitlements.limits.maxScreenshots,
      }}
    />
  );
}
