import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export interface WatcherConfig {
  wowDir: string;
  apiUrl: string;
  token: string | null;
  once: boolean;
  dryRun: boolean;
  uploadScreenshots: boolean;
  debounceMs: number;
  maxBackups: number;
  retryIntervalMs: number;
  help: boolean;
}

interface WatcherJsonConfig {
  wowDir?: string;
  apiUrl?: string;
  token?: string;
  uploadScreenshots?: boolean;
  debounceMs?: number;
  maxBackups?: number;
  retryIntervalMs?: number;
}

const DEFAULT_API_URL = "https://hearth-and-trail.vercel.app";

const WINDOWS_WOW_CANDIDATE_ROOTS = [
  "C:\\Program Files (x86)\\World of Warcraft",
  "C:\\Program Files\\World of Warcraft",
  "C:\\World of Warcraft",
  "D:\\World of Warcraft",
  "D:\\Games\\World of Warcraft",
  "E:\\World of Warcraft",
  "E:\\Games\\World of Warcraft",
  "F:\\World of Warcraft",
  "F:\\Games\\World of Warcraft",
  "G:\\World of Warcraft",
  "G:\\Games\\World of Warcraft",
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
 * Normalizes a user-supplied WoW folder so either `<root>` or `<root>\_forever_` resolves to `_forever_`.
 */
export function normalizeWowForeverDir(inputDir: string): string {
  const resolved = path.resolve(inputDir);
  const foreverSubdir = path.join(resolved, "_forever_");
  if (existsSync(foreverSubdir)) {
    return foreverSubdir;
  }
  return resolved;
}

/**
 * Auto-detects `World of Warcraft\_forever_` on standard Windows drives.
 */
export function detectWowForeverDir(): string | null {
  for (const root of WINDOWS_WOW_CANDIDATE_ROOTS) {
    const foreverCandidate = path.join(root, "_forever_");
    if (existsSync(foreverCandidate)) {
      return foreverCandidate;
    }
  }
  return null;
}

function readJsonConfigFile(filePath: string): WatcherJsonConfig {
  try {
    if (!existsSync(filePath)) return {};
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as WatcherJsonConfig;
  } catch {
    return {};
  }
}

export function getCliHelpText(): string {
  return [
    "Hearth and Trail — Windows Background Sync Watcher",
    "",
    "Usage:",
    "  pnpm watcher:start -- [options]",
    "  powershell -ExecutionPolicy Bypass -File scripts/start-sync-watcher.ps1 [options]",
    "",
    "Options:",
    "  --wow-dir <path>        Path to World of Warcraft\\_forever_ (auto-detected on C:-G:)",
    "  --api-url <url>         Hearth and Trail web URL (default: https://hearth-and-trail.vercel.app)",
    "  --token <hat_sync_...>  Personal Sync Token from /settings (or HAT_SYNC_TOKEN env)",
    "  --once                  Run one immediate scan + backup + sync and exit",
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
 * optional JSON config files, and Windows path auto-detection.
 */
export function loadWatcherConfig(
  argv: string[] = process.argv.slice(2),
  env: NodeJS.ProcessEnv = process.env,
): WatcherConfig {
  let cliWowDir: string | undefined;
  let cliApiUrl: string | undefined;
  let cliToken: string | undefined;
  let cliOnce = false;
  let cliDryRun = false;
  let cliNoScreenshots = false;
  let cliDebounceMs: string | undefined;
  let cliMaxBackups: string | undefined;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--help" || arg === "-h") {
      help = true;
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

  const homeConfig = readJsonConfigFile(path.join(os.homedir(), ".hearth-and-trail.json"));
  const candidateWowDir = cliWowDir ?? env.HAT_WOW_DIR ?? homeConfig.wowDir ?? detectWowForeverDir();

  if (!candidateWowDir && !help) {
    throw new Error(
      "Could not auto-detect World of Warcraft\\_forever_. Pass --wow-dir <path> or set HAT_WOW_DIR.",
    );
  }

  const wowDir = candidateWowDir ? normalizeWowForeverDir(candidateWowDir) : "";
  const wowConfig = wowDir
    ? readJsonConfigFile(path.join(wowDir, ".hearth-and-trail-watcher.json"))
    : {};

  const rawApiUrl = (
    cliApiUrl ??
    env.HAT_API_URL ??
    wowConfig.apiUrl ??
    homeConfig.apiUrl ??
    DEFAULT_API_URL
  ).trim();
  const apiUrl = rawApiUrl.replace(/\/+$/, "");

  const tokenRaw = cliToken ?? env.HAT_SYNC_TOKEN ?? wowConfig.token ?? homeConfig.token ?? null;
  const token = tokenRaw && tokenRaw.trim().length > 0 ? tokenRaw.trim() : null;

  return {
    wowDir,
    apiUrl,
    token,
    once: cliOnce,
    dryRun: cliDryRun,
    uploadScreenshots:
      !cliNoScreenshots &&
      (wowConfig.uploadScreenshots ?? homeConfig.uploadScreenshots ?? true),
    debounceMs: parsePositiveInt(
      cliDebounceMs ?? env.HAT_DEBOUNCE_MS,
      wowConfig.debounceMs ?? homeConfig.debounceMs ?? 1500,
    ),
    maxBackups: Math.min(
      50,
      parsePositiveInt(
        cliMaxBackups ?? env.HAT_MAX_BACKUPS,
        wowConfig.maxBackups ?? homeConfig.maxBackups ?? 10,
      ),
    ),
    retryIntervalMs: wowConfig.retryIntervalMs ?? homeConfig.retryIntervalMs ?? 30_000,
    help,
  };
}
