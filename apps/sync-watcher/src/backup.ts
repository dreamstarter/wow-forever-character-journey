import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseHearthAndTrailLua } from "@hearth-and-trail/shared";

export interface BackupResult {
  created: boolean;
  skippedReason?: "empty_file" | "unchanged";
  backupPath?: string;
  prunedCount: number;
  retainedCount: number;
}

const BACKUP_DIR_NAME = ".hearth-and-trail-backups";

function formatTimestampForFilename(date: Date): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${yyyy}${mm}${dd}-${hh}${mi}${ss}`;
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * Extracts the WoW account folder name from `...\WTF\Account\<ACCOUNT>\SavedVariables\HearthAndTrail.lua`.
 */
export function extractAccountNameFromLuaPath(luaFilePath: string): string {
  const parts = path.resolve(luaFilePath).split(/[\\/]+/);
  const accountIdx = parts.findIndex((p) => p.toLowerCase() === "account");
  if (accountIdx >= 0 && parts[accountIdx + 1]) {
    return parts[accountIdx + 1]!.replace(/[^a-zA-Z0-9._-]/g, "_");
  }
  return "DEFAULT";
}

/**
 * Checks whether a SavedVariables Lua string represents an empty or cold-start wiped file.
 * Empty files must never overwrite existing backups or rotate history out.
 */
export function isEmptyOrColdStartLua(content: string): boolean {
  const trimmed = content.trim();
  if (trimmed.length === 0) return true;
  if (!trimmed.includes("HearthAndTrailDB")) return true;
  return /^HearthAndTrailDB\s*=\s*\{\s*\}\s*;?$/m.test(trimmed);
}

/**
 * Resolves the root folder used for rolling `.bak` backups.
 */
export function resolveBackupRootDir(wowDir: string, backupRootDir?: string): string {
  if (backupRootDir && backupRootDir.trim().length > 0) {
    return path.resolve(backupRootDir.trim());
  }
  return path.join(wowDir, BACKUP_DIR_NAME);
}

/**
 * Lists existing `.bak` files for an account ordered newest-first.
 */
export async function listAccountBackups(
  wowDir: string,
  accountName: string,
  backupRootDir?: string,
): Promise<string[]> {
  const accountBackupDir = path.join(resolveBackupRootDir(wowDir, backupRootDir), accountName);
  try {
    const entries = await readdir(accountBackupDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && /^HearthAndTrail\..+\.bak$/i.test(e.name))
      .map((e) => e.name)
      .sort((a, b) => b.localeCompare(a))
      .map((name) => path.join(accountBackupDir, name));
  } catch {
    return [];
  }
}

/**
 * Writes a rolling `.bak` copy into `<wowDir>\.hearth-and-trail-backups\<account>\`
 * while deduplicating identical consecutive contents, guarding against cold-start wipes,
 * and keeping at most `maxBackups` (default 10) copies.
 */
export async function createRollingBackup(options: {
  wowDir: string;
  accountName: string;
  content: string;
  backupRootDir?: string;
  maxBackups?: number;
  now?: Date;
}): Promise<BackupResult> {
  const {
    wowDir,
    accountName,
    content,
    backupRootDir,
    maxBackups = 10,
    now = new Date(),
  } = options;
  const rootDir = resolveBackupRootDir(wowDir, backupRootDir);
  const existing = await listAccountBackups(wowDir, accountName, rootDir);

  if (isEmptyOrColdStartLua(content)) {
    return {
      created: false,
      skippedReason: "empty_file",
      prunedCount: 0,
      retainedCount: existing.length,
    };
  }

  const nextHash = sha256(content);
  if (existing.length > 0) {
    try {
      const latestContent = await readFile(existing[0]!, "utf8");
      if (sha256(latestContent) === nextHash) {
        return {
          created: false,
          skippedReason: "unchanged",
          prunedCount: 0,
          retainedCount: existing.length,
        };
      }
    } catch {
      // Proceed to create a fresh backup if newest backup could not be read
    }
  }

  const accountBackupDir = path.join(rootDir, accountName);
  await mkdir(accountBackupDir, { recursive: true });

  const stamp = formatTimestampForFilename(now);
  const ms = String(now.getMilliseconds()).padStart(3, "0");
  const filename = `HearthAndTrail.${stamp}-${ms}.bak`;
  const backupPath = path.join(accountBackupDir, filename);

  await writeFile(backupPath, content, "utf8");

  const updated = await listAccountBackups(wowDir, accountName, rootDir);
  let prunedCount = 0;

  if (updated.length > maxBackups) {
    const toDelete = updated.slice(maxBackups);
    for (const oldPath of toDelete) {
      await unlink(oldPath).catch(() => undefined);
      prunedCount += 1;
    }
  }

    return {
    created: true,
    backupPath,
    prunedCount,
    retainedCount: Math.min(updated.length, maxBackups),
  };
}

export interface RestoreBackupResult {
  accountName: string;
  backupPath: string;
  targetLuaPath: string;
  characterCount: number;
}

/**
 * Lists WoW account folder names inside the backup root that hold at least one `.bak` copy.
 */
export async function listBackedUpAccounts(
  wowDir: string,
  backupRootDir?: string,
): Promise<string[]> {
  const rootDir = resolveBackupRootDir(wowDir, backupRootDir);
  try {
    const entries = await readdir(rootDir, { withFileTypes: true });
    const accounts: string[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const backups = await listAccountBackups(wowDir, entry.name, rootDir);
      if (backups.length > 0) {
        accounts.push(entry.name);
      }
    }
    return accounts.sort();
  } catch {
    return [];
  }
}

/**
 * Checks whether a World of Warcraft client process appears to be running on Windows.
 */
export function isWowProcessRunning(): boolean {
  if (process.platform !== "win32") {
    return false;
  }
  try {
    const out = execFileSync("tasklist", ["/FI", "IMAGENAME eq Wow*.exe", "/NH"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 2000,
    });
    return /wow/i.test(out) && !/No tasks are running/i.test(out);
  } catch {
    return false;
  }
}

/**
 * Restores the newest valid non-empty `.bak` copy into `WTF/Account/<account>/SavedVariables/HearthAndTrail.lua`.
 * Refuses to overwrite while WoW: Forever is running unless `force` is true.
 */
export async function restoreLatestBackup(options: {
  wowDir: string;
  backupRootDir?: string;
  accountName?: string;
  force?: boolean;
  checkWowRunning?: () => boolean;
}): Promise<RestoreBackupResult[]> {
  const {
    wowDir,
    backupRootDir,
    accountName,
    force = false,
    checkWowRunning = isWowProcessRunning,
  } = options;

  if (!force && checkWowRunning()) {
    throw new Error(
      "World of Warcraft appears to be running. Close WoW: Forever completely before restoring SavedVariables (or pass --force), otherwise the game client will overwrite the restored file on exit.",
    );
  }

  const rootDir = resolveBackupRootDir(wowDir, backupRootDir);
  const targetAccounts = accountName
    ? [accountName]
    : await listBackedUpAccounts(wowDir, rootDir);

  if (targetAccounts.length === 0) {
    throw new Error(`No rolling .bak backups found under ${rootDir}.`);
  }

  const results: RestoreBackupResult[] = [];

  for (const acc of targetAccounts) {
    const backups = await listAccountBackups(wowDir, acc, rootDir);
    let restored: RestoreBackupResult | null = null;

    for (const backupPath of backups) {
      try {
        const content = await readFile(backupPath, "utf8");
        if (isEmptyOrColdStartLua(content)) {
          continue;
        }
        const parsed = parseHearthAndTrailLua(content);
        const charCount = Object.keys(parsed.db.characters).length;
        if (parsed.status !== "ok" || charCount === 0) {
          continue;
        }

        const targetLuaPath = path.join(
          wowDir,
          "WTF",
          "Account",
          acc,
          "SavedVariables",
          "HearthAndTrail.lua",
        );
        await mkdir(path.dirname(targetLuaPath), { recursive: true });
        const tmpPath = `${targetLuaPath}.${process.pid}.${Date.now()}.restore.tmp`;
        await writeFile(tmpPath, content, "utf8");
        await rename(tmpPath, targetLuaPath);

        restored = {
          accountName: acc,
          backupPath,
          targetLuaPath,
          characterCount: charCount,
        };
        break;
      } catch {
        // Try next older backup copy if this file is corrupt or unreadable.
      }
    }

    if (!restored) {
      throw new Error(
        `No valid non-empty .bak backup found for account "${acc}" under ${rootDir}.`,
      );
    }
    results.push(restored);
  }

  return results;
}
