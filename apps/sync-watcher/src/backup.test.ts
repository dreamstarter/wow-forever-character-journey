import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createRollingBackup,
  extractAccountNameFromLuaPath,
  isEmptyOrColdStartLua,
  listAccountBackups,
} from "./backup";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "hat-backup-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

describe("sync-watcher backup", () => {
  it("extracts WoW account folder name from SavedVariables path", () => {
    const luaPath =
      "G:\\World of Warcraft\\_forever_\\WTF\\Account\\DREAMSTARTER\\SavedVariables\\HearthAndTrail.lua";
    expect(extractAccountNameFromLuaPath(luaPath)).toBe("DREAMSTARTER");
  });

  it("detects empty and cold-start HearthAndTrailDB files", () => {
    expect(isEmptyOrColdStartLua("")).toBe(true);
    expect(isEmptyOrColdStartLua("   \n\t  ")).toBe(true);
    expect(isEmptyOrColdStartLua("SomeOtherAddon = {}")).toBe(true);
    expect(isEmptyOrColdStartLua("HearthAndTrailDB = {}")).toBe(true);
    expect(
      isEmptyOrColdStartLua(
        'HearthAndTrailDB = {\n  ["characters"] = {\n    ["US:Test"] = {},\n  },\n}',
      ),
    ).toBe(false);
  });

  it("deduplicates identical consecutive backups and keeps at most 10 rolling copies", async () => {
    const wowDir = await makeTempDir();
    const account = "TESTACCOUNT";

    const first = await createRollingBackup({
      wowDir,
      accountName: account,
      content: 'HearthAndTrailDB = { ["schemaVersion"] = 1 }',
      maxBackups: 10,
      now: new Date("2026-12-14T10:00:00.000Z"),
    });
    expect(first.created).toBe(true);
    expect(first.retainedCount).toBe(1);

    // Duplicate content -> skipped
    const dup = await createRollingBackup({
      wowDir,
      accountName: account,
      content: 'HearthAndTrailDB = { ["schemaVersion"] = 1 }',
      maxBackups: 10,
      now: new Date("2026-12-14T10:01:00.000Z"),
    });
    expect(dup.created).toBe(false);
    expect(dup.skippedReason).toBe("unchanged");
    expect(dup.retainedCount).toBe(1);

    // Write 11 more distinct versions -> pruned back to 10
    for (let i = 2; i <= 12; i += 1) {
      await createRollingBackup({
        wowDir,
        accountName: account,
        content: `HearthAndTrailDB = { ["schemaVersion"] = 1, ["tick"] = ${i} }`,
        maxBackups: 10,
        now: new Date(`2026-12-14T10:${String(i).padStart(2, "0")}:00.000Z`),
      });
    }

    const backups = await listAccountBackups(wowDir, account);
    expect(backups).toHaveLength(10);
    const newestContent = await readFile(backups[0]!, "utf8");
    expect(newestContent).toContain('["tick"] = 12');

    // Empty/cold-start overwrite attempt must preserve existing 10 backups untouched
    const wipeAttempt = await createRollingBackup({
      wowDir,
      accountName: account,
      content: "HearthAndTrailDB = {}",
      maxBackups: 10,
      now: new Date("2026-12-14T10:30:00.000Z"),
    });
    expect(wipeAttempt.created).toBe(false);
    expect(wipeAttempt.skippedReason).toBe("empty_file");
    expect(wipeAttempt.retainedCount).toBe(10);
    expect(await listAccountBackups(wowDir, account)).toHaveLength(10);
  });

  it("supports saving backups to a custom backupRootDir outside wowDir", async () => {
    const wowDir = await makeTempDir();
    const customBackupRoot = await makeTempDir();

    const created = await createRollingBackup({
      wowDir,
      accountName: "DREAMSTARTER",
      backupRootDir: customBackupRoot,
      content: 'HearthAndTrailDB = { ["schemaVersion"] = 1 }',
    });

    expect(created.created).toBe(true);
    expect(created.backupPath?.startsWith(customBackupRoot)).toBe(true);
    expect(await listAccountBackups(wowDir, "DREAMSTARTER", customBackupRoot)).toHaveLength(1);
    expect(await listAccountBackups(wowDir, "DREAMSTARTER")).toHaveLength(0);
  });
});
