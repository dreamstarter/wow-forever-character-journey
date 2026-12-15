import { eq } from "drizzle-orm";
import { RosterHubClient } from "@/components/roster/roster-hub-client";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import {
  loadOwnedRosterCharacters,
  loadPublicShowcaseCharacters,
} from "@/lib/chronicle/load-chronicle";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let user: { userId: string; email?: string } | null = null;
  try {
    user = await getOptionalSessionUser();
  } catch {
    user = null;
  }

  let bnetBattletag: string | null = null;
  let ownedCharacters: Awaited<ReturnType<typeof loadOwnedRosterCharacters>> = [];

  if (user) {
    const db = getDb();
    const [[profile], owned] = await Promise.all([
      db
        .select({ bnetBattletag: schema.profiles.bnetBattletag })
        .from(schema.profiles)
        .where(eq(schema.profiles.id, user.userId))
        .limit(1),
      loadOwnedRosterCharacters(user.userId),
    ]);
    bnetBattletag = profile?.bnetBattletag ?? null;
    ownedCharacters = owned;
  }

  const publicShowcase = await loadPublicShowcaseCharacters(6).catch(() => []);

  return (
    <RosterHubClient
      isAuthenticated={Boolean(user)}
      bnetBattletag={bnetBattletag}
      ownedCharacters={ownedCharacters}
      publicShowcase={publicShowcase}
    />
  );
}
