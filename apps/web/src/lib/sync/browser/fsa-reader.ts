"use client";

import type { WatcherStatusSnapshot } from "@hearth-and-trail/shared/vault";
import type { FsaDirectoryHandle } from "./handle-store";

export interface DiscoveredLuaFile {
  accountName: string;
  filename: string;
  text: string;
  lastModifiedMs: number;
}

export interface DiscoveredScreenshotFile {
  filename: string;
  file: File;
  lastModifiedMs: number;
}

export interface DiscoveredBackupFile {
  accountName: string;
  filename: string;
  text: string;
  lastModifiedMs: number;
}

export type LocalWatcherStatus = Omit<
  WatcherStatusSnapshot,
  "watcherVersion" | "mode" | "pendingQueueCount" | "retainedBackupsCount" | "accounts"
> & {
  watcherVersion?: string;
  mode?: string;
  pendingQueueCount?: number;
  retainedBackupsCount?: number;
  state: string;
};

export interface ForeverDirectoryScan {
  rootName: string;
  luaFiles: DiscoveredLuaFile[];
  screenshots: DiscoveredScreenshotFile[];
  addonInstalled: boolean | null;
  addonVersion: string | null;
  retainedBackups: DiscoveredBackupFile[];
  watcherStatus: LocalWatcherStatus | null;
  offlineQueueCount: number;
  offlineQueueOldestError: string | null;
}

async function getSubDirectoryIfExists(
  parent: FileSystemDirectoryHandle,
  name: string,
): Promise<FsaDirectoryHandle | null> {
  try {
    return (await parent.getDirectoryHandle(name)) as FsaDirectoryHandle;
  } catch {
    return null;
  }
}

async function getFileIfExists(
  parent: FileSystemDirectoryHandle,
  name: string,
): Promise<File | null> {
  try {
    const handle = await parent.getFileHandle(name);
    return await handle.getFile();
  } catch {
    return null;
  }
}

async function listDirectoryEntries(
  dir: FsaDirectoryHandle,
): Promise<Array<[string, FileSystemHandle]>> {
  const result: Array<[string, FileSystemHandle]> = [];
  if (typeof dir.entries !== "function") {
    return result;
  }
  for await (const entry of dir.entries()) {
    result.push(entry);
  }
  return result;
}

async function collectLuaFromAccountDir(
  accountName: string,
  accountDir: FsaDirectoryHandle,
): Promise<DiscoveredLuaFile | null> {
  const savedVars = await getSubDirectoryIfExists(accountDir, "SavedVariables");
  if (!savedVars) {
    return null;
  }
  const luaFile = await getFileIfExists(savedVars, "HearthAndTrail.lua");
  if (!luaFile) {
    return null;
  }
  return {
    accountName,
    filename: luaFile.name,
    text: await luaFile.text(),
    lastModifiedMs: luaFile.lastModified,
  };
}

async function detectAddonInstallation(
  rootHandle: FsaDirectoryHandle,
  hasWtfDir: boolean,
): Promise<{ addonInstalled: boolean | null; addonVersion: string | null }> {
  const interfaceDir = await getSubDirectoryIfExists(rootHandle, "Interface");
  if (!interfaceDir) {
    return {
      addonInstalled: hasWtfDir ? false : null,
      addonVersion: null,
    };
  }
  const addonsDir = await getSubDirectoryIfExists(interfaceDir, "AddOns");
  const hatDir = addonsDir ? await getSubDirectoryIfExists(addonsDir, "HearthAndTrail") : null;
  const tocFile = hatDir ? await getFileIfExists(hatDir, "HearthAndTrail.toc") : null;
  if (!tocFile) {
    return { addonInstalled: false, addonVersion: null };
  }
  const tocText = await tocFile.text().catch(() => "");
  const versionMatch = /^##\s*Version:\s*(.+)$/im.exec(tocText);
  return {
    addonInstalled: true,
    addonVersion: versionMatch?.[1]?.trim() ?? null,
  };
}

