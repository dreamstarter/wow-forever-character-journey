import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export interface WatcherConfig {
  wowDir: string;
  backupDir: string;
  apiUrl: string;
  token: string | null;
  once: boolean;
  dryRun: boolean;
  uploadScreenshots: boolean;
  debounceMs: number;
  maxBackups: number;
  retryIntervalMs: number;
  help: boolean;
  setup: boolean;
  installAutostart: boolean;
  uninstallAutostart: boolean;
  installAddon: boolean;
  restoreLatest: boolean;
  force: boolean;
  needsSetup: boolean;
}

export interface PersistentWatcherJsonConfig {
  wowDir?: string;
  backupDir?: string;
  apiUrl?: string;
  token?: string;
  uploadScreenshots?: boolean;
  debounceMs?: number;
  maxBackups?: number;
  retryIntervalMs?: number;
}

const DEFAULT_API_URL = "https://hearth-and-trail.vercel.app";

const SUBFOLDER_CANDIDATES = [
  "World of Warcraft",
  path.join("Program Files (x86)", "World of Warcraft"),
  path.join("Program Files", "World of Warcraft"),
  path.join("Games", "World of Warcraft"),
  path.join("Blizzard", "World of Warcraft"),
];

const WOW_REGISTRY_KEYS = [
  "HKLM\\SOFTWARE\\WOW6432Node\\Blizzard Entertainment\\World of Warcraft",
  "HKLM\\SOFTWARE\\Blizzard Entertainment\\World of Warcraft",
];

/**
 * Masks a `hat_sync_...` token before printing logs so secrets never leak.
 */
export function maskToken(token: string | null | undefined): string {
  if (!token || token.trim().length === 0) {
    return "(not configured)";
  }
  const trimmed = token.trim();
  if (trimmed.length <= 14) {
    return `${trimmed.slice(0, 4)}***`;
  }
  return `${trimmed.slice(0, 12)}...${trimmed.slice(-4)}`;
}

/**
 * Returns the primary persistent JSON config path (`%APPDATA%\HearthAndTrail\config.json`).
 */
export function getUserConfigPath(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const appDataDir =
    env.APPDATA && env.APPDATA.trim().length > 0
      ? env.APPDATA.trim()
      : path.join(os.homedir(), "AppData", "Roaming");
  return path.join(appDataDir, "HearthAndTrail", "config.json");
}

/**
 * Saves persistent settings into `%APPDATA%\HearthAndTrail\config.json` (merging with existing keys).
 */
export function saveUserConfig(
  partial: PersistentWatcherJsonConfig,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const configPath = getUserConfigPath(env);
  const existing = readJsonConfigFile(configPath);
  const merged: PersistentWatcherJsonConfig = {
    ...existing,
    ...partial,
  };
  mkdirSync(path.dirname(configPath), { recursive: true });
  writeFileSync(configPath, JSON.stringify(merged, null, 2), "utf8");
  return configPath;
}

/**
 * Normalizes a user-supplied WoW folder so either `<root>` or `<root>\_forever_` resolves to `_forever_`.
 */
