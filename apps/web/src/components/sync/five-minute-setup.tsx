"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FolderSearch,
  KeyRound,
  Sparkles,
  Terminal,
} from "lucide-react";
import { PLATFORM_COMPAT } from "@hearth-and-trail/shared/compat";
import {
  ADDON_DIRECT_DOWNLOAD_URL,
  CURSEFORGE_ADDON_URL,
  WATCHER_RELEASE_DOWNLOAD_URL,
} from "@/lib/downloads";

export interface FiveMinuteSetupCharacter {
  id: string;
  shareId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  currentLevel: number;
  isPublic: boolean;
  bnetVerifiedOwner: boolean;
  counts: {
    events: number;
    snapshots: number;
    screenshots: number;
  };
}

export interface FiveMinuteSetupProps {
  isAuthenticated: boolean;
  addonInstalled: boolean | null;
  addonVersion: string | null;
  characters: FiveMinuteSetupCharacter[];
  previewCharacterNames: string[];
  hasActiveToken: boolean;
  hasWatcherActivity: boolean;
  fsaSupported: boolean;
  onTriggerBrowserScan: () => void;
}

const STORAGE_HAT_STATUS_KEY = "hat_setup_hat_status_confirmed";
const STORAGE_SYNC_MODE_KEY = "hat_setup_sync_mode";
const STORAGE_STARTER_CHAR_KEY = "hat_setup_starter_char_id";