async function readLocalWatcherArtifacts(rootHandle: FsaDirectoryHandle): Promise<{
  retainedBackups: DiscoveredBackupFile[];
  watcherStatus: LocalWatcherStatus | null;
  offlineQueueCount: number;
  offlineQueueOldestError: string | null;
}> {
  const backupDir = await getSubDirectoryIfExists(
    rootHandle,
    ".hearth-and-trail-backups",
  );
  if (!backupDir) {
    return {
      retainedBackups: [],
      watcherStatus: null,
      offlineQueueCount: 0,
      offlineQueueOldestError: null,
    };
  }

  let watcherStatus: LocalWatcherStatus | null = null;
  const statusFile = await getFileIfExists(backupDir, "watcher-status.json");
  if (statusFile) {
    try {
      const parsed = JSON.parse(await statusFile.text()) as Partial<LocalWatcherStatus>;
      if (
        parsed &&
        typeof parsed === "object" &&
        typeof parsed.state === "string" &&
        typeof parsed.updatedAt === "string"
      ) {
        watcherStatus = parsed as LocalWatcherStatus;
      }
    } catch {
      watcherStatus = null;
    }
  }

  let offlineQueueCount = 0;
  let offlineQueueOldestError: string | null = null;
  const queueFile = await getFileIfExists(backupDir, "pending-queue.json");
  if (queueFile) {
    try {
      const parsed = JSON.parse(await queueFile.text()) as unknown;
      if (Array.isArray(parsed)) {
        offlineQueueCount = parsed.length;
        const firstErr = (parsed[0] as { lastError?: unknown } | undefined)?.lastError;
        if (typeof firstErr === "string" && firstErr.trim().length > 0) {
          offlineQueueOldestError = firstErr;
        }
      }
    } catch {
      offlineQueueCount = 0;
    }
  }

  const retainedBackups: DiscoveredBackupFile[] = [];
  const entries = await listDirectoryEntries(backupDir);
  for (const [accountName, entry] of entries) {
    if (entry.kind !== "directory") continue;
    const accEntries = await listDirectoryEntries(entry as FsaDirectoryHandle);
    for (const [name, child] of accEntries) {
      if (child.kind === "file" && /^HearthAndTrail\..+\.bak$/i.test(name)) {
        const file = await (child as FileSystemFileHandle).getFile();
        retainedBackups.push({
          accountName,
          filename: file.name,
          text: await file.text(),
          lastModifiedMs: file.lastModified,
        });
      }
    }
  }

  retainedBackups.sort(
    (a, b) => b.filename.localeCompare(a.filename) || b.lastModifiedMs - a.lastModifiedMs,
  );

  return {
    retainedBackups,
    watcherStatus,
    offlineQueueCount,
    offlineQueueOldestError,
  };
}

/**
 * Scans a selected `_forever_` folder (or `WTF` / `Account` / `SavedVariables` subfolder)
 * for `HearthAndTrail.lua` files, `Screenshots/WoWScrnShot_*` images, addon presence,
 * rolling `.bak` backups, and local sync-watcher diagnostics.
 */