export function normalizeWowForeverDir(inputDir: string): string {
  const trimmed = inputDir.trim().replace(/^["']|["']$/g, "");
  const resolved = path.resolve(trimmed);
  if (path.basename(resolved).toLowerCase() === "_forever_") {
    return resolved;
  }
  const foreverSubdir = path.join(resolved, "_forever_");
  if (existsSync(foreverSubdir)) {
    return foreverSubdir;
  }
  return resolved;
}

function queryRegistryWowPaths(): string[] {
  if (process.platform !== "win32") return [];
  const results: string[] = [];

  for (const regKey of WOW_REGISTRY_KEYS) {
    try {
      const stdout = execFileSync("reg", ["query", regKey, "/v", "InstallPath"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 2000,
      });
      const match = /InstallPath\s+REG_SZ\s+(.+)/i.exec(stdout);
      if (match?.[1]) {
        results.push(match[1].trim());
      }
    } catch {
      // Registry key optional
    }
  }

  return results;
}

/**
 * Discovers all local WoW: Forever `_forever_` directories across Windows Registry
 * `InstallPath` entries and standard drive/folder locations `C:`–`Z:`.
 */
export function detectWowForeverDirs(): string[] {
  const found = new Set<string>();

  const tryAddCandidate = (candidate: string) => {
    const normalized = normalizeWowForeverDir(candidate);
    if (
      existsSync(normalized) &&
      (path.basename(normalized).toLowerCase() === "_forever_" ||
        existsSync(path.join(normalized, "WTF")))
    ) {
      found.add(normalized);
    }
  };

  for (const regPath of queryRegistryWowPaths()) {
    tryAddCandidate(regPath);
    const parent = path.dirname(regPath);
    tryAddCandidate(path.join(parent, "_forever_"));
  }

  if (process.platform === "win32") {
    for (let code = 67; code <= 90; code += 1) {
      const drive = `${String.fromCharCode(code)}:\\`;
      try {
        if (!existsSync(drive)) continue;
      } catch {
        continue;
      }

      tryAddCandidate(path.join(drive, "_forever_"));
      for (const sub of SUBFOLDER_CANDIDATES) {
        tryAddCandidate(path.join(drive, sub));
      }
    }
  }

  return Array.from(found);
}

/**
 * Returns the first auto-detected WoW: Forever `_forever_` folder, if any.
 */
export function detectWowForeverDir(): string | null {
  return detectWowForeverDirs()[0] ?? null;
}

function readJsonConfigFile(filePath: string): PersistentWatcherJsonConfig {
  try {
    if (!existsSync(filePath)) return {};
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as PersistentWatcherJsonConfig;
  } catch {
    return {};
  }
}

export function getCliHelpText(): string {
  return [
    "Hearth and Trail — Windows Background Sync Watcher",
    "",
    "Usage:",
    "  .\\HearthAndTrail-SyncWatcher.exe [options]",
    "  pnpm watcher:start -- [options]",
    "",
    "Options:",
    "  --setup                 Run interactive Setup Wizard (pick WoW & backup folders + token)",
    "  --install-addon         Install/update bundled HearthAndTrail WoW addon into _forever_",
    "  --install-autostart     Start automatically when Windows starts",
    "  --uninstall-autostart   Remove Windows startup entry",
    "  --wow-dir <path>        Path to World of Warcraft\\_forever_ (any custom drive/path)",
    "  --backup-dir <path>     Custom folder for 10 rolling .bak SavedVariables backups",
    "  --api-url <url>         Hearth and Trail web URL (default: https://hearth-and-trail.vercel.app)",
    "  --token <hat_sync_...>  Personal Sync Token from /settings (or HAT_SYNC_TOKEN env)",
    "  --once                  Run one immediate scan + backup + sync and exit",
    "  --restore-latest        Restore the newest valid .bak copy over wiped SavedVariables",
    "  --force                 Allow --restore-latest even if WoW check detects a process",
    "  --dry-run               Run backups, Lua parsing, and batch checks without uploading",
    "  --no-screenshots        Skip WoW Screenshot scanning/uploading",
    "  --debounce-ms <n>       File settle debounce in ms (default: 1500)",
    "  --max-backups <n>       Rolling .bak copies kept per account (default: 10)",
    "  --help, -h              Show this help message",
  ].join("\n");
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * Resolves watcher configuration from CLI flags, environment variables,
 * `%APPDATA%\HearthAndTrail\config.json`, legacy JSON files, and WoW auto-detection.
 */
export function loadWatcherConfig(
  argv: string[] = process.argv.slice(2),
  env: NodeJS.ProcessEnv = process.env,
): WatcherConfig {
  let cliWowDir: string | undefined;
  let cliBackupDir: string | undefined;
  let cliApiUrl: string | undefined;
  let cliToken: string | undefined;
  let cliOnce = false;
  let cliDryRun = false;
  let cliNoScreenshots = false;
  let cliDebounceMs: string | undefined;
  let cliMaxBackups: string | undefined;
  let help = false;
  let setup = false;
  let installAutostart = false;
  let uninstallAutostart = false;
  let installAddon = false;
  let restoreLatest = false;
  let force = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--setup" || arg === "--reconfigure") {
      setup = true;
    } else if (arg === "--install-autostart") {
      installAutostart = true;
    } else if (arg === "--uninstall-autostart") {
      uninstallAutostart = true;
    } else if (arg === "--install-addon") {
      installAddon = true;
    } else if (arg === "--restore-latest") {
      restoreLatest = true;
    } else if (arg === "--force") {
      force = true;
    } else if (arg === "--once") {
      cliOnce = true;
    } else if (arg === "--dry-run") {
      cliDryRun = true;
    } else if (arg === "--no-screenshots") {
      cliNoScreenshots = true;
    } else if (arg === "--wow-dir" && argv[i + 1]) {
      cliWowDir = argv[++i];
    } else if (arg.startsWith("--wow-dir=")) {
      cliWowDir = arg.slice("--wow-dir=".length);
    } else if (arg === "--backup-dir" && argv[i + 1]) {
      cliBackupDir = argv[++i];
    } else if (arg.startsWith("--backup-dir=")) {
      cliBackupDir = arg.slice("--backup-dir=".length);
    } else if (arg === "--api-url" && argv[i + 1]) {
      cliApiUrl = argv[++i];
    } else if (arg.startsWith("--api-url=")) {
      cliApiUrl = arg.slice("--api-url=".length);
    } else if (arg === "--token" && argv[i + 1]) {
      cliToken = argv[++i];
    } else if (arg.startsWith("--token=")) {
      cliToken = arg.slice("--token=".length);
    } else if (arg === "--debounce-ms" && argv[i + 1]) {
      cliDebounceMs = argv[++i];
    } else if (arg.startsWith("--debounce-ms=")) {
      cliDebounceMs = arg.slice("--debounce-ms=".length);
    } else if (arg === "--max-backups" && argv[i + 1]) {
      cliMaxBackups = argv[++i];
    } else if (arg.startsWith("--max-backups=")) {
      cliMaxBackups = arg.slice("--max-backups=".length);
    }
  }

  const appDataConfig = readJsonConfigFile(getUserConfigPath(env));
  const homeConfig = readJsonConfigFile(path.join(os.homedir(), ".hearth-and-trail.json"));

  const shouldSkipAutoDetect = help || uninstallAutostart;
  const candidateWowDir =
    cliWowDir ??
    env.HAT_WOW_DIR ??
    appDataConfig.wowDir ??
    homeConfig.wowDir ??
    (shouldSkipAutoDetect ? null : detectWowForeverDir());

  const wowDir = candidateWowDir ? normalizeWowForeverDir(candidateWowDir) : "";
  const wowConfig = wowDir
    ? readJsonConfigFile(path.join(wowDir, ".hearth-and-trail-watcher.json"))
    : {};

  const candidateBackupDir =
    cliBackupDir ??
    env.HAT_BACKUP_DIR ??
    appDataConfig.backupDir ??
    wowConfig.backupDir ??
    homeConfig.backupDir;

  const backupDir =
    candidateBackupDir && candidateBackupDir.trim().length > 0
      ? path.resolve(candidateBackupDir.trim())
      : wowDir
        ? path.join(wowDir, ".hearth-and-trail-backups")
        : "";

  const rawApiUrl = (
    cliApiUrl ??
    env.HAT_API_URL ??
    appDataConfig.apiUrl ??
    wowConfig.apiUrl ??
    homeConfig.apiUrl ??
    DEFAULT_API_URL
  ).trim();
  const apiUrl = rawApiUrl.replace(/\/+$/, "");

  const tokenRaw =
    cliToken ??
    env.HAT_SYNC_TOKEN ??
    appDataConfig.token ??
    wowConfig.token ??
    homeConfig.token ??
    null;
  const token = tokenRaw && tokenRaw.trim().length > 0 ? tokenRaw.trim() : null;

  const needsSetup =
    !help &&
    !installAutostart &&
    !uninstallAutostart &&
    !installAddon &&
    !restoreLatest &&
    !cliOnce &&
    !cliDryRun &&
    (!wowDir || !token);

  return {
    wowDir,
    backupDir,
    apiUrl,
    token,
    once: cliOnce,
    dryRun: cliDryRun,
    uploadScreenshots:
      !cliNoScreenshots &&
      (appDataConfig.uploadScreenshots ??
        wowConfig.uploadScreenshots ??
        homeConfig.uploadScreenshots ??
        true),
    debounceMs: parsePositiveInt(
      cliDebounceMs ?? env.HAT_DEBOUNCE_MS,
      appDataConfig.debounceMs ?? wowConfig.debounceMs ?? homeConfig.debounceMs ?? 1500,
    ),
    maxBackups: Math.min(
      50,
      parsePositiveInt(
        cliMaxBackups ?? env.HAT_MAX_BACKUPS,
        appDataConfig.maxBackups ?? wowConfig.maxBackups ?? homeConfig.maxBackups ?? 10,
      ),
    ),
    retryIntervalMs:
      appDataConfig.retryIntervalMs ??
      wowConfig.retryIntervalMs ??
      homeConfig.retryIntervalMs ??
      30_000,
    help,
    setup,
    installAutostart,
    uninstallAutostart,
    installAddon,
    restoreLatest,
    force,
    needsSetup,
  };
}
