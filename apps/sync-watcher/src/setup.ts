import { execFile, execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import {
  detectWowForeverDirs,
  getUserConfigPath,
  loadWatcherConfig,
  maskToken,
  normalizeWowForeverDir,
  saveUserConfig,
  type WatcherConfig,
} from "./config";

const AUTOSTART_REG_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const AUTOSTART_VALUE_NAME = "HearthAndTrailSyncWatcher";

/**
 * Opens the native Windows Folder Picker dialog (`FolderBrowserDialog`) and returns
 * the selected folder path, or `null` if cancelled / non-Windows.
 */
export function pickFolderWithWindowsDialog(description: string): string | null {
  if (process.platform !== "win32") {
    return null;
  }

  const safeDesc = description.replace(/'/g, "''");
  const script = [
    "Add-Type -AssemblyName System.Windows.Forms;",
    "$dlg = New-Object System.Windows.Forms.FolderBrowserDialog;",
    `$dlg.Description = '${safeDesc}';`,
    "$dlg.ShowNewFolderButton = $true;",
    "if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.SelectedPath }",
  ].join(" ");

  try {
    const out = execFileSync(
      "powershell",
      ["-NoProfile", "-STA", "-Command", script],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 120_000,
      },
    );
    const trimmed = out.trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

/**
 * Opens a URL in the user's default browser without blocking.
 */
export function openBrowserUrl(url: string): void {
  try {
    if (process.platform === "win32") {
      const child = spawn("cmd", ["/c", "start", "", url], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
    } else if (process.platform === "darwin") {
      execFile("open", [url]);
    } else {
      execFile("xdg-open", [url]);
    }
  } catch {
    // Non-fatal; URL is always printed in terminal as well
  }
}

/**
 * Searches sibling folders (release zip layout) and workspace layout for `addon/HearthAndTrail`.
 */
export function findBundledAddonSource(): string | null {
  const candidates = [
    path.join(path.dirname(process.execPath), "HearthAndTrail"),
    path.join(process.cwd(), "HearthAndTrail"),
    path.join(process.cwd(), "addon", "HearthAndTrail"),
    path.resolve(process.cwd(), "..", "..", "addon", "HearthAndTrail"),
  ];

  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, "HearthAndTrail.toc"))) {
      return candidate;
    }
  }
  return null;
}