export async function readForeverDirectory(
  rootHandle: FsaDirectoryHandle,
): Promise<ForeverDirectoryScan> {
  const luaFiles: DiscoveredLuaFile[] = [];
  const screenshots: DiscoveredScreenshotFile[] = [];

  // Case 1: User picked `_forever_` (or `World of Warcraft/_forever_`)
  let wtfDir = await getSubDirectoryIfExists(rootHandle, "WTF");
  if (!wtfDir) {
    const nestedForever = await getSubDirectoryIfExists(rootHandle, "_forever_");
    if (nestedForever) {
      return readForeverDirectory(nestedForever);
    }
  }

  // Case 2: User picked `WTF` directly
  if (!wtfDir && rootHandle.name.toLowerCase() === "wtf") {
    wtfDir = rootHandle;
  }

  if (wtfDir) {
    const accountRoot = await getSubDirectoryIfExists(wtfDir, "Account");
    if (accountRoot) {
      const entries = await listDirectoryEntries(accountRoot);
      for (const [name, entry] of entries) {
        if (entry.kind === "directory") {
          const found = await collectLuaFromAccountDir(name, entry as FsaDirectoryHandle);
          if (found) {
            luaFiles.push(found);
          }
        }
      }
    }
  } else {
    // Case 3: User picked Account/<NAME> or SavedVariables directly
    const directAccountLua = await collectLuaFromAccountDir(rootHandle.name, rootHandle);
    if (directAccountLua) {
      luaFiles.push(directAccountLua);
    } else {
      const directFile = await getFileIfExists(rootHandle, "HearthAndTrail.lua");
      if (directFile) {
        luaFiles.push({
          accountName: "Local",
          filename: directFile.name,
          text: await directFile.text(),
          lastModifiedMs: directFile.lastModified,
        });
      }
    }
  }

  const screenshotsDir = await getSubDirectoryIfExists(rootHandle, "Screenshots");
  if (screenshotsDir) {
    const entries = await listDirectoryEntries(screenshotsDir);
    for (const [name, entry] of entries) {
      if (entry.kind === "file" && /\.(jpg|jpeg|png|webp)$/i.test(name)) {
        const file = await (entry as FileSystemFileHandle).getFile();
        screenshots.push({
          filename: file.name,
          file,
          lastModifiedMs: file.lastModified,
        });
      }
    }
  }

  const [{ addonInstalled, addonVersion }, artifacts] = await Promise.all([
    detectAddonInstallation(rootHandle, Boolean(wtfDir)),
    readLocalWatcherArtifacts(rootHandle),
  ]);

  return {
    rootName: rootHandle.name,
    luaFiles,
    screenshots,
    addonInstalled,
    addonVersion,
    retainedBackups: artifacts.retainedBackups,
    watcherStatus: artifacts.watcherStatus,
    offlineQueueCount: artifacts.offlineQueueCount,
    offlineQueueOldestError: artifacts.offlineQueueOldestError,
  };
}

/**
 * Separates Drag & Drop / `<input type="file">` selections into Lua SavedVariables,
 * `.bak` backup copies, and screenshots.
 */
export async function readDroppedFiles(files: File[]): Promise<ForeverDirectoryScan> {
  const luaFiles: DiscoveredLuaFile[] = [];
  const retainedBackups: DiscoveredBackupFile[] = [];
  const screenshots: DiscoveredScreenshotFile[] = [];

  for (const file of files) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".lua")) {
      luaFiles.push({
        accountName: "Dropped File",
        filename: file.name,
        text: await file.text(),
        lastModifiedMs: file.lastModified,
      });
    } else if (lower.endsWith(".bak")) {
      retainedBackups.push({
        accountName: "Dropped Backup",
        filename: file.name,
        text: await file.text(),
        lastModifiedMs: file.lastModified,
      });
    } else if (
      file.type.startsWith("image/") ||
      /\.(jpg|jpeg|png|webp)$/i.test(lower)
    ) {
      screenshots.push({
        filename: file.name,
        file,
        lastModifiedMs: file.lastModified,
      });
    }
  }

  // If a user dropped only a `.bak` recovery file directly, inspect it as a Lua input too.
  if (luaFiles.length === 0 && retainedBackups.length > 0) {
    for (const bak of retainedBackups) {
      luaFiles.push({
        accountName: bak.accountName,
        filename: bak.filename,
        text: bak.text,
        lastModifiedMs: bak.lastModifiedMs,
      });
    }
  }

  return {
    rootName: "Manual Selection",
    luaFiles,
    screenshots,
    addonInstalled: null,
    addonVersion: null,
    retainedBackups,
    watcherStatus: null,
    offlineQueueCount: 0,
    offlineQueueOldestError: null,
  };
}
