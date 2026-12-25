"use client";

import { useState } from "react";
import { Download, KeyRound, Plus, Trash2 } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import { WATCHER_RELEASE_DOWNLOAD_URL } from "@/lib/downloads";
import { formatMediumDate } from "@/lib/format/wow";

export interface SyncTokenItem {
  id: string;
  label: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface SyncTokensSectionProps {
  initialTokens: SyncTokenItem[];
  onError: (msg: string | null) => void;
}

export function SyncTokensSection({ initialTokens, onError }: SyncTokensSectionProps) {
  const [tokens, setTokens] = useState<SyncTokenItem[]>(initialTokens);
  const [newTokenLabel, setNewTokenLabel] = useState("Windows Gaming PC");
  const [rawTokenOnce, setRawTokenOnce] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    if (!newTokenLabel.trim()) return;
    onError(null);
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
        onError(data.error ?? "Failed to create sync token.");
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
    onError(null);
    const res = await fetch(`/api/tokens?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      onError("Failed to revoke sync token.");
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
            <CopyButton
              text={rawTokenOnce}
              label="Copy Token"
              copiedLabel="Copied"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
            />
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
                <span
                  suppressHydrationWarning
                  className="ml-3 font-mono-tabular text-[11px] text-[var(--text-secondary)]"
                >
                  Created {formatMediumDate(tok.createdAt)}
                  {tok.lastUsedAt
                    ? ` • Last used ${formatMediumDate(tok.lastUsedAt)}`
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
            href={WATCHER_RELEASE_DOWNLOAD_URL}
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
  );
}
