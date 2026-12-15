"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  extractSyncBatches,
  parseHearthAndTrailLua,
} from "@hearth-and-trail/shared/lua-parser";

type SyncBatch = ReturnType<typeof extractSyncBatches>[number];
import { correlateScreenshotsToEvents } from "@hearth-and-trail/shared/screenshots";
import {
  readDroppedFiles,
  readForeverDirectory,
  type DiscoveredScreenshotFile,
} from "@/lib/sync/browser/fsa-reader";
import {
  clearDirectoryHandle,
  isFileSystemAccessSupported,
  loadDirectoryHandle,
  saveDirectoryHandle,
  verifyDirectoryPermission,
  type FsaDirectoryHandle,
} from "@/lib/sync/browser/handle-store";
import { transcodeScreenshotForUpload } from "@/lib/sync/browser/webp-transcode";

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

interface ParsedCharacterPreview {
  accountName: string;
  characterKey: string;
  region: string;
  firstName: string;
  surname: string;
  ruleset: string;
  isHardcore: boolean;
  highestLevel: number;
  eventsCount: number;
  snapshotsCount: number;
  matchedScreenshotsCount: number;
}

interface PreparedScanPreview {
  source: "browser_fsa" | "drag_drop";
  rootLabel: string;
  characters: ParsedCharacterPreview[];
  batches: SyncBatch[];
  screenshots: DiscoveredScreenshotFile[];
  emptyFileDetected: boolean;
  parseWarnings: string[];
}

interface SyncBatchResultLog {
  characterKey: string;
  status: string;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  screenshotsUploaded: number;
  hcTransitionedToFallen: boolean;
  warnings: string[];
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
}

function formatCopper(copper: number): string {
  const gold = Math.floor(copper / 10000);
  const silver = Math.floor((copper % 10000) / 100);
  const bronze = copper % 100;
  return `${gold}g ${silver}s ${bronze}c`;
}

