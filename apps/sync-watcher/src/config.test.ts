import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  getUserConfigPath,
  loadWatcherConfig,
  maskToken,
  saveUserConfig,
} from "./config";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "hat-config-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

describe("sync-watcher config & persistent user config", () => {
  it("masks tokens cleanly without exposing secret body", () => {
    expect(maskToken(null)).toBe("(not configured)");
    expect(maskToken("hat_sync_1234567890abcdef")).toBe("hat_sync_123...cdef");
  });

  it("saves and reloads custom wowDir and backupDir from APPDATA config.json", async () => {
    const root = await makeTempDir();
    const appDataDir = path.join(root, "AppData");
    const customWowParent = path.join(root, "CustomGames", "WoW");
    const customForever = path.join(customWowParent, "_forever_");
    const customBackup = path.join(root, "OneDrive", "WoWBackups");
    await mkdir(customForever, { recursive: true });

    const env = { ...process.env, APPDATA: appDataDir };
    const savedPath = saveUserConfig(
      {
        wowDir: customWowParent,
        backupDir: customBackup,
        token: "hat_sync_custom_token_value_123",
      },
      env,
    );

    expect(savedPath).toBe(getUserConfigPath(env));

    const loaded = loadWatcherConfig([], env);
    expect(loaded.wowDir).toBe(customForever);
    expect(loaded.backupDir).toBe(customBackup);
    expect(loaded.token).toBe("hat_sync_custom_token_value_123");
    expect(loaded.needsSetup).toBe(false);
  });

  it("supports CLI --backup-dir override and flags needsSetup when token is missing", async () => {
    const root = await makeTempDir();
    const wowDir = path.join(root, "_forever_");
    const cliBackup = path.join(root, "ExternalDrive", "Backups");
    await mkdir(wowDir, { recursive: true });

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      APPDATA: path.join(root, "EmptyAppData"),
    };
    delete env.HAT_SYNC_TOKEN;
    delete env.HAT_WOW_DIR;
    delete env.HAT_BACKUP_DIR;

    const cfg = loadWatcherConfig(
      ["--wow-dir", wowDir, "--backup-dir", cliBackup],
      env,
    );

    expect(cfg.wowDir).toBe(wowDir);
    expect(cfg.backupDir).toBe(cliBackup);
    expect(cfg.token).toBeNull();
    expect(cfg.needsSetup).toBe(true);
  });
});
