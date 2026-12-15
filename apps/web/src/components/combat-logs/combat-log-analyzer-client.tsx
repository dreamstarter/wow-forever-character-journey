"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  FileText,
  FlaskConical,
  HeartPulse,
  Lock,
  ScrollText,
  ShieldAlert,
  Skull,
  Swords,
  Upload,
} from "lucide-react";
import {
  CombatLogAnalyzer,
  generateSampleCombatLog,
  type CombatLogAnalysisResult,
  type EncounterSummary,
} from "@hearth-and-trail/shared/combat-log";
import type {
  WorkerInputMessage,
  WorkerOutputMessage,
} from "@/workers/combat-log.worker";

interface ProgressState {
  bytesRead: number;
  totalBytes: number;
  linesParsed: number;
  encountersFound: number;
}

const CHUNK_BYTES = 2 * 1024 * 1024;

function formatNumber(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDurationSec(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem}s` : `${rem}s`;
}

function outcomeBadgeClass(outcome: EncounterSummary["outcome"]): string {
  if (outcome === "kill") {
    return "border-emerald-600/60 bg-emerald-950/50 text-emerald-300";
  }
  if (outcome === "wipe") {
    return "border-red-600/60 bg-red-950/60 text-red-300";
  }
  return "border-slate-600/60 bg-slate-900/60 text-slate-300";
}

export function CombatLogAnalyzerClient() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [analysis, setAnalysis] = useState<CombatLogAnalysisResult | null>(null);
  const [selectedEncounterId, setSelectedEncounterId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedEncounter = useMemo(() => {
    if (!analysis || analysis.encounters.length === 0) return null;
    if (selectedEncounterId) {
      const match = analysis.encounters.find((e) => e.id === selectedEncounterId);
      if (match) return match;
    }
    return analysis.encounters[0] ?? null;
  }, [analysis, selectedEncounterId]);

  const runMainThreadFallback = useCallback(
    async (input: { kind: "file"; file: File } | { kind: "text"; text: string }) => {
      const analyzer = new CombatLogAnalyzer();

      if (input.kind === "text") {
        analyzer.feedChunk(input.text);
        return analyzer.finalize();
      }

      const { file } = input;
      const totalBytes = file.size;
      let offset = 0;

      while (offset < totalBytes) {
        const end = Math.min(offset + CHUNK_BYTES, totalBytes);
        const sliceText = await file.slice(offset, end).text();
        analyzer.feedChunk(sliceText);
        offset = end;

        setProgress({
          bytesRead: offset,
          totalBytes,
          linesParsed: analyzer.getLinesParsed(),
          encountersFound: analyzer.getEncounterCount(),
        });

        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      return analyzer.finalize();
    },
    [],
  );

  const analyzeInput = useCallback(
    async (
      label: string,
      input: { kind: "file"; file: File } | { kind: "text"; text: string },
    ) => {
      setErrorMsg(null);
      setAnalyzing(true);
      setFileName(label);
      setProgress({
        bytesRead: 0,
        totalBytes: input.kind === "file" ? input.file.size : input.text.length,
        linesParsed: 0,
        encountersFound: 0,
      });

      const applyResult = (result: CombatLogAnalysisResult) => {
        setAnalysis(result);
        setSelectedEncounterId(result.encounters[0]?.id ?? null);
        setAnalyzing(false);
      };

      try {
        if (typeof Worker !== "undefined") {
          const worker = new Worker(
            new URL("../../workers/combat-log.worker.ts", import.meta.url),
            { type: "module" },
          );

          const result = await new Promise<CombatLogAnalysisResult>((resolve, reject) => {
            worker.onmessage = (ev: MessageEvent<WorkerOutputMessage>) => {
              const msg = ev.data;
              if (msg.type === "progress") {
                setProgress({
                  bytesRead: msg.bytesRead,
                  totalBytes: msg.totalBytes,
                  linesParsed: msg.linesParsed,
                  encountersFound: msg.encountersFound,
                });
              } else if (msg.type === "done") {
                worker.terminate();
                resolve(msg.result);
              } else if (msg.type === "error") {
                worker.terminate();
                reject(new Error(msg.message));
              }
            };

            worker.onerror = () => {
              worker.terminate();
              reject(new Error("Worker failed to initialize"));
            };

            const payload: WorkerInputMessage =
              input.kind === "file"
                ? { type: "analyze-file", file: input.file }
                : { type: "analyze-text", text: input.text };
            worker.postMessage(payload);
          }).catch(() => runMainThreadFallback(input));

          applyResult(result);
          return;
        }

        const result = await runMainThreadFallback(input);
        applyResult(result);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to parse combat log.");
        setAnalyzing(false);
      }
    },
    [runMainThreadFallback],
  );

  function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    void analyzeInput(file.name, { kind: "file", file });
  }

  function handleLoadSample() {
    const sample = generateSampleCombatLog();
    void analyzeInput("Sample_Maraudon_Theradras.txt", { kind: "text", text: sample });
  }

  const pct =
    progress && progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.bytesRead / progress.totalBytes) * 100))
      : 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono-tabular text-xs tracking-widest text-[var(--accent-gold)] uppercase">
            <ScrollText className="h-3.5 w-3.5" />
            Local-Chunked Combat Log Analyzer
          </span>
          <h1 className="mt-1.5 font-display text-3xl font-bold text-[var(--text-primary)]">
            WoWCombatLog Post-Mortem &amp; DPS Breakdown
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
            Drop your <code className="text-[var(--accent-gold)]">Logs\WoWCombatLog.txt</code> file
            to extract boss encounters, 5-second DPS/HPS timelines, and Hardcore death recaps
            without uploading raw logs anywhere.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          disabled={analyzing}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-50"
        >
          <FlaskConical className="h-3.5 w-3.5" />
          Load Sample Classic Boss Log
        </button>
      </header>

      {/* Privacy Notice + Dropzone */}
      <section className="mb-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-emerald-700/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
          <Lock className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            <strong>100% Client-Side Streaming:</strong> Multi-hundred-MB logs are read in{" "}
            <code className="text-emerald-300">2 MB</code> local slices in your browser Web
            Worker. Raw combat log files never leave your computer.
          </span>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
            dragging
              ? "border-[var(--accent-gold)] bg-[var(--bg-elevated)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70"
          }`}
        >
          <Upload className="mb-3 h-8 w-8 text-[var(--accent-gold)]" />
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Drag &amp; drop <code className="text-[var(--accent-gold)]">WoWCombatLog.txt</code>{" "}
            here
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Found under{" "}
            <code>G:\World of Warcraft\_forever_\Logs\WoWCombatLog*.txt</code>
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={analyzing}
              className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
            >
              Choose Combat Log File
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.log,text/plain"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
          </div>

          {analyzing && progress && (
            <div className="mt-6 w-full max-w-md space-y-1.5 text-left">
              <div className="flex justify-between font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                <span>Streaming {fileName}...</span>
                <span>
                  {pct}% ({formatBytes(progress.bytesRead)} / {formatBytes(progress.totalBytes)})
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                <div
                  className="h-full bg-[var(--accent-gold)] transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                {formatNumber(progress.linesParsed)} lines • {progress.encountersFound} encounter(s)
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-700/70 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </section>

      {analysis && (
        <div className="space-y-8">
          {/* Top Summary Strip */}
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
                Log Source
              </div>
              <div className="mt-1 truncate font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {fileName}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
                Lines Parsed
              </div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[var(--text-primary)]">
                {formatNumber(analysis.linesParsed)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
                CLEU Events
              </div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-sky-300">
                {formatNumber(analysis.eventsRecognized)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
                Encounters Found
              </div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[var(--accent-gold)]">
                {analysis.encounters.length}
              </div>
            </div>
          </div>

          {analysis.encounters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-secondary)]">
              Parsed {formatNumber(analysis.linesParsed)} lines, but no damage, healing, or boss
              encounters were detected in this file.
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
              {/* Encounter Selector Sidebar */}
              <aside className="space-y-3">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Encounters ({analysis.encounters.length})
                </h2>
                <div className="space-y-2.5">
                  {analysis.encounters.map((enc) => {
                    const isActive = selectedEncounter?.id === enc.id;
                    return (
                      <button
                        key={enc.id}
                        type="button"
                        onClick={() => setSelectedEncounterId(enc.id)}
                        className={`w-full rounded-xl border p-3.5 text-left transition ${
                          isActive
                            ? "border-[var(--border-brass)] bg-[var(--bg-elevated)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-brass)]/50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-[var(--text-primary)]">{enc.title}</div>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${outcomeBadgeClass(
                              enc.outcome,
                            )}`}
                          >
                            {enc.outcome}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          <span>{formatDurationSec(enc.durationSeconds)}</span>
                          <span>• {formatNumber(enc.raidDps)} DPS</span>
                          {enc.deathRecaps.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-red-300">
                              <Skull className="h-3 w-3" />
                              {enc.deathRecaps.length}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>

              {/* Selected Encounter Detail */}
              {selectedEncounter && (
                <div className="space-y-6">
                  {/* Encounter Header Stats */}
                  <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                            {selectedEncounter.title}
                          </h3>
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${outcomeBadgeClass(
                              selectedEncounter.outcome,
                            )}`}
                          >
                            {selectedEncounter.outcome}
                          </span>
                        </div>
                        <p className="mt-1 font-mono-tabular text-xs text-[var(--text-secondary)]">
                          {selectedEncounter.startedAt} → {selectedEncounter.endedAt} (
                          {formatDurationSec(selectedEncounter.durationSeconds)})
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-4 font-mono-tabular text-xs">
                        <div>
                          <div className="text-[10px] text-[var(--text-secondary)] uppercase">
                            Total Damage
                          </div>
                          <div className="text-sm font-bold text-amber-300">
                            {formatNumber(selectedEncounter.totalDamage)} ({formatNumber(selectedEncounter.raidDps)}/s)
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[var(--text-secondary)] uppercase">
                            Effective Healing
                          </div>
                          <div className="text-sm font-bold text-emerald-300">
                            {formatNumber(selectedEncounter.totalHealing)} ({formatNumber(selectedEncounter.raidHps)}/s)
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 5-second DPS & HPS Timeline */}
                    <div className="mt-5">
                      <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                        <Activity className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                        5-Second DPS &amp; HPS Timeline
                      </h4>
                      {selectedEncounter.timeline.length === 0 ? (
                        <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                          No timeline buckets recorded.
                        </div>
                      ) : (
                        <div className="h-56 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={selectedEncounter.timeline}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                              <XAxis
                                dataKey="elapsedSeconds"
                                stroke="#94a3b8"
                                tick={{ fontSize: 11 }}
                                tickFormatter={(v) => `${v}s`}
                              />
                              <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: "#0b0e14",
                                  borderColor: "#263044",
                                  borderRadius: "8px",
                                  fontSize: "12px",
                                }}
                                labelFormatter={(v) => `T+${v}s`}
                              />
                              <Area
                                type="monotone"
                                dataKey="dps"
                                name="Raid DPS"
                                stroke="#d4af37"
                                fill="#d4af37"
                                fillOpacity={0.22}
                                strokeWidth={2}
                              />
                              <Area
                                type="monotone"
                                dataKey="hps"
                                name="Raid HPS"
                                stroke="#34d399"
                                fill="#34d399"
                                fillOpacity={0.18}
                                strokeWidth={2}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Hardcore Death Recaps */}
                  {selectedEncounter.deathRecaps.length > 0 && (
                    <section className="rounded-xl border border-red-800/60 bg-red-950/20 p-5">
                      <h4 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-red-200">
                        <ShieldAlert className="h-4 w-4 text-red-400" />
                        Death Recaps ({selectedEncounter.deathRecaps.length})
                      </h4>

                      <div className="space-y-4">
                        {selectedEncounter.deathRecaps.map((recap, idx) => (
                          <div
                            key={`${recap.victimGuid}-${idx}`}
                            className="rounded-lg border border-red-900/60 bg-[var(--bg-canvas)]/80 p-4"
                          >
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-red-950 pb-2">
                              <div className="flex items-center gap-2 text-sm font-semibold text-red-200">
                                <Skull className="h-4 w-4 text-red-400" />
                                <span>{recap.victimName}</span>
                                <span className="font-mono-tabular text-xs text-red-300/80">
                                  died at T+{recap.elapsedSeconds}s ({recap.occurredAt})
                                </span>
                              </div>
                              <div className="rounded bg-red-950/90 px-2 py-0.5 font-mono-tabular text-xs text-red-200">
                                Killing Blow: {recap.killerName} — {recap.killingAbility} (
                                {formatNumber(recap.killingAmount)})
                              </div>
                            </div>

                            {recap.events.length === 0 ? (
                              <p className="text-xs text-[var(--text-secondary)]">
                                No incoming hits or heals recorded in the final 10 seconds.
                              </p>
                            ) : (
                              <div className="space-y-1.5 font-mono-tabular text-xs">
                                {recap.events.map((ev, eIdx) => (
                                  <div
                                    key={eIdx}
                                    className={`flex flex-wrap items-center justify-between gap-2 rounded px-2.5 py-1 ${
                                      ev.kind === "damage"
                                        ? "bg-red-950/35 text-red-200"
                                        : "bg-emerald-950/30 text-emerald-200"
                                    }`}
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="text-[var(--text-secondary)]">
                                        T+{ev.elapsedSeconds}s
                                      </span>
                                      {ev.kind === "damage" ? (
                                        <Swords className="h-3 w-3 text-red-400" />
                                      ) : (
                                        <HeartPulse className="h-3 w-3 text-emerald-400" />
                                      )}
                                      <span className="font-semibold">{ev.sourceName}</span>
                                      <span className="text-[var(--text-secondary)]">
                                        {ev.abilityName}
                                      </span>
                                      {ev.critical && (
                                        <span className="rounded bg-amber-900/50 px-1 text-[10px] text-amber-200">
                                          CRIT
                                        </span>
                                      )}
                                    </div>
                                    <div>
                                      {ev.kind === "damage" ? "-" : "+"}
                                      {formatNumber(ev.amount)}
                                      {ev.overkill > 0 ? ` (${formatNumber(ev.overkill)} overkill)` : ""}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Combatant Breakdown Table */}
                  <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                    <h4 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
                      <FileText className="h-4 w-4 text-[var(--accent-gold)]" />
                      Combatant Breakdown
                    </h4>

                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[700px] text-left text-xs">
                        <thead className="border-b border-[var(--border-subtle)] text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
                          <tr>
                            <th className="py-2 pr-4">Combatant</th>
                            <th className="py-2 pr-4">Damage</th>
                            <th className="py-2 pr-4">DPS</th>
                            <th className="py-2 pr-4">Healing</th>
                            <th className="py-2 pr-4">HPS</th>
                            <th className="py-2 pr-4">Taken</th>
                            <th className="py-2 pr-4">Deaths</th>
                            <th className="py-2">Top Abilities</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]/70">
                          {selectedEncounter.combatants.slice(0, 20).map((unit) => (
                            <tr key={unit.guid} className="hover:bg-[var(--bg-elevated)]/30">
                              <td className="py-2.5 pr-4">
                                <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                                  <span>{unit.name}</span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                                      unit.isPlayer
                                        ? "bg-sky-950 text-sky-300"
                                        : "bg-slate-800 text-slate-300"
                                    }`}
                                  >
                                    {unit.isPlayer ? "Player" : "NPC"}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 pr-4 font-mono-tabular text-amber-200">
                                {formatNumber(unit.damageDone)}
                              </td>
                              <td className="py-2.5 pr-4 font-mono-tabular text-[var(--accent-gold)]">
                                {formatNumber(unit.dps)}
                              </td>
                              <td className="py-2.5 pr-4 font-mono-tabular text-emerald-300">
                                {formatNumber(unit.healingDone)}
                              </td>
                              <td className="py-2.5 pr-4 font-mono-tabular text-emerald-200">
                                {formatNumber(unit.hps)}
                              </td>
                              <td className="py-2.5 pr-4 font-mono-tabular text-rose-300">
                                {formatNumber(unit.damageTaken)}
                              </td>
                              <td className="py-2.5 pr-4 font-mono-tabular text-red-300">
                                {unit.deaths}
                              </td>
                              <td className="py-2.5 text-[11px] text-[var(--text-secondary)]">
                                {unit.topAbilities
                                  .slice(0, 3)
                                  .map((ab) => `${ab.name} (${formatNumber(ab.total)})`)
                                  .join(", ") || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
