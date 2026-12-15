import { restoreLatestBackup } from "./backup";
import { getCliHelpText, loadWatcherConfig } from "./config";
import {
  installBundledAddon,
  pauseIfInteractiveConsole,
  runInteractiveSetup,
  setWindowsAutostart,
} from "./setup";
import { runOnce, startContinuousWatcher } from "./watcher";

async function main(): Promise<void> {
  let config = loadWatcherConfig(process.argv.slice(2), process.env);

  if (config.help) {
    console.log(getCliHelpText());
    return;
  }

  if (config.uninstallAutostart) {
    const res = setWindowsAutostart(false);
    if (!res.ok) {
      throw new Error(res.error ?? "Failed to remove Windows startup entry.");
    }
    console.log("[sync-watcher] Removed Windows startup entry.");
    return;
  }

  if (config.installAutostart) {
    const res = setWindowsAutostart(true);
    if (!res.ok) {
      throw new Error(res.error ?? "Failed to add Windows startup entry.");
    }
    console.log(`[sync-watcher] Registered Windows startup: ${res.command}`);
    if (!config.setup && !config.installAddon && !config.once) {
      return;
    }
  }

  if (config.installAddon) {
    if (!config.wowDir) {
      config = await runInteractiveSetup(config);
      return;
    }
    const addonRes = installBundledAddon(config.wowDir);
    if (!addonRes.installed) {
      throw new Error(addonRes.reason ?? "Addon install failed.");
    }
    console.log(
      `[sync-watcher] Installed HearthAndTrail addon (${addonRes.fileCount} files) to: ${addonRes.destDir}`,
    );
    return;
  }

  if (config.restoreLatest) {
    if (!config.wowDir) {
      throw new Error(
        "World of Warcraft\\_forever_ folder is not configured. Pass --wow-dir <path> or run --setup first.",
      );
    }
    const restored = await restoreLatestBackup({
      wowDir: config.wowDir,
      backupRootDir: config.backupDir,
      force: config.force,
    });
    for (const entry of restored) {
      console.log(
        `[sync-watcher] Restored [${entry.accountName}] (${entry.characterCount} character(s)) from ${entry.backupPath} -> ${entry.targetLuaPath}`,
      );
    }
    console.log("[sync-watcher] Launch WoW: Forever or run Sync Center to verify your chronicle.");
    await pauseIfInteractiveConsole();
    return;
  }

  if (config.setup || config.needsSetup) {
    if (!process.stdin.isTTY) {
      throw new Error(
        "Missing configuration (wowDir or Personal Sync Token). Run interactively with --setup or pass --wow-dir and --token.",
      );
    }
    config = await runInteractiveSetup(config);
  }

  if (config.once) {
    await runOnce(config);
    return;
  }

  const shutdown = await startContinuousWatcher(config);

  const handleSignal = (signal: string) => {
    console.log(`\n[sync-watcher] Received ${signal}; shutting down cleanly...`);
    void shutdown().finally(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", () => handleSignal("SIGINT"));
  process.on("SIGTERM", () => handleSignal("SIGTERM"));
}

main().catch(async (err) => {
  console.error(
    `[sync-watcher] Error: ${err instanceof Error ? err.message : String(err)}`,
  );
  await pauseIfInteractiveConsole();
  process.exit(1);
});