function formatPlayed(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

export function SyncCenterClient({
  isAuthenticated,
  bnetBattletag,
  bnetQueryBanner,
  initialCharacters,
  initialSyncRuns,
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
  const [characters, setCharacters] = useState<SyncCharacterOverview[]>(initialCharacters);
  const [syncRuns, setSyncRuns] = useState<SyncRunOverview[]>(initialSyncRuns);
  const [hydrateFeedback, setHydrateFeedback] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
    };
    setCharacters(data.characters);
    setSyncRuns(data.recentSyncRuns);
  }

  function buildPreviewFromScan(
    source: "browser_fsa" | "drag_drop",
    rootLabel: string,
    luaFiles: Array<{ accountName: string; filename: string; text: string }>,
    screenshots: DiscoveredScreenshotFile[],
  ): PreparedScanPreview {
    const parseWarnings: string[] = [];
    const batches: SyncBatch[] = [];
    const charSummaries = new Map<string, ParsedCharacterPreview>();
    let emptyFileDetected = luaFiles.length === 0;

    for (const luaFile of luaFiles) {
      if (!luaFile.text.trim()) {
        emptyFileDetected = true;
        parseWarnings.push(
          `${luaFile.accountName}/${luaFile.filename} is empty — cloud records will be preserved safely.`,
        );
        continue;
      }

      const parsed = parseHearthAndTrailLua(luaFile.text);
      for (const w of parsed.warnings) {
        parseWarnings.push(`${luaFile.accountName}: ${w}`);
      }

      const entries = Object.entries(parsed.db.characters);
      if (entries.length === 0) {
        emptyFileDetected = true;
        parseWarnings.push(
          `${luaFile.accountName}/${luaFile.filename} contains 0 characters — cloud history will be preserved safely.`,
        );
        continue;
      }

      const fileBatches = extractSyncBatches(parsed.db, source);
      batches.push(...fileBatches);

      for (const [charKey, entry] of entries) {
        if (entry.events.length === 0 && entry.snapshots.length === 0) {
          emptyFileDetected = true;
        }

        const correlation = correlateScreenshotsToEvents(screenshots, entry.events, 5);
        const highestLevel = Math.max(
          1,
          ...entry.events.map((e) => e.level),
          ...entry.snapshots.map((s) => s.level),
        );

        const existing = charSummaries.get(charKey);
        charSummaries.set(charKey, {
          accountName: luaFile.accountName,
          characterKey: charKey,
          region: entry.meta.region,
          firstName: entry.meta.firstName,
          surname: entry.meta.surname,
          ruleset: String(entry.meta.ruleset),
          isHardcore: entry.meta.isHardcore,
          highestLevel: existing
            ? Math.max(existing.highestLevel, highestLevel)
            : highestLevel,
          eventsCount: (existing?.eventsCount ?? 0) + entry.events.length,
          snapshotsCount: (existing?.snapshotsCount ?? 0) + entry.snapshots.length,
          matchedScreenshotsCount:
            (existing?.matchedScreenshotsCount ?? 0) + correlation.matched.length,
        });
      }
    }

    return {
      source,
      rootLabel,
      characters: Array.from(charSummaries.values()),
      batches,
      screenshots,
      emptyFileDetected,
      parseWarnings,
    };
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
      if (scan.luaFiles.length === 0) {
        setScanError(
          `No HearthAndTrail.lua files found inside "${scan.rootName}". Select your _forever_ folder (or WTF/Account/<Name>/SavedVariables).`,
        );
      }
      const prepared = buildPreviewFromScan(
        "browser_fsa",
        scan.rootName,
        scan.luaFiles,
        scan.screenshots,
      );
      setPreview(prepared);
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
      const files = Array.from(fileList);
      const scan = await readDroppedFiles(files);
      if (scan.luaFiles.length === 0) {
        setScanError("Include HearthAndTrail.lua in your selection.");
        return;
      }
      const prepared = buildPreviewFromScan(
        "drag_drop",
        scan.rootName,
        scan.luaFiles,
        scan.screenshots,
      );
      setPreview(prepared);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Failed to parse dropped files.");
    } finally {
      setScanning(false);
    }
  }

  async function handleSyncToChronicle() {
    if (!preview || !isAuthenticated) return;
    setSyncing(true);
    setScanError(null);
    const logs: SyncBatchResultLog[] = [];

    try {
      if (preview.batches.length === 0 && preview.emptyFileDetected) {
        const res = await fetch("/api/sync/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: preview.source,
            emptyFile: true,
            warnings: preview.parseWarnings.slice(0, 10),
          }),
        });
        const data = (await res.json()) as {
          status: string;
          warnings?: string[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? "Empty-file sync check failed.");
        }
        logs.push({
          characterKey: "Empty SavedVariables Check",
          status: data.status,
          eventsInserted: 0,
          eventsSkipped: 0,
          snapshotsInserted: 0,
          snapshotsSkipped: 0,
          screenshotsUploaded: 0,
          hcTransitionedToFallen: false,
          warnings: data.warnings ?? [],
        });
        setSyncLogs(logs);
        await refreshDashboardData();
        return;
      }

      const uploadedStorageKeys = new Set<string>();

      for (const batch of preview.batches) {
        const res = await fetch("/api/sync/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(batch),
        });
        const data = (await res.json()) as {
          error?: string;
          status: string;
          syncRunId: string;
          character: { id: string } | null;
          eventsInserted: number;
          eventsSkipped: number;
          snapshotsInserted: number;
          snapshotsSkipped: number;
          warnings: string[];
          hcTransitionedToFallen: boolean;
          eventRefs: Array<{
            eventId: string;
            eventHash: string;
            type: string;
            ts: number;
            screenshotRequestedAt?: number;
            level: number;
            zone?: string;
          }>;
        };

        if (!res.ok) {
          throw new Error(data.error ?? `Sync failed for ${batch.characterKey}`);
        }

        let screenshotsUploaded = 0;

        if (data.character && preview.screenshots.length > 0 && data.eventRefs.length > 0) {
          const correlation = correlateScreenshotsToEvents(
            preview.screenshots,
            data.eventRefs,
            5,
          );

          for (const match of correlation.matched) {
            const dedupeKey = `${data.character.id}:${match.event.eventHash}`;
            if (uploadedStorageKeys.has(dedupeKey)) {
              continue;
            }
            uploadedStorageKeys.add(dedupeKey);

            const transcoded = await transcodeScreenshotForUpload(match.file.file);
            const signRes = await fetch("/api/sync/screenshots/sign", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                characterId: data.character.id,
                eventId: match.event.eventId,
                eventHash: match.event.eventHash,
                originalFilename: match.file.filename,
                contentType: transcoded.contentType,
              }),
            });

            if (!signRes.ok) {
              continue;
            }

            const signed = (await signRes.json()) as {
              storagePath: string;
              signedUrl: string;
            };

            const putRes = await fetch(signed.signedUrl, {
              method: "PUT",
              headers: {
                "Content-Type": transcoded.contentType,
              },
              body: transcoded.blob,
            });

            if (!putRes.ok) {
              continue;
            }

            const commitRes = await fetch("/api/sync/screenshots/commit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                characterId: data.character.id,
                eventId: match.event.eventId,
                storagePath: signed.storagePath,
                originalFilename: match.file.filename,
                capturedAt: match.capturedAtSeconds,
                width: transcoded.width,
                height: transcoded.height,
                syncRunId: data.syncRunId,
              }),
            });

            if (commitRes.ok) {
              screenshotsUploaded += 1;
            }
          }
        }

        logs.push({
          characterKey: batch.characterKey,
          status: data.status,
          eventsInserted: data.eventsInserted,
          eventsSkipped: data.eventsSkipped,
          snapshotsInserted: data.snapshotsInserted,
          snapshotsSkipped: data.snapshotsSkipped,
          screenshotsUploaded,
          hcTransitionedToFallen: data.hcTransitionedToFallen,
          warnings: data.warnings,
        });
      }

      setSyncLogs(logs);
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

  async function handleRemoveCharacter(char: SyncCharacterOverview) {
    setDeletingId(char.id);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(char.region)}/${encodeURIComponent(char.slug)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setCharacters((prev) => prev.filter((item) => item.id !== char.id));
        setConfirmDeleteId(null);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setHydrateFeedback((prev) => ({
          ...prev,
          [char.id]: data.error ?? "Failed to remove character.",
        }));
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-8">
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

      {/* 3-Step Guided Sync Card */}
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
                href="https://github.com/dreamstarter/wow-forever-character-journey/releases/latest/download/HearthAndTrail-SyncWatcher-win64.zip"
                className="font-medium text-[var(--accent-gold)] underline"
              >
                Download the standalone Windows Sync Watcher
              </a>{" "}
              (includes bundled addon, folder picker, custom backup path &amp; token setup via{" "}
              <Link href="/settings" className="text-[var(--accent-gold)] underline">
                Settings
              </Link>
              ).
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

        {/* Drag & Drop Fallback */}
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
            Drag &amp; drop <span className="font-mono text-[var(--accent-gold)]">HearthAndTrail.lua</span>{" "}
            and optional <span className="font-mono">WoWScrnShot_*.jpg</span> files here
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Parsing runs 100% locally in your browser before anything is uploaded.
          </p>
          <label className="mt-4 inline-block cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)]">
            Browse Files...
            <input
              type="file"
              multiple
              accept=".lua,.jpg,.jpeg,.png,.webp"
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

        {/* Parse Preview + Empty-File Guard */}
        {preview && (
          <div className="mt-6 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Local Parse Preview ({preview.rootLabel})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {preview.characters.length} character(s) detected • {preview.screenshots.length}{" "}
                  screenshot file(s) scanned
                </p>
              </div>

              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleSyncToChronicle}
                  disabled={syncing}
                  className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
                >
                  {syncing ? "Syncing to Chronicle..." : "Sync to Chronicle"}
                </button>
              ) : (
                <Link
                  href="/login?next=/sync"
                  className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)]"
                >
                  Sign In to Sync
                </Link>
              )}
            </div>

            {preview.emptyFileDetected && (
              <div className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-4 py-3 text-xs text-amber-100">
                <strong className="font-semibold text-amber-300">Empty-File Guard:</strong> Local
                file contains 0 events — cloud history will be preserved safely (0 records deleted).
              </div>
            )}

            {preview.parseWarnings.length > 0 && (
              <ul className="space-y-1 text-xs text-amber-200/90">
                {preview.parseWarnings.map((warning, idx) => (
                  <li key={`${idx}-${warning}`}>• {warning}</li>
                ))}
              </ul>
            )}

            {preview.characters.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {preview.characters.map((c) => (
                  <div
                    key={c.characterKey}
                    className={`rounded-lg border p-3.5 ${
                      c.isHardcore
                        ? "border-red-500/40 bg-red-950/15"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--text-primary)]">
                        {c.firstName} {c.surname}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] uppercase ${
                          c.isHardcore
                            ? "bg-red-900/70 text-red-200"
                            : "bg-slate-800 text-sky-200"
                        }`}
                      >
                        {c.ruleset}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 font-mono text-xs text-[var(--text-secondary)]">
                      <span>Lv {c.highestLevel}</span>
                      <span>{c.eventsCount} events</span>
                      <span>{c.snapshotsCount} snapshots</span>
                      <span>{c.matchedScreenshotsCount} matched shots</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {syncLogs.length > 0 && (
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                <h4 className="font-mono text-xs text-[var(--accent-gold)] uppercase">
                  Sync Results
                </h4>
                {syncLogs.map((log, i) => (
                  <div
                    key={`${log.characterKey}-${i}`}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[var(--text-primary)]">
                        {log.characterKey}
                      </span>
                      <span className="font-mono text-[var(--text-secondary)]">
                        +{log.eventsInserted} events ({log.eventsSkipped} skipped) • +
                        {log.snapshotsInserted} snapshots • {log.screenshotsUploaded} shots uploaded
                      </span>
                    </div>
                    {log.hcTransitionedToFallen && (
                      <p className="mt-1 text-red-300">
                        Hardcore character transitioned to Fallen status and added to Hall of the
                        Fallen.
                      </p>
                    )}
                    {log.warnings.map((w, j) => (
                      <p key={j} className="mt-1 text-amber-200">
                        {w}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Battle.net Integration & Character Armory Hydration */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <span className="font-mono text-xs tracking-wider text-[var(--accent-gold)] uppercase">
              Battle.net Forever Armory
            </span>
            <h2 className="mt-1 text-xl font-semibold text-[var(--text-primary)]">
              Synced Characters &amp; Armory Enrichment
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {bnetBattletag
                ? `Connected BattleTag: ${bnetBattletag}`
                : "Link your Battle.net account to verify ownership and auto-discover Level 10+ characters."}
            </p>
          </div>

          {isAuthenticated && (
            <div className="flex items-center gap-2">
              <select
                aria-label="Battle.net Region"
                value={bnetRegion}
                onChange={(e) =>
                  setBnetRegion(e.target.value as "us" | "eu" | "kr" | "tw")
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)] uppercase"
              >
                <option value="us">US</option>
                <option value="eu">EU</option>
                <option value="kr">KR</option>
                <option value="tw">TW</option>
              </select>
              <a
                href={`/api/auth/battlenet/connect?region=${bnetRegion}`}
                className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                {bnetBattletag ? "Re-sync Battle.net Roster" : "Connect Battle.net Account"}
              </a>
            </div>
          )}
        </div>

        {!isAuthenticated ? (
          <p className="mt-5 text-sm text-[var(--text-secondary)]">
            <Link href="/login?next=/sync" className="text-[var(--accent-gold)] underline">
              Sign in
            </Link>{" "}
            to view your synced characters and connect Battle.net.
          </p>
        ) : characters.length === 0 ? (
          <p className="mt-5 text-sm text-[var(--text-secondary)]">
            No characters synced yet. Select your <code className="text-[var(--accent-gold)]">_forever_</code>{" "}
            folder above or connect your Battle.net account.
          </p>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {characters.map((char) => (
              <div
                key={char.id}
                className={`min-w-0 rounded-xl border p-4 ${
                  char.isHardcore
                    ? "border-red-500/40 bg-red-950/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {char.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={char.avatarUrl}
                        alt={`${char.firstName} ${char.surname}`}
                        className="h-11 w-11 rounded-lg border border-[var(--border-subtle)] object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono text-xs text-[var(--accent-gold)]">
                        {char.currentLevel}
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-[var(--text-primary)]">
                          {char.firstName} {char.surname}
                        </h3>
                        <span className="font-mono text-[10px] text-[var(--text-secondary)] uppercase">
                          {char.region}
                        </span>
                        {char.isHardcore && (
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                              char.hcStatus === "fallen"
                                ? "bg-red-900 text-red-100"
                                : "border border-red-500/40 bg-red-950/60 text-red-200"
                            }`}
                          >
                            Hardcore • {char.hcStatus === "fallen" ? "Fallen" : "Alive"}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        Lv {char.currentLevel} {char.raceFile} {char.classFile} •{" "}
                        {char.rulesetSlug}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/c/${char.region.toLowerCase()}/${char.slug}`}
                      className="rounded-md border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
                    >
                      Open Chronicle →
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleHydrateCharacter(char)}
                      disabled={hydratingId === char.id}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)] disabled:opacity-50"
                    >
                      {hydratingId === char.id ? "Hydrating..." : "Hydrate Armory"}
                    </button>
                    {confirmDeleteId === char.id ? (
                      <>
                        <button
                          type="button"
                          disabled={deletingId === char.id}
                          onClick={() => handleRemoveCharacter(char)}
                          className="rounded-md border border-red-600 bg-red-900/70 px-2.5 py-1.5 text-xs font-semibold text-red-100 hover:bg-red-800 disabled:opacity-50"
                        >
                          {deletingId === char.id ? "Removing..." : "Confirm Remove"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-md border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(char.id)}
                        className="rounded-md border border-red-900/50 bg-red-950/25 px-2.5 py-1.5 text-xs text-red-200 transition hover:bg-red-900/45"
                        title="Remove character from synced roster"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-3 font-mono text-xs text-[var(--text-secondary)]">
                  <span>{formatPlayed(char.totalPlayedSeconds)} /played</span>
                  <span>{formatCopper(char.currentMoneyCopper)}</span>
                  <span>{char.counts.events} events</span>
                  <span>{char.counts.snapshots} snapshots</span>
                  <span>{char.counts.screenshots} shots</span>
                </div>

                {char.hcStatus === "fallen" && (
                  <div className="mt-3 rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                    Fallen at Level {char.fallenLevel ?? char.currentLevel} in{" "}
                    {char.fallenZone ?? "Unknown"} — Slain by {char.fallenKiller ?? "Unknown"}
                  </div>
                )}

                {char.bnetSyncStatus === "under_level_10" && (
                  <div className="mt-3 rounded-lg border border-sky-500/30 bg-sky-950/25 px-3 py-2 text-xs text-sky-200">
                    Level {char.currentLevel} — Blizzard Forever Armory unlocks at Level 10. Local
                    addon snapshots remain active.
                  </div>
                )}

                {char.bnetSyncStatus === "privacy_or_404" && (
                  <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-950/25 px-3 py-2 text-xs text-amber-100">
                    <p className="font-medium text-amber-300">
                      Armory returned 404 — check Battle.net sync:
                    </p>
                    <ol className="mt-1 list-inside list-decimal space-y-0.5 text-[11px] text-amber-100/90">
                      <li>Confirm this character has logged out completely.</li>
                      <li>Enable &ldquo;Community Sites and Apps&rdquo; in Battle.net Privacy.</li>
                      <li>Allow 20–40 minutes for initial Armory indexing.</li>
                    </ol>
                  </div>
                )}

                {hydrateFeedback[char.id] && (
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">
                    {hydrateFeedback[char.id]}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Sync Runs */}
      {isAuthenticated && syncRuns.length > 0 && (
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Recent Sync Runs</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2 pr-4">Time</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Events</th>
                  <th className="py-2 pr-4">Snapshots</th>
                  <th className="py-2">Shots</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/60">
                {syncRuns.map((run) => (
                  <tr key={run.id} className="text-[var(--text-secondary)]">
                    <td className="py-2 pr-4">
                      {new Date(run.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 pr-4">{run.source}</td>
                    <td
                      className={`py-2 pr-4 uppercase ${
                        run.status === "warning"
                          ? "text-amber-300"
                          : run.status === "error"
                            ? "text-red-300"
                            : "text-emerald-300"
                      }`}
                    >
                      {run.status}
                    </td>
                    <td className="py-2 pr-4">
                      +{run.eventsInserted} / {run.eventsSkipped} skip
                    </td>
                    <td className="py-2 pr-4">
                      +{run.snapshotsInserted} / {run.snapshotsSkipped} skip
                    </td>
                    <td className="py-2">{run.screenshotsUploaded}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
