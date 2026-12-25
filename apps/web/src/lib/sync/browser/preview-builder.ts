import {
  extractAccountVaultBatches,
  extractSyncBatches,
  parseHearthAndTrailLua,
  type AccountVaultBatch,
} from "@hearth-and-trail/shared/lua-parser";
import { correlateScreenshotsToEvents } from "@hearth-and-trail/shared/screenshots";
import type { DiscoveredScreenshotFile } from "./fsa-reader";

export type SyncBatch = ReturnType<typeof extractSyncBatches>[number];

export interface ParsedCharacterPreview {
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
  hasVaultData?: boolean;
}

export interface PreparedScanPreview {
  source: "browser_fsa" | "drag_drop";
  rootLabel: string;
  characters: ParsedCharacterPreview[];
  batches: SyncBatch[];
  vaultBatches: AccountVaultBatch[];
  screenshots: DiscoveredScreenshotFile[];
  emptyFileDetected: boolean;
  partialHistoryDetected: boolean;
  parseWarnings: string[];
}

export interface ExistingCloudCharacterRef {
  region: string;
  slug: string;
  counts: {
    events: number;
  };
}

export interface ScannedLuaFile {
  accountName: string;
  filename: string;
  text: string;
}

/**
 * Pure builder turning scanned SavedVariables Lua text + screenshots into a
 * local preview object with empty-file and partial-history guards.
 */
export function buildPreviewFromScan(
  source: "browser_fsa" | "drag_drop",
  rootLabel: string,
  luaFiles: ScannedLuaFile[],
  screenshots: DiscoveredScreenshotFile[],
  existingCharacters: ExistingCloudCharacterRef[],
): PreparedScanPreview {
  const parseWarnings: string[] = [];
  const batches: SyncBatch[] = [];
  const vaultBatches: AccountVaultBatch[] = [];
  const charSummaries = new Map<string, ParsedCharacterPreview>();
  let emptyFileDetected = luaFiles.length === 0;
  let partialHistoryDetected = false;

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
    vaultBatches.push(...extractAccountVaultBatches(parsed.db, source));

    for (const [charKey, entry] of entries) {
      if (entry.events.length === 0 && entry.snapshots.length === 0) {
        emptyFileDetected = true;
        partialHistoryDetected = true;
      }

      const cloudChar = existingCharacters.find(
        (c) =>
          c.region.toLowerCase() === entry.meta.region.toLowerCase() &&
          c.slug.toLowerCase() === entry.meta.slug.toLowerCase(),
      );
      if (cloudChar && entry.events.length < cloudChar.counts.events) {
        partialHistoryDetected = true;
        parseWarnings.push(
          `${entry.meta.firstName} ${entry.meta.surname}: local file has ${entry.events.length} event(s) vs ${cloudChar.counts.events} already stored in cloud — cloud records remain preserved.`,
        );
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
        hasVaultData: Boolean(existing?.hasVaultData || entry.vault),
      });
    }
  }

  return {
    source,
    rootLabel,
    characters: Array.from(charSummaries.values()),
    batches,
    vaultBatches,
    screenshots,
    emptyFileDetected,
    partialHistoryDetected,
    parseWarnings,
  };
}
