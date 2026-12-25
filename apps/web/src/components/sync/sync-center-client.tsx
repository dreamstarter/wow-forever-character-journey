"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FiveMinuteSetup } from "./five-minute-setup";
import { RecentSyncRunsTable } from "./recent-sync-runs-table";
import { ScanPreviewCard } from "./scan-preview-card";
import { SyncDiagnosticsPanel } from "./sync-diagnostics-panel";
import { SyncedCharacterList } from "./synced-character-list";
import {
  readDroppedFiles,
  readForeverDirectory,
  type DiscoveredBackupFile,
  type LocalWatcherStatus,
} from "@/lib/sync/browser/fsa-reader";
import {
  clearDirectoryHandle,
  isFileSystemAccessSupported,
  loadDirectoryHandle,
  saveDirectoryHandle,
  verifyDirectoryPermission,
  type FsaDirectoryHandle,
} from "@/lib/sync/browser/handle-store";
import {
  buildPreviewFromScan,
  type PreparedScanPreview,
} from "@/lib/sync/browser/preview-builder";
import {
  executeSyncBatches,
  type SyncBatchResultLog,
} from "@/lib/sync/browser/upload-pipeline";
import {
  evaluateSyncDiagnostics,
  type SyncTokenHealthSummary,
} from "@/lib/sync/diagnostics";
import {
  CURSEFORGE_ADDON_URL,
  WATCHER_RELEASE_DOWNLOAD_URL,
} from "@/lib/downloads";

export interface SyncCharacterOverview {
  id: string;
  shareId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: string;
  isHardcore: boolean;
  hcStatus: string;
  fallenLevel: number | null;
  fallenZone: string | null;
  fallenKiller: string | null;
  classFile: string;
  raceFile: string;
  faction: string;
  currentLevel: number;
  currentMoneyCopper: number;
  totalPlayedSeconds: number;
  isPublic: boolean;
  bnetVerifiedOwner: boolean;
  avatarUrl: string | null;
  bnetSyncStatus: string;
  lastAddonSyncAt: string | null;
  lastBnetSyncAt: string | null;
  counts: {
    events: number;
    snapshots: number;
    screenshots: number;
  };
}

export interface SyncRunOverview {
  id: string;
  source: string;
  status: string;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  screenshotsUploaded: number;
  warnings: string[];
  createdAt: string;
}

export interface SyncCenterClientProps {
  isAuthenticated: boolean;
  bnetBattletag: string | null;
  bnetQueryBanner: {
    status: string;
    discovered?: string;
    reason?: string;
  } | null;
  initialCharacters: SyncCharacterOverview[];
  initialSyncRuns: SyncRunOverview[];
  initialTokenHealth?: SyncTokenHealthSummary;
}

