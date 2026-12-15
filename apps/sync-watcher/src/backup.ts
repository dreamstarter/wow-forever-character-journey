import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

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
