"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  Skull,
  Sparkles,
  Swords,
  Upload,
} from "lucide-react";
import {
  ExportCodecError,
  decodeChronicleExport,
  getMockLevel60ExportString,
  type DecodedChronicleExport,
} from "@hearth-and-trail/shared/export-codec";
import { ChronicleWorkspaceClient } from "@/components/chronicle/chronicle-workspace-client";
import {
  buildWorkspaceFromImportPayload,
  computeImportSummaryStats,
} from "@/lib/chronicle/import-adapter";

interface ShareResult {
  shortId: string;
  sharePath: string;
  realmPath: string;
  deduplicated: boolean;
}

export function ImportClient() {
  const [rawInput, setRawInput] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareResult, setShareResult] = useState<ShareResult | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const parseOutcome = useMemo<{
    decoded: DecodedChronicleExport | null;
    error: string | null;
  }>(() => {
    const trimmed = rawInput.trim();
    if (!trimmed) return { decoded: null, error: null };
    try {
      return { decoded: decodeChronicleExport(trimmed), error: null };
    } catch (err) {
      return {
        decoded: null,
        error:
          err instanceof ExportCodecError
            ? err.message
            : "Could not decode export string.",
      };
    }
  }, [rawInput]);

  const previewData = useMemo(() => {
    if (!parseOutcome.decoded) return null;
    const summary = computeImportSummaryStats(parseOutcome.decoded.payload);
    const workspace = buildWorkspaceFromImportPayload(parseOutcome.decoded.payload, {
      importId: shareResult?.shortId ?? "preview",
      sharePath: shareResult?.sharePath ?? "/import",
    });
    return { workspace, summary };
  }, [parseOutcome.decoded, shareResult]);

  function handleLoadSample() {
    setShareResult(null);
    setShareError(null);
    setRawInput(getMockLevel60ExportString());
  }

  async function handleCreateShareLink() {
    if (!parseOutcome.decoded || sharing) return;
    setSharing(true);
    setShareError(null);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exportString: rawInput.trim() }),
      });
      const json = (await res.json()) as ShareResult & { error?: string };
      if (!res.ok) {
        setShareError(json.error ?? "Failed to create shareable link.");
        return;
      }
      setShareResult(json);
    } catch {
      setShareError("Network error while saving share link.");
    } finally {
      setSharing(false);
    }
  }

  async function copyFullUrl(path: string) {
    try {
      const fullUrl =
        typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedPath(path);
      setTimeout(() => setCopiedPath((prev) => (prev === path ? null : prev)), 2000);
    } catch {
      // Clipboard API may be blocked in insecure contexts
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="rounded-2xl border border-[var(--border-brass)]/45 bg-[var(--bg-surface)]/95 p-6 shadow-xl">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)]/40 bg-[var(--bg-canvas)] px-3 py-1 text-[11px] font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
              <Upload className="h-3.5 w-3.5" />
              Zero-Friction Import
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              Import a Forever Chronicle
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Run <code className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-xs text-[var(--accent-gold)]">/ht export</code> in-game, press{" "}
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px]">Ctrl+C</kbd>, and paste the{" "}
              <code className="font-mono text-xs text-[var(--text-primary)]">HT1:...</code> string below. No account required to preview or share your Level 1–60 map trail.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/15"
          >
            <Play className="h-3.5 w-3.5" />
            Load Lv 1–60 Sample Journey
          </button>
        </div>

        <div className="mt-5">
          <label
            htmlFor="hat-import-string"
            className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Chronicle Export String (<code className="font-mono">HT1:...</code>)
          </label>
          <textarea
            id="hat-import-string"
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              setShareResult(null);
              setShareError(null);
            }}
            rows={4}
            placeholder="Paste your HT1:... export string here, or click 'Load Lv 1–60 Sample Journey' to try it immediately..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--border-brass)] focus:outline-none"
          />
        </div>

        {parseOutcome.error && (
          <div className="mt-3 rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
            {parseOutcome.error}
          </div>
        )}

        {parseOutcome.decoded && previewData && (
          <div className="mt-4 flex flex-col gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div>
                <span className="text-[var(--text-secondary)]">Character: </span>
                <strong className="text-[var(--accent-gold)]">
                  {parseOutcome.decoded.payload.meta.name}
                </strong>{" "}
                <span className="text-[var(--text-secondary)]">
                  (Lv {previewData.workspace.character.currentLevel} •{" "}
                  {parseOutcome.decoded.payload.meta.realm ??
                    parseOutcome.decoded.payload.meta.region.toUpperCase()})
                </span>
              </div>
              <div className="inline-flex items-center gap-1 text-[var(--text-primary)]">
                <Swords className="h-3.5 w-3.5 text-amber-400" />
                {previewData.summary.bossKills} boss kills
              </div>
              <div className="inline-flex items-center gap-1 text-[var(--text-primary)]">
                <Skull className="h-3.5 w-3.5 text-red-400" />
                {previewData.summary.totalDeaths} deaths
              </div>
              {previewData.summary.topLootName && (
                <div className="inline-flex items-center gap-1 text-purple-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {previewData.summary.topLootName}
                </div>
              )}
              <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                {parseOutcome.decoded.stats.eventCount} events •{" "}
                {(parseOutcome.decoded.stats.encodedBytes / 1024).toFixed(1)} KB compressed (
                {(parseOutcome.decoded.stats.rawBytes / 1024).toFixed(1)} KB raw)
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreateShareLink}
              disabled={sharing}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#0b0e14] transition hover:brightness-110 disabled:opacity-60"
            >
              {sharing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Publishing...
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  Generate Shareable Link
                </>
              )}
            </button>
          </div>
        )}

        {shareError && (
          <div className="mt-3 rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
            {shareError}
          </div>
        )}

        {shareResult && (
          <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4 text-xs">
            <div className="font-semibold text-emerald-300">
              {shareResult.deduplicated
                ? "This Chronicle export is already published — share links ready:"
                : "Shareable Forever Chronicle created!"}
            </div>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {[
                { label: "Permanent Share Link", path: shareResult.sharePath },
                { label: "Realm / Character Link", path: shareResult.realmPath },
              ].map((link) => (
                <div
                  key={link.path}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
                >
                  <span className="text-[11px] text-[var(--text-secondary)]">{link.label}:</span>
                  <Link
                    href={link.path}
                    className="font-mono text-[var(--accent-gold)] hover:underline"
                  >
                    {link.path}
                  </Link>
                  <button
                    type="button"
                    onClick={() => copyFullUrl(link.path)}
                    aria-label={`Copy ${link.label}`}
                    className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {copiedPath === link.path ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <Link
                    href={link.path}
                    aria-label={`Open ${link.label}`}
                    className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {previewData && (
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
              Interactive Preview
            </h2>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Scrub the bottom timeline dock to replay Level 1 →{" "}
              {previewData.workspace.character.currentLevel}
            </span>
          </div>
          <ChronicleWorkspaceClient
            key={previewData.workspace.character.id + ":" + previewData.workspace.events.length}
            initialData={previewData.workspace}
          />
        </div>
      )}
    </div>
  );
}