function copyAddonTree(srcDir: string, destDir: string): number {
  let count = 0;
  mkdirSync(destDir, { recursive: true });
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyAddonTree(srcPath, destPath);
    } else if (entry.isFile() && /\.(toc|lua)$/i.test(entry.name)) {
      copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

/**
 * Installs bundled `HearthAndTrail` addon files into `<wowDir>\Interface\AddOns\HearthAndTrail`.
 */
export function installBundledAddon(
  wowDir: string,
  addonSourceOverride?: string,
): { installed: boolean; destDir: string; fileCount: number; reason?: string } {
  const sourceDir = addonSourceOverride ?? findBundledAddonSource();
  const destDir = path.join(wowDir, "Interface", "AddOns", "HearthAndTrail");

  if (!sourceDir) {
    return {
      installed: false,
      destDir,
      fileCount: 0,
      reason: "Bundled HearthAndTrail addon folder not found next to the watcher.",
    };
  }

  const fileCount = copyAddonTree(sourceDir, destDir);

  return {
    installed: true,
    destDir,
    fileCount,
  };
}

/**
 * Registers or removes the current user Windows startup entry (`HKCU\...\Run`, no admin needed).
 */
export function setWindowsAutostart(
  enabled: boolean,
  execCommand?: string,
): { ok: boolean; command?: string; error?: string } {
  if (process.platform !== "win32") {
    return { ok: false, error: "Windows autostart is only supported on Windows." };
  }

  try {
    if (!enabled) {
      execFileSync(
        "reg",
        ["delete", AUTOSTART_REG_KEY, "/v", AUTOSTART_VALUE_NAME, "/f"],
        { stdio: "ignore" },
      );
      return { ok: true };
    }

    const command =
      execCommand ??
      (path.basename(process.execPath).toLowerCase() === "node.exe"
        ? `"${process.execPath}" "${path.resolve(process.argv[1] ?? "src/index.ts")}"`
        : `"${process.execPath}"`);

    execFileSync(
      "reg",
      [
        "add",
        AUTOSTART_REG_KEY,
        "/v",
        AUTOSTART_VALUE_NAME,
        "/t",
        "REG_SZ",
        "/d",
        command,
        "/f",
      ],
      { stdio: "ignore" },
    );

    return { ok: true, command };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Runs an interactive non-developer Setup Wizard to configure WoW install path,
 * rolling backup directory, Personal Sync Token, addon install, and Windows autostart.
 */
export async function runInteractiveSetup(
  currentConfig: WatcherConfig,
): Promise<WatcherConfig> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    console.log("");
    console.log("==============================================================");
    console.log("  Hearth and Trail — Windows Sync Watcher Setup");
    console.log("==============================================================");
    console.log("Configure once; your settings are saved to:");
    console.log(`  ${getUserConfigPath()}`);
    console.log("");

    // Step 1: WoW: Forever installation directory
    const detectedDirs = detectWowForeverDirs();
    if (currentConfig.wowDir && !detectedDirs.includes(currentConfig.wowDir)) {
      detectedDirs.unshift(currentConfig.wowDir);
    }

    let chosenWowDir = currentConfig.wowDir;

    console.log("Step 1 of 5: Locate your World of Warcraft (_forever_) folder");
    if (detectedDirs.length > 0) {
      detectedDirs.forEach((dir, idx) => {
        console.log(`  [${idx + 1}] ${dir}`);
      });
    } else {
      console.log("  No WoW: Forever install was auto-detected.");
    }
    console.log("  [B] Browse for folder using Windows File Explorer");
    console.log("  Or paste any custom folder path directly.");

    while (true) {
      const defaultChoice = detectedDirs.length > 0 ? "1" : "B";
      const answer = (await rl.question(`Choose [default ${defaultChoice}]: `)).trim() || defaultChoice;

      let candidate = "";
      if (/^\d+$/.test(answer)) {
        const idx = Number.parseInt(answer, 10) - 1;
        candidate = detectedDirs[idx] ?? "";
      } else if (answer.toLowerCase() === "b") {
        console.log("Opening Windows folder picker...");
        candidate =
          pickFolderWithWindowsDialog(
            "Select your World of Warcraft\\_forever_ folder (or parent World of Warcraft folder)",
          ) ?? "";
      } else {
        candidate = answer;
      }

      if (!candidate) {
        console.log("No folder selected. Please enter a path or try again.");
        continue;
      }

      const normalized = normalizeWowForeverDir(candidate);
      if (!existsSync(normalized)) {
        console.log(`Folder does not exist: ${normalized}`);
        continue;
      }

      chosenWowDir = normalized;
      if (!existsSync(path.join(chosenWowDir, "WTF", "Account"))) {
        console.log(
          `Note: ${path.join(chosenWowDir, "WTF", "Account")} does not exist yet (it is created after your first login).`,
        );
      }
      console.log(`Selected WoW folder: ${chosenWowDir}`);
      break;
    }

    // Step 2: Backup directory
    console.log("");
    console.log("Step 2 of 5: Choose where rolling SavedVariables (.bak) backups are stored");
    const defaultBackupDir =
      currentConfig.backupDir || path.join(chosenWowDir, ".hearth-and-trail-backups");
    console.log(`  Default: ${defaultBackupDir}`);
    const backupAnswer = (
      await rl.question("Press Enter for default, [B] to browse, or paste a custom backup path: ")
    ).trim();

    let chosenBackupDir = defaultBackupDir;
    if (backupAnswer.toLowerCase() === "b") {
      const picked = pickFolderWithWindowsDialog("Select folder for Hearth and Trail backups");
      if (picked) {
        chosenBackupDir = path.resolve(picked);
      }
    } else if (backupAnswer.length > 0) {
      chosenBackupDir = path.resolve(backupAnswer.replace(/^["']|["']$/g, ""));
    }
    console.log(`Selected Backup folder: ${chosenBackupDir}`);

    // Step 3: Personal Sync Token
    console.log("");
    console.log("Step 3 of 5: Connect your Hearth and Trail Personal Sync Token");
    const settingsUrl = `${currentConfig.apiUrl}/settings`;
    console.log(`  Sign in and click "Generate Token" at: ${settingsUrl}`);
    if (currentConfig.token) {
      console.log(`  Current token: ${maskToken(currentConfig.token)}`);
    }

    let chosenToken = currentConfig.token ?? "";
    while (true) {
      const promptMsg = chosenToken
        ? "Paste new token, [O] to open Settings in browser, or Enter to keep current: "
        : "Paste token (starts with hat_sync_), or type [O] to open Settings in browser: ";
      const tokAnswer = (await rl.question(promptMsg)).trim();

      if (tokAnswer.toLowerCase() === "o") {
        openBrowserUrl(settingsUrl);
        console.log(`Opened ${settingsUrl} in your browser. Paste your token below when ready.`);
        continue;
      }

      if (tokAnswer === "" && chosenToken) {
        break;
      }

      if (!tokAnswer.startsWith("hat_sync_") || tokAnswer.length < 20) {
        console.log('That does not look like a valid token (it should start with "hat_sync_").');
        continue;
      }

      chosenToken = tokAnswer;
      break;
    }

    // Step 4: Install / update bundled addon
    const addonSource = findBundledAddonSource();
    if (addonSource) {
      console.log("");
      console.log("Step 4 of 5: Install / update the HearthAndTrail WoW addon");
      const addonAnswer = (
        await rl.question(
          `Install/update HearthAndTrail addon into ${chosenWowDir}\\Interface\\AddOns? [Y/n]: `,
        )
      ).trim();

      if (addonAnswer === "" || /^y(es)?$/i.test(addonAnswer)) {
        const res = installBundledAddon(chosenWowDir);
        if (res.installed) {
          console.log(`Installed ${res.fileCount} addon file(s) -> ${res.destDir}`);
        } else {
          console.log(`Skipped addon install: ${res.reason}`);
        }
      }
    }

    // Step 5: Windows auto-start
    if (process.platform === "win32") {
      console.log("");
      console.log("Step 5 of 5: Run automatically in the background when Windows starts");
      const autoAnswer = (
        await rl.question("Enable automatic startup with Windows? [Y/n]: ")
      ).trim();

      if (autoAnswer === "" || /^y(es)?$/i.test(autoAnswer)) {
        const autoRes = setWindowsAutostart(true);
        if (autoRes.ok) {
          console.log("Windows startup enabled (current user, no admin required).");
        } else {
          console.log(`Could not register Windows startup: ${autoRes.error}`);
        }
      }
    }

    const savedPath = saveUserConfig({
      wowDir: chosenWowDir,
      backupDir: chosenBackupDir,
      apiUrl: currentConfig.apiUrl,
      token: chosenToken,
    });

    console.log("");
    console.log(`Saved settings to ${savedPath}`);
    console.log("You can re-run this setup anytime via Configure-Watcher.bat or --setup.");
    console.log("==============================================================");
    console.log("");

    return loadWatcherConfig(["--wow-dir", chosenWowDir, "--backup-dir", chosenBackupDir, "--token", chosenToken]);
  } finally {
    rl.close();
  }
}

/**
 * Waits for Enter when launched interactively in a Windows console so messages remain readable.
 */
export async function pauseIfInteractiveConsole(): Promise<void> {
  if (!process.stdin.isTTY) return;
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    await rl.question("\nPress Enter to close...");
  } finally {
    rl.close();
  }
}
