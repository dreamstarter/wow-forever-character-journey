"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import {
  formatClassName,
  getChronicleSharePath,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";

export interface SyncTokenItem {
  id: string;
  label: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface SettingsClientProps {
  isAuthenticated: boolean;
  email: string | null;
  bnetBattletag: string | null;
  initialCharacters: RosterCharacterSummary[];
  initialTokens: SyncTokenItem[];
}

export function SettingsClient({
  isAuthenticated,
  email,
  bnetBattletag,
  initialCharacters,
  initialTokens,
}: SettingsClientProps) {
  const [characters, setCharacters] = useState<RosterCharacterSummary[]>(initialCharacters);
  const [tokens, setTokens] = useState<SyncTokenItem[]>(initialTokens);
  const [newTokenLabel, setNewTokenLabel] = useState("Windows Gaming PC");
  const [rawTokenOnce, setRawTokenOnce] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  const [togglingCharId, setTogglingCharId] = useState<string | null>(null);
  const [confirmDeleteCharId, setConfirmDeleteCharId] = useState<string | null>(null);
  const [deletingCharId, setDeletingCharId] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10">
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Account &amp; Privacy Settings
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            Sign in to link your Battle.net account, toggle public Chronicles, and manage
            Personal Sync Tokens.
          </p>
          <Link
            href="/login?next=/settings"
            className="mt-6 inline-flex rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-gold)]"
          >
            Sign In to Continue
          </Link>
        </div>
      </main>
    );
  }

  async function togglePublic(char: RosterCharacterSummary) {
    setErrorBanner(null);
    setTogglingCharId(char.id);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(char.region)}/${encodeURIComponent(char.slug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPublic: !char.isPublic }),
        },
      );
      const data = (await res.json()) as {
        error?: string;
        character?: { isPublic: boolean };
      };
      if (!res.ok) {
        setErrorBanner(data.error ?? "Failed to update character visibility.");
        return;
      }
      setCharacters((prev) =>
        prev.map((item) =>
          item.id === char.id
            ? { ...item, isPublic: data.character?.isPublic ?? !char.isPublic }
            : item,
        ),
      );
    } finally {
      setTogglingCharId(null);
    }
  }

  async function removeCharacter(char: RosterCharacterSummary) {
    setErrorBanner(null);
    setDeletingCharId(char.id);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(char.region)}/${encodeURIComponent(char.slug)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorBanner(data.error ?? "Failed to remove character.");
        return;
      }
      setCharacters((prev) => prev.filter((item) => item.id !== char.id));
      setConfirmDeleteCharId(null);
    } finally {
      setDeletingCharId(null);
    }
  }

  async function copyShareUrl(char: RosterCharacterSummary) {
    const path = getChronicleSharePath(char);
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedShareId(char.id);
      setTimeout(() => setCopiedShareId((p) => (p === char.id ? null : p)), 2000);
    } catch {
      // ignore
    }
  }

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    if (!newTokenLabel.trim()) return;
    setErrorBanner(null);
    setTokenBusy(true);
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newTokenLabel.trim() }),
      });
      const data = (await res.json()) as {
        error?: string;
        token?: { id: string; label: string; createdAt: string };
        rawToken?: string;
      };
      if (!res.ok || !data.token || !data.rawToken) {
        setErrorBanner(data.error ?? "Failed to create sync token.");
        return;
      }
      setRawTokenOnce(data.rawToken);
      setTokens((prev) => [
        {
          id: data.token!.id,
          label: data.token!.label,
          createdAt: data.token!.createdAt,
          lastUsedAt: null,
          revokedAt: null,
        },
        ...prev,
      ]);
      setNewTokenLabel("");
    } finally {
      setTokenBusy(false);
    }
  }

  async function revokeToken(id: string) {
    setErrorBanner(null);
    const res = await fetch(`/api/tokens?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setErrorBanner("Failed to revoke sync token.");
      return;
    }
    const data = (await res.json()) as { revoked?: { id: string; revokedAt: string } };
    setTokens((prev) =>
      prev.map((tok) =>
        tok.id === id
          ? { ...tok, revokedAt: data.revoked?.revokedAt ?? new Date().toISOString() }
          : tok,
      ),
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-8 border-b border-[var(--border-subtle)] pb-6">
        <span className="font-mono-tabular text-xs tracking-widest text-[var(--accent-gold)] uppercase">
          Account &amp; Privacy
        </span>
        <h1 className="mt-1.5 font-display text-3xl font-bold text-[var(--text-primary)]">
          Chronicle Settings
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Signed in as{" "}
          <span className="font-mono-tabular text-[var(--text-primary)]">
            {email ?? "Authenticated Explorer"}
          </span>
        </p>
      </header>

      {errorBanner && (
        <div className="mb-6 rounded-xl border border-red-700/70 bg-red-950/40 px-4 py-3 text-xs text-red-200">
          {errorBanner}
        </div>
      )}

      <div className="space-y-8">
        {/* 1. Battle.net Connection & Addon Download */}
        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Battle.net Identity
              </h2>
              <ShieldCheck
                className={`h-5 w-5 ${
                  bnetBattletag ? "text-sky-400" : "text-[var(--text-secondary)]"
                }`}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Linking Battle.net verifies character ownership (unlocking canonical{" "}
              <code className="text-[var(--accent-gold)]">/c/[region]/[slug]</code> public URLs)
              and discovers your WoW: Forever roster.
            </p>
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
              <span className="text-[var(--text-secondary)]">Linked BattleTag: </span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {bnetBattletag ?? "Not linked"}
              </span>
            </div>
            <div className="mt-4">
              <Link
                href="/api/auth/battlenet/connect"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {bnetBattletag ? "Refresh Battle.net Roster" : "Connect Battle.net Account"}
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                HearthAndTrail Addon
              </h2>
              <Download className="h-5 w-5 text-[var(--accent-gold)]" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Zero-UI collector for WoW: Forever 1.60.1 (Patch 12.0). Extract into{" "}
              <code className="text-[var(--text-primary)]">
                _forever_\Interface\AddOns\HearthAndTrail\
              </code>{" "}
              and verify in-game with{" "}
              <code className="text-[var(--accent-gold)]">/hat status</code>.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <a
                href="/downloads/HearthAndTrail.zip"
                download="HearthAndTrail.zip"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                <Download className="h-3.5 w-3.5" />
                Download HearthAndTrail.zip
              </a>
              <Link
                href="/sync"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
              >
                Open Sync Center
              </Link>
            </div>
          </div>
        </section>

        {/* 2. Per-Character Privacy & Public Chronicle Sharing */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Character Visibility &amp; Public Chronicles
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Private chronicles are protected by Supabase RLS and only visible to you. Battle.net
            verified heroes share via{" "}
            <code className="text-[var(--text-primary)]">/c/[region]/[slug]</code>; Level 1–9 or
            unverified heroes share cleanly via{" "}
            <code className="text-[var(--text-primary)]">/c/s/[share_id]</code>.
          </p>

          {characters.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
              No characters synced yet. Visit{" "}
              <Link href="/sync" className="text-[var(--accent-gold)] underline">
                Sync Center
              </Link>{" "}
              to upload SavedVariables.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--border-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50">
              {characters.map((char) => {
                const badge = getRulesetBadge(char.rulesetSlug);
                const sharePath = getChronicleSharePath(char);
                return (
                  <div
                    key={char.id}
                    className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/c/${char.region}/${char.slug}`}
                          className="font-display text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-gold)]"
                        >
                          {char.firstName} {char.surname}
                        </Link>
                        <span
                          className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: badge.bg,
                            color: badge.text,
                            borderColor: badge.border,
                          }}
                        >
                          {badge.label}
                        </span>
                        <span
                          className="text-xs font-medium"
                          style={{ color: getClassColor(char.classFile) }}
                        >
                          Lv {char.currentLevel} {formatClassName(char.classFile)}
                        </span>
                      </div>
                      <p className="mt-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                        Share URL: {sharePath}{" "}
                        {char.bnetVerifiedOwner
                          ? "(Canonical Verified)"
                          : "(Share ID — unverified / < Lv 10)"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={togglingCharId === char.id}
                        onClick={() => togglePublic(char)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                          char.isPublic
                            ? "border-emerald-700/70 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/50"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {char.isPublic ? (
                          <>
                            <Globe className="h-3.5 w-3.5" />
                            <span>Public</span>
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5" />
                            <span>Private</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => copyShareUrl(char)}
                        disabled={!char.isPublic}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {copiedShareId === char.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>

                      {confirmDeleteCharId === char.id ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingCharId === char.id}
                            onClick={() => removeCharacter(char)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-600 bg-red-900/70 px-2.5 py-1.5 text-xs font-semibold text-red-100"
                          >
                            {deletingCharId === char.id ? "Removing..." : "Confirm Remove"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCharId(null)}
                            className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCharId(char.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-900/50 bg-red-950/25 px-2.5 py-1.5 text-xs text-red-200 transition hover:bg-red-900/45"
                          title="Remove character"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Personal Sync Tokens (for CLI / Phase 4 watcher) */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[var(--accent-gold)]" />
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Personal Sync Tokens
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Issue revocable <code className="text-[var(--accent-gold)]">hat_sync_...</code> Bearer
            tokens for automated CLI / background watcher syncing without browser cookies.
          </p>

          <form onSubmit={createToken} className="mt-4 flex flex-wrap gap-2.5">
            <input
              type="text"
              value={newTokenLabel}
              onChange={(e) => setNewTokenLabel(e.target.value)}
              maxLength={80}
              placeholder="Device label (e.g. Home Gaming Rig)"
              className="min-w-60 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-brass)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={tokenBusy || !newTokenLabel.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Generate Token
            </button>
          </form>

          {rawTokenOnce && (
            <div className="mt-4 rounded-xl border border-amber-600/60 bg-amber-950/30 p-4">
              <p className="text-xs font-semibold text-amber-200">
                Copy your Personal Sync Token now — it will never be displayed again:
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="flex-1 break-all rounded bg-black/60 px-3 py-2 font-mono-tabular text-xs text-[var(--accent-gold)]">
                  {rawTokenOnce}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(rawTokenOnce);
                    setCopiedToken(true);
                    setTimeout(() => setCopiedToken(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
                >
                  {copiedToken ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Token
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50">
            {tokens.length === 0 ? (
              <p className="p-4 text-xs text-[var(--text-secondary)]">
                No Personal Sync Tokens issued yet.
              </p>
            ) : (
              tokens.map((tok) => (
                <div
                  key={tok.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div>
                    <span
                      className={`font-medium ${
                        tok.revokedAt
                          ? "text-[var(--text-secondary)] line-through"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {tok.label}
                    </span>
                    <span className="ml-3 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      Created {new Date(tok.createdAt).toLocaleDateString()}
                      {tok.lastUsedAt
                        ? ` • Last used ${new Date(tok.lastUsedAt).toLocaleDateString()}`
                        : " • Never used"}
                    </span>
                  </div>

                  {tok.revokedAt ? (
                    <span className="rounded bg-red-950/50 px-2 py-0.5 text-[10px] text-red-300">
                      Revoked
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => revokeToken(tok.id)}
                      className="inline-flex items-center gap-1 rounded border border-red-900/50 bg-red-950/25 px-2.5 py-1 text-[11px] text-red-200 transition hover:bg-red-900/45"
                    >
                      <Trash2 className="h-3 w-3" />
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="mt-5 rounded-lg border border-[var(--border-brass)]/50 bg-[var(--bg-canvas)] p-4 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">
                  Windows Background Sync Watcher (Standalone App — No Git/Node Required)
                </div>
                <p className="mt-1 max-w-2xl text-[var(--text-secondary)]">
                  Includes the standalone Windows <code className="text-[var(--text-primary)]">.exe</code>{" "}
                  and the bundled <code className="text-[var(--text-primary)]">HearthAndTrail</code>{" "}
                  WoW addon:
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-[var(--text-secondary)]">
                  <li>Download and extract the zip anywhere on your PC.</li>
                  <li>
                    Double-click{" "}
                    <code className="text-[var(--accent-gold)]">HearthAndTrail-SyncWatcher.exe</code>.
                  </li>
                  <li>
                    Pick your WoW <code className="text-[var(--text-primary)]">_forever_</code> folder
                    on any drive, choose your backup folder, paste your{" "}
                    <code className="text-[var(--accent-gold)]">hat_sync_...</code> token, and
                    optionally enable Windows auto-start.
                  </li>
                </ol>
              </div>
              <a
                href="https://github.com/dreamstarter/wow-forever-character-journey/releases/latest/download/HearthAndTrail-SyncWatcher-win64.zip"
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                <Download className="h-3.5 w-3.5" />
                Download Windows Sync Watcher (.zip)
              </a>
            </div>
            <details className="mt-3 border-t border-[var(--border-subtle)]/70 pt-2.5">
              <summary className="cursor-pointer text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                Developer / Repo CLI Command
              </summary>
              <pre className="mt-2 overflow-x-auto rounded bg-black/60 px-3 py-2 font-mono-tabular text-[11px] text-[var(--accent-gold)]">
                {`.\\scripts\\start-sync-watcher.ps1 -Token "<your hat_sync_... token>"`}
              </pre>
            </details>
          </div>
        </section>
      </div>
    </main>
  );
}