export function SyncCenterClient({
  isAuthenticated,
  bnetBattletag,
  bnetQueryBanner,
  initialCharacters,
  initialSyncRuns,
  initialTokenHealth,
}: SyncCenterClientProps) {
  const [fsaSupported, setFsaSupported] = useState(false);
  const [rememberedHandle, setRememberedHandle] = useState<FsaDirectoryHandle | null>(null);
  const [bnetRegion, setBnetRegion] = useState<"us" | "eu" | "kr" | "tw">("us");
  const [scanning, setScanning] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [hydratingId, setHydratingId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreparedScanPreview | null>(null);
  const [syncLogs, setSyncLogs] = useState<SyncBatchResultLog[]>([]);
  const [vaultSyncedCount, setVaultSyncedCount] = useState(0);
  const [characters, setCharacters] = useState<SyncCharacterOverview[]>(initialCharacters);
  const [syncRuns, setSyncRuns] = useState<SyncRunOverview[]>(initialSyncRuns);
  const [tokenHealth, setTokenHealth] = useState<SyncTokenHealthSummary | null>(
    initialTokenHealth ?? null,
  );
  const [addonInstalled, setAddonInstalled] = useState<boolean | null>(null);
  const [addonVersion, setAddonVersion] = useState<string | null>(null);
  const [retainedBackups, setRetainedBackups] = useState<DiscoveredBackupFile[]>([]);
  const [watcherStatus, setWatcherStatus] = useState<LocalWatcherStatus | null>(null);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [offlineQueueOldestError, setOfflineQueueOldestError] = useState<string | null>(null);
  const [hydrateFeedback, setHydrateFeedback] = useState<Record<string, string>>({});

  useEffect(() => {
    const supported = isFileSystemAccessSupported();
    setFsaSupported(supported);
    if (supported) {
      loadDirectoryHandle()
        .then((handle) => {
          if (handle) setRememberedHandle(handle);
        })
        .catch(() => undefined);
    }
  }, []);

  async function refreshDashboardData() {
    if (!isAuthenticated) return;
    const res = await fetch("/api/characters", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      characters: SyncCharacterOverview[];
      recentSyncRuns: SyncRunOverview[];
      tokenHealth?: SyncTokenHealthSummary;
    };
    setCharacters(data.characters);
    setSyncRuns(data.recentSyncRuns);
    if (data.tokenHealth) {
      setTokenHealth(data.tokenHealth);
    }
  }

  async function scanHandle(handle: FsaDirectoryHandle) {
    setScanning(true);
    setScanError(null);
    setSyncLogs([]);

    try {
      const granted = await verifyDirectoryPermission(handle, "read");
      if (!granted) {
        setScanError("Read permission was not granted for the selected folder.");
        return;
      }

      const scan = await readForeverDirectory(handle);
      setAddonInstalled(scan.addonInstalled);
      setAddonVersion(scan.addonVersion);
      setRetainedBackups(scan.retainedBackups);
      setWatcherStatus(scan.watcherStatus);
      setOfflineQueueCount(scan.offlineQueueCount);
      setOfflineQueueOldestError(scan.offlineQueueOldestError);

      if (scan.addonInstalled === false) {
        setScanError(
          `HearthAndTrail addon was not found inside "${scan.rootName}/Interface/AddOns/HearthAndTrail". Install the addon zip, run /hat status in game, and /reload once.`,
        );
      } else if (scan.luaFiles.length === 0) {
        setScanError(
          scan.addonInstalled
            ? `Addon v${scan.addonVersion ?? "detected"} is installed, but no HearthAndTrail.lua SavedVariables exist yet. Log in and /reload or log out once.`
            : `No HearthAndTrail.lua files found inside "${scan.rootName}". Select your _forever_ folder (or WTF/Account/<Name>/SavedVariables).`,
        );
      }
      setPreview(
        buildPreviewFromScan(
          "browser_fsa",
          scan.rootName,
          scan.luaFiles,
          scan.screenshots,
          characters,
        ),
      );
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Failed to read folder.");
    } finally {
      setScanning(false);
    }
  }

  async function handleSelectForeverFolder() {
    if (!window.showDirectoryPicker) return;
    try {
      const handle = await window.showDirectoryPicker({
        id: "hearth-and-trail-forever",
        mode: "read",
      });
      await saveDirectoryHandle(handle);
      setRememberedHandle(handle);
      await scanHandle(handle);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setScanError(err instanceof Error ? err.message : "Folder picker cancelled or failed.");
    }
  }

  async function handleForgetFolder() {
    await clearDirectoryHandle();
    setRememberedHandle(null);
  }

  async function handleManualFiles(fileList: FileList | File[]) {
    setScanning(true);
    setScanError(null);
    setSyncLogs([]);
    try {
      const scan = await readDroppedFiles(Array.from(fileList));
      if (scan.luaFiles.length === 0) {
        setScanError("Include HearthAndTrail.lua (or a .bak backup) in your selection.");
        return;
      }
      if (scan.retainedBackups.length > 0) {
        setRetainedBackups(scan.retainedBackups);
      }
      setPreview(
        buildPreviewFromScan(
          "drag_drop",
          scan.rootName,
          scan.luaFiles,
          scan.screenshots,
          characters,
        ),
      );
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Failed to parse dropped files.");
    } finally {
      setScanning(false);
    }
  }

  function handleLoadBackupIntoPreview(backup: DiscoveredBackupFile) {
    setScanError(null);
    setSyncLogs([]);
    setPreview(
      buildPreviewFromScan(
        "browser_fsa",
        `Backup: ${backup.accountName}/${backup.filename}`,
        [backup],
        preview?.screenshots ?? [],
        characters,
      ),
    );
  }

  async function handleSyncToChronicle() {
    if (!preview || !isAuthenticated) return;
    setSyncing(true);
    setScanError(null);
    setVaultSyncedCount(0);

    try {
      const result = await executeSyncBatches(preview);
      setVaultSyncedCount(result.vaultSyncedCount);
      setSyncLogs(result.logs);
      await refreshDashboardData();
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Sync failed.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleHydrateCharacter(char: SyncCharacterOverview) {
    setHydratingId(char.id);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(char.region)}/${encodeURIComponent(char.slug)}/refresh`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ force: true }),
        },
      );
      const data = (await res.json()) as { message?: string; error?: string };
      setHydrateFeedback((prev) => ({
        ...prev,
        [char.id]: data.message ?? data.error ?? "Armory refresh complete.",
      }));
      await refreshDashboardData();
    } catch (err) {
      setHydrateFeedback((prev) => ({
        ...prev,
        [char.id]: err instanceof Error ? err.message : "Hydration failed.",
      }));
    } finally {
      setHydratingId(null);
    }
  }

  const diagnosticEvaluation = useMemo(
    () =>
      evaluateSyncDiagnostics({
        addonInstalled,
        addonVersion,
        luaFilesCount: preview?.batches.length ?? 0,
        emptyFileDetected: preview?.emptyFileDetected,
        partialHistoryDetected: preview?.partialHistoryDetected,
        retainedBackupsCount: retainedBackups.length,
        offlineQueueCount,
        offlineQueueOldestError,
        watcherStatus,
        tokenHealth,
        syncLogs,
        recentSyncRuns: syncRuns,
      }),
    [
      addonInstalled,
      addonVersion,
      offlineQueueCount,
      offlineQueueOldestError,
      preview,
      retainedBackups.length,
      syncLogs,
      syncRuns,
      tokenHealth,
      watcherStatus,
    ],
  );

  const hasWatcherActivity = Boolean(
    watcherStatus || syncRuns.some((run) => run.source === "node_watcher"),
  );
  const hasAnyWarningLog = Boolean(
    preview?.emptyFileDetected ||
      preview?.partialHistoryDetected ||
      syncLogs.some((log) => log.status === "warning" || log.preservedCloudData),
  );
  const totalSyncLogInserted = syncLogs.reduce(
    (sum, log) => sum + log.eventsInserted + log.snapshotsInserted + log.screenshotsUploaded,
    0,
  );

  return (
    <div className="space-y-8">
      <FiveMinuteSetup
        isAuthenticated={isAuthenticated}
        addonInstalled={addonInstalled}
        addonVersion={addonVersion}
        characters={characters}
        previewCharacterNames={(preview?.characters ?? []).map(
          (c) => `${c.firstName} ${c.surname}`,
        )}
        hasActiveToken={(tokenHealth?.activeCount ?? 0) > 0}
        hasWatcherActivity={hasWatcherActivity}
        fsaSupported={fsaSupported}
        onTriggerBrowserScan={() => {
          if (rememberedHandle) {
            void scanHandle(rememberedHandle);
          } else {
            void handleSelectForeverFolder();
          }
        }}
      />

      <SyncDiagnosticsPanel
        evaluation={diagnosticEvaluation}
        retainedBackups={retainedBackups}
        onLoadBackupIntoPreview={handleLoadBackupIntoPreview}
      />

      {bnetQueryBanner && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            bnetQueryBanner.status === "connected"
              ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-100"
              : "border-red-500/40 bg-red-950/30 text-red-100"
          }`}
        >
          {bnetQueryBanner.status === "connected"
            ? `Battle.net account linked. Discovered ${bnetQueryBanner.discovered ?? "0"} Forever character(s).`
            : `Battle.net link did not complete (${bnetQueryBanner.reason ?? "error"}).`}
        </div>
      )}

      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <span className="font-mono text-xs tracking-wider text-[var(--accent-gold)] uppercase">
              Browser Sync Bridge
            </span>
            <h2 className="mt-1 text-xl font-semibold text-[var(--text-primary)]">
              Sync SavedVariables &amp; Screenshots
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Select your WoW <code className="text-[var(--accent-gold)]">_forever_</code> folder
              once (Chrome/Edge) or drop{" "}
              <code className="text-[var(--text-primary)]">HearthAndTrail.lua</code> +{" "}
              <code className="text-[var(--text-primary)]">WoWScrnShot_*</code> files below.
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Want hands-free syncing on Windows without cloning anything?{" "}
              <a
                href={WATCHER_RELEASE_DOWNLOAD_URL}
                className="font-medium text-[var(--accent-gold)] underline"
              >
                Download the standalone Windows Sync Watcher
              </a>{" "}
              (includes bundled addon, folder picker, custom backup path &amp; token setup via{" "}
              <Link href="/settings" className="text-[var(--accent-gold)] underline">
                Settings
              </Link>
              ). Or{" "}
              <a
                href={CURSEFORGE_ADDON_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#ffbfa8] underline"
              >
                Install via CurseForge
              </a>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {fsaSupported ? (
              <>
                <button
                  type="button"
                  onClick={handleSelectForeverFolder}
                  disabled={scanning || syncing}
                  className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
                >
                  {scanning ? "Scanning..." : "Select _forever_ Folder"}
                </button>
                {rememberedHandle && (
                  <>
                    <button
                      type="button"
                      onClick={() => scanHandle(rememberedHandle)}
                      disabled={scanning || syncing}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
                    >
                      Scan Remembered ({rememberedHandle.name})
                    </button>
                    <button
                      type="button"
                      onClick={handleForgetFolder}
                      className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Forget
                    </button>
                  </>
                )}
              </>
            ) : (
              <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
                Directory picker unavailable in this browser — use Drag &amp; Drop below
              </span>
            )}
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files.length > 0) {
              void handleManualFiles(e.dataTransfer.files);
            }
          }}
          className={`mt-5 rounded-xl border-2 border-dashed p-6 text-center transition ${
            dragOver
              ? "border-[var(--accent-gold)] bg-[var(--bg-elevated)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60"
          }`}
        >
          <p className="text-sm text-[var(--text-primary)]">
            Drag &amp; drop{" "}
            <span className="font-mono text-[var(--accent-gold)]">HearthAndTrail.lua</span> (or a{" "}
            <span className="font-mono text-[var(--accent-gold)]">.bak</span> backup) and optional{" "}
            <span className="font-mono">WoWScrnShot_*.jpg</span> files here
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Parsing runs 100% locally in your browser before anything is uploaded.
          </p>
          <label className="mt-4 inline-block cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)]">
            Browse Files...
            <input
              type="file"
              multiple
              accept=".lua,.bak,.jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleManualFiles(e.target.files);
                }
              }}
            />
          </label>
        </div>

        {scanError && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200">
            {scanError}
          </div>
        )}

        {preview && (
          <ScanPreviewCard
            preview={preview}
            isAuthenticated={isAuthenticated}
            syncing={syncing}
            syncLogs={syncLogs}
            vaultSyncedCount={vaultSyncedCount}
            hasAnyWarningLog={hasAnyWarningLog}
            totalSyncLogInserted={totalSyncLogInserted}
            onSync={handleSyncToChronicle}
          />
        )}
      </section>

      <SyncedCharacterList
        isAuthenticated={isAuthenticated}
        bnetBattletag={bnetBattletag}
        bnetRegion={bnetRegion}
        characters={characters}
        hydratingId={hydratingId}
        hydrateFeedback={hydrateFeedback}
        onBnetRegionChange={setBnetRegion}
        onHydrateCharacter={handleHydrateCharacter}
        onCharacterRemoved={(id) =>
          setCharacters((prev) => prev.filter((item) => item.id !== id))
        }
        onCharacterError={(id, msg) =>
          setHydrateFeedback((prev) => ({ ...prev, [id]: msg }))
        }
      />

      {isAuthenticated && syncRuns.length > 0 && (
        <RecentSyncRunsTable syncRuns={syncRuns} />
      )}
    </div>
  );
}
