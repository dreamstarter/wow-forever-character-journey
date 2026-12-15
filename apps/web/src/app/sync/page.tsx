import { desc, eq, inArray, sql } from "drizzle-orm";
import {
  SyncCenterClient,
  type SyncCharacterOverview,
  type SyncRunOverview,
} from "@/components/sync/sync-center-client";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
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

    const chars = await db
      .select()
      .from(schema.characters)
      .where(eq(schema.characters.userId, user.userId))
      .orderBy(desc(schema.characters.lastAddonSyncAt), desc(schema.characters.currentLevel));

    const charIds = chars.map((c) => c.id);
    const eventCounts = new Map<string, number>();
    const snapshotCounts = new Map<string, number>();
    const screenshotCounts = new Map<string, number>();

    if (charIds.length > 0) {
      const [evRows, snapRows, shotRows] = await Promise.all([
        db
          .select({
            characterId: schema.journeyEvents.characterId,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.journeyEvents)
          .where(inArray(schema.journeyEvents.characterId, charIds))
          .groupBy(schema.journeyEvents.characterId),
        db
          .select({
            characterId: schema.characterSnapshots.characterId,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.characterSnapshots)
          .where(inArray(schema.characterSnapshots.characterId, charIds))
          .groupBy(schema.characterSnapshots.characterId),
        db
          .select({
            characterId: schema.screenshots.characterId,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.screenshots)
          .where(inArray(schema.screenshots.characterId, charIds))
          .groupBy(schema.screenshots.characterId),
      ]);

      for (const r of evRows) eventCounts.set(r.characterId, r.count);
      for (const r of snapRows) snapshotCounts.set(r.characterId, r.count);
      for (const r of shotRows) screenshotCounts.set(r.characterId, r.count);
    }

    initialCharacters = chars.map((c) => ({
      id: c.id,
      shareId: c.shareId,
      region: c.region,
      firstName: c.firstName,
      surname: c.surname,
      slug: c.slug,
      rulesetSlug: c.rulesetSlug,
      isHardcore: c.isHardcore,
      hcStatus: c.hcStatus,
      fallenLevel: c.fallenLevel,
      fallenZone: c.fallenZone,
      fallenKiller: c.fallenKiller,
      classFile: c.classFile,
      raceFile: c.raceFile,
      faction: c.faction,
      currentLevel: c.currentLevel,
      currentMoneyCopper: c.currentMoneyCopper,
      totalPlayedSeconds: c.totalPlayedSeconds,
      isPublic: c.isPublic,
      bnetVerifiedOwner: c.bnetVerifiedOwner,
      avatarUrl: c.avatarUrl,
      bnetSyncStatus: c.bnetSyncStatus,
      lastAddonSyncAt: c.lastAddonSyncAt ? c.lastAddonSyncAt.toISOString() : null,
      lastBnetSyncAt: c.lastBnetSyncAt ? c.lastBnetSyncAt.toISOString() : null,
      counts: {
        events: eventCounts.get(c.id) ?? 0,
        snapshots: snapshotCounts.get(c.id) ?? 0,
        screenshots: screenshotCounts.get(c.id) ?? 0,
      },
    }));

    const [runs, tokenHealth] = await Promise.all([
      db
        .select()
        .from(schema.syncRuns)
        .where(eq(schema.syncRuns.userId, user.userId))
        .orderBy(desc(schema.syncRuns.createdAt))
        .limit(10),
      loadUserSyncTokenHealth(user.userId),
    ]);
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
