"use client";

import Link from "next/link";
import { ArrowRight, Compass, Download } from "lucide-react";
import {
  ADDON_DIRECT_DOWNLOAD_URL,
  WATCHER_RELEASE_DOWNLOAD_URL,
} from "@/lib/downloads";

export function PublicChronicleCta() {
  return (
    <aside className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-5 py-4 sm:px-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-brass)]/50 bg-[var(--bg-elevated)] text-[var(--accent-gold)]">
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Playing WoW: Forever? Chronicle your own journey
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs text-[var(--text-secondary)]">
              Install the lightweight Hearth &amp; Trail addon and standalone Windows Sync
              Watcher to automatically map every level-up, screenshot, loot drop, and
              Hardcore memory for your guild.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={WATCHER_RELEASE_DOWNLOAD_URL}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Windows Sync Watcher + Addon (.zip)</span>
          </a>

          <a
            href={ADDON_DIRECT_DOWNLOAD_URL}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span>Addon Only (.zip)</span>
          </a>

          <Link
            href="/sync"
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--accent-gold)]"
          >
            <span>Open Sync Center</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </aside>
  );
}
