import { desc, eq } from "drizzle-orm";
import {
  SyncCenterClient,
  type SyncCharacterOverview,
  type SyncRunOverview,
} from "@/components/sync/sync-center-client";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { loadOwnedRosterCharacters } from "@/lib/chronicle/load-chronicle";
import type { SyncTokenHealthSummary } from "@/lib/sync/diagnostics";
import { loadUserSyncTokenHealth } from "@/lib/sync/token-health";

export const dynamic = "force-dynamic";

export default async function SyncPage({
  searchParams,
}: {
  searchParams: Promise<{ bnet?: string; discovered?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const user = await getOptionalSessionUser();

  let bnetBattletag: string | null = null;
  let initialCharacters: SyncCharacterOverview[] = [];
  let initialSyncRuns: SyncRunOverview[] = [];
  let initialTokenHealth: SyncTokenHealthSummary = {
    activeCount: 0,
    revokedCount: 0,
    lastUsedAt: null,
  };

  if (user) {
    const db = getDb();
    const [profile] = await db
      .select({ bnetBattletag: schema.profiles.bnetBattletag })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, user.userId))
      .limit(1);

    bnetBattletag = profile?.bnetBattletag ?? null;

    const [ownedChars, runs, tokenHealth] = await Promise.all([
      loadOwnedRosterCharacters(user.userId),
      db
        .select()
        .from(schema.syncRuns)
        .where(eq(schema.syncRuns.userId, user.userId))
        .orderBy(desc(schema.syncRuns.createdAt))
        .limit(10),
      loadUserSyncTokenHealth(user.userId),
    ]);
    initialCharacters = ownedChars;
    initialTokenHealth = tokenHealth;

    initialSyncRuns = runs.map((run) => ({
      id: run.id,
      source: run.source,
      status: run.status,
      eventsInserted: run.eventsInserted,
      eventsSkipped: run.eventsSkipped,
      snapshotsInserted: run.snapshotsInserted,
      snapshotsSkipped: run.snapshotsSkipped,
      screenshotsUploaded: run.screenshotsUploaded,
      warnings: run.warnings,
      createdAt: run.createdAt.toISOString(),
    }));
  }

  const bnetQueryBanner = params.bnet
    ? {
        status: params.bnet,
        discovered: params.discovered,
        reason: params.reason,
      }
    : null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-8 border-b border-[var(--border-subtle)] pb-6">
        <span className="font-mono text-xs tracking-widest text-[var(--accent-gold)] uppercase">
          Chronicle Sync Bridge
        </span>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          Sync Your WoW: Forever Journey
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
          Append-only ingestion guarantees your cloud chronicle can never be wiped by client
          cold-start bugs. Screenshots are resized client-side to WebP and uploaded directly to
          private storage.
        </p>
      </header>

      <SyncCenterClient
        isAuthenticated={Boolean(user)}
        bnetBattletag={bnetBattletag}
        bnetQueryBanner={bnetQueryBanner}
        initialCharacters={initialCharacters}
        initialSyncRuns={initialSyncRuns}
        initialTokenHealth={initialTokenHealth}
      />
    </main>
  );
}