export function FiveMinuteSetup({
  isAuthenticated,
  addonInstalled,
  addonVersion,
  characters,
  previewCharacterNames,
  hasActiveToken,
  hasWatcherActivity,
  fsaSupported,
  onTriggerBrowserScan,
}: FiveMinuteSetupProps) {
  const hasChronicleData = characters.some(
    (c) => c.counts.events > 0 || c.counts.snapshots > 0,
  );

  const [collapsed, setCollapsed] = useState(hasChronicleData);
  const [hatStatusConfirmed, setHatStatusConfirmed] = useState(false);
  const [syncMode, setSyncMode] = useState<"browser" | "watcher">("browser");
  const [starterCharId, setStarterCharId] = useState<string>(
    characters[0]?.id ?? "",
  );

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_HAT_STATUS_KEY) === "1") {
        setHatStatusConfirmed(true);
      }
      const savedMode = window.localStorage.getItem(STORAGE_SYNC_MODE_KEY);
      if (savedMode === "browser" || savedMode === "watcher") {
        setSyncMode(savedMode);
      }
      const savedStarter = window.localStorage.getItem(STORAGE_STARTER_CHAR_KEY);
      if (savedStarter && characters.some((c) => c.id === savedStarter)) {
        setStarterCharId(savedStarter);
      } else if (characters[0]?.id) {
        setStarterCharId(characters[0].id);
      }
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  }, [characters]);

  const starterChar =
    characters.find((c) => c.id === starterCharId) ?? characters[0] ?? null;

  const step1Done = addonInstalled === true || hasChronicleData || hasWatcherActivity;
  const step2Done = hatStatusConfirmed || hasChronicleData;
  const step3Done =
    (syncMode === "browser" && (previewCharacterNames.length > 0 || hasChronicleData)) ||
    (syncMode === "watcher" && (hasActiveToken || hasWatcherActivity));
  const step4Done = Boolean(starterChar) || previewCharacterNames.length > 0;
  const step5Done = Boolean(
    starterChar && (starterChar.counts.events > 0 || starterChar.counts.snapshots > 0),
  );

  const completedCount = [step1Done, step2Done, step3Done, step4Done, step5Done].filter(
    Boolean,
  ).length;

  function toggleHatStatusConfirmed() {
    const next = !hatStatusConfirmed;
    setHatStatusConfirmed(next);
    try {
      window.localStorage.setItem(STORAGE_HAT_STATUS_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage error
    }
  }

  function handleSelectMode(nextMode: "browser" | "watcher") {
    setSyncMode(nextMode);
    try {
      window.localStorage.setItem(STORAGE_SYNC_MODE_KEY, nextMode);
    } catch {
      // Ignore storage error
    }
  }

  function handleSelectStarter(id: string) {
    setStarterCharId(id);
    try {
      window.localStorage.setItem(STORAGE_STARTER_CHAR_KEY, id);
    } catch {
      // Ignore storage error
    }
  }

  const starterHref = starterChar
    ? `/c/${starterChar.region.toLowerCase()}/${starterChar.slug}`
    : "/";

  return (
    <section className="rounded-xl border border-[var(--border-brass)]/50 bg-[var(--bg-surface)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-brass)]/50 bg-[var(--bg-elevated)] text-[var(--accent-gold)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Five-Minute Setup Checklist
              </h2>
              <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--accent-gold)]">
                {completedCount}/5 Complete
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Install addon or watcher, confirm <code className="text-[var(--text-primary)]">/hat status</code>, choose sync mode, and open your first Chronicle.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {step5Done && starterChar && (
            <Link
              href={starterHref}
              className="hat-btn-gold rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              Open {starterChar.firstName}&apos;s Chronicle →
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
          >
            {collapsed ? (
              <>
                Expand <ChevronDown className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Collapse <ChevronUp className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <ol className="mt-5 grid gap-3 md:grid-cols-5">
          {/* Step 1 */}
          <li className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[var(--accent-gold)] uppercase">
                  Step 1
                </span>
                {step1Done && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                Install Addon or Watcher
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {addonInstalled
                  ? `Detected v${addonVersion ?? PLATFORM_COMPAT.addonVersion} in Interface/AddOns.`
                  : "Extract HearthAndTrail into _forever_/Interface/AddOns or run the Windows Watcher wizard."}
              </p>
            </div>
            <div className="mt-3 flex flex-col gap-1.5">
              <a
                href={CURSEFORGE_ADDON_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[#f16436]/55 bg-[#f16436]/15 px-2 py-1 text-[11px] font-semibold text-[#ffbfa8] transition hover:border-[#f16436]/80 hover:bg-[#f16436]/25"
              >
                <ExternalLink className="h-3 w-3" /> Install via CurseForge
              </a>
              <a
                href={ADDON_DIRECT_DOWNLOAD_URL}
                download
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[var(--border-brass)]/50 bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)]"
              >
                <Download className="h-3 w-3" /> Addon .zip
              </a>
              <a
                href={WATCHER_RELEASE_DOWNLOAD_URL}
                className="inline-flex items-center justify-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Terminal className="h-3 w-3" /> Watcher .zip
              </a>
            </div>
          </li>

          {/* Step 2 */}
          <li className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[var(--accent-gold)] uppercase">
                  Step 2
                </span>
                {step2Done && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                Confirm /hat status
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Log in to WoW: Forever, run <code className="text-[var(--text-primary)]">/hat status</code>, then <code className="text-[var(--text-primary)]">/reload</code> once to write SavedVariables.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleHatStatusConfirmed}
              className={`mt-3 rounded border px-2 py-1 text-[11px] font-medium transition ${
                step2Done
                  ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-brass)]"
              }`}
            >
              {step2Done ? "Confirmed in Game ✓" : "Mark Confirmed"}
            </button>
          </li>

          {/* Step 3 */}
          <li className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[var(--accent-gold)] uppercase">
                  Step 3
                </span>
                {step3Done && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                Choose Sync Mode
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => handleSelectMode("browser")}
                  className={`rounded border px-2 py-1 text-[10px] font-medium ${
                    syncMode === "browser"
                      ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                  }`}
                >
                  Browser
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectMode("watcher")}
                  className={`rounded border px-2 py-1 text-[10px] font-medium ${
                    syncMode === "watcher"
                      ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                  }`}
                >
                  Watcher
                </button>
              </div>
              <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
                {syncMode === "browser"
                  ? "Scan your _forever_ folder directly in this browser."
                  : "Auto-sync & keep 10 rolling .bak copies in Windows."}
              </p>
            </div>
            {syncMode === "browser" ? (
              <button
                type="button"
                onClick={onTriggerBrowserScan}
                disabled={!fsaSupported}
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded border border-[var(--border-brass)]/50 bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
              >
                <FolderSearch className="h-3 w-3" />
                {fsaSupported ? "Pick _forever_ Folder" : "Use Dropzone Below"}
              </button>
            ) : (
              <Link
                href="/settings"
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded border border-[var(--border-brass)]/50 bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)]"
              >
                <KeyRound className="h-3 w-3" />
                {hasActiveToken ? "View Sync Token" : "Generate Token"}
              </Link>
            )}
          </li>

          {/* Step 4 */}
          <li className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[var(--accent-gold)] uppercase">
                  Step 4
                </span>
                {step4Done && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                Starter Character
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {characters.length > 0
                  ? "Choose which synced hero opens first."
                  : previewCharacterNames.length > 0
                    ? `Previewed: ${previewCharacterNames[0]}. Click Sync to Chronicle below.`
                    : "Sync at least one character to unlock your Chronicle."}
              </p>
            </div>
            {characters.length > 0 ? (
              <select
                aria-label="Starter Character"
                value={starterChar?.id ?? ""}
                onChange={(e) => handleSelectStarter(e.target.value)}
                className="mt-3 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.firstName} {c.surname} (Lv {c.currentLevel})
                  </option>
                ))}
              </select>
            ) : (
              <span className="mt-3 rounded border border-dashed border-[var(--border-subtle)] px-2 py-1 text-center font-mono text-[10px] text-[var(--text-secondary)]">
                Awaiting first sync
              </span>
            )}
          </li>

          {/* Step 5 */}
          <li className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[var(--accent-gold)] uppercase">
                  Step 5
                </span>
                {step5Done && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                Confirm Chronicle
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {starterChar
                  ? `${starterChar.counts.events} events • ${starterChar.counts.snapshots} snapshots live in cloud.`
                  : "Verify events, map pins, and gear appeared in your Chronicle."}
              </p>
            </div>
            {!isAuthenticated ? (
              <Link
                href="/login?next=/sync"
                className="mt-3 rounded border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-2 py-1 text-center text-[11px] font-semibold text-[var(--accent-gold)]"
              >
                Sign In First →
              </Link>
            ) : starterChar ? (
              <Link
                href={starterHref}
                className="hat-btn-gold mt-3 rounded px-2 py-1 text-center text-[11px] font-semibold"
              >
                Open Chronicle →
              </Link>
            ) : (
              <span className="mt-3 rounded border border-dashed border-[var(--border-subtle)] px-2 py-1 text-center font-mono text-[10px] text-[var(--text-secondary)]">
                Sync below to verify
              </span>
            )}
          </li>
        </ol>
      )}
    </section>
  );
}
