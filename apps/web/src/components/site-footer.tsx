import Image from "next/image";
import Link from "next/link";
import { Compass, ExternalLink } from "lucide-react";
import {
  ADDON_DIRECT_DOWNLOAD_URL,
  CURSEFORGE_ADDON_URL,
  WATCHER_RELEASE_DOWNLOAD_URL,
} from "@/lib/downloads";

export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-[var(--border-subtle)] bg-[#080b10]/95">
      {/* Subtle oversized compass rose watermark */}
      <Compass
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -bottom-14 h-64 w-64 text-[var(--accent-gold)] opacity-[0.035]"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-5">
            <Link href="/" className="inline-flex items-center gap-3">
              <Image
                src="/brand/hearth-and-trail-icon.png"
                alt="Hearth and Trail"
                width={36}
                height={36}
                className="h-9 w-9 rounded-lg border border-[var(--border-brass)]/70 object-cover shadow-[0_0_16px_rgba(229,184,92,0.2)]"
              />
              <div>
                <div className="font-display text-base font-semibold tracking-wider text-[var(--accent-gold)]">
                  Hearth &amp; Trail
                </div>
                <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  WoW: Forever • MIT Open Source
                </div>
              </div>
            </Link>

            <p className="mt-3 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
              Cartographic journey atlas, 19-slot Time Machine paper-doll, Battle.net
              Forever Armory enrichment, and Hardcore Hall of the Fallen memorials.
            </p>
          </div>

          {/* Explore Column */}
          <div className="md:col-span-3">
            <h3 className="font-display text-xs font-semibold tracking-widest text-[var(--text-primary)] uppercase">
              Chronicle
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
              <li>
                <Link href="/" className="transition hover:text-[var(--accent-gold)]">
                  Roster &amp; Showcase
                </Link>
              </li>
              <li>
                <Link
                  href="/hall-of-the-fallen"
                  className="transition hover:text-red-300"
                >
                  Hall of the Fallen
                </Link>
              </li>
              <li>
                <Link
                  href="/compare"
                  className="transition hover:text-[var(--accent-gold)]"
                >
                  Compare Alts
                </Link>
              </li>
              <li>
                <Link
                  href="/combat-logs"
                  className="transition hover:text-[var(--accent-gold)]"
                >
                  Combat Log Analyzer
                </Link>
              </li>
              <li>
                <Link
                  href="/sync"
                  className="transition hover:text-[var(--accent-gold)]"
                >
                  Sync Center
                </Link>
              </li>
            </ul>
          </div>

          {/* Addon & Community Column */}
          <div className="md:col-span-4">
            <h3 className="font-display text-xs font-semibold tracking-widest text-[var(--text-primary)] uppercase">
              Addon &amp; Source
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
              <li>
                <a
                  href={CURSEFORGE_ADDON_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[#ffbfa8] transition hover:underline"
                >
                  <span>Install via CurseForge</span>
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>
              </li>
              <li>
                <a
                  href={WATCHER_RELEASE_DOWNLOAD_URL}
                  className="inline-flex items-center gap-1.5 text-[var(--accent-gold)] transition hover:underline"
                >
                  <span>Windows Sync Watcher + Addon (.zip)</span>
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
              </li>
              <li>
                <a
                  href={ADDON_DIRECT_DOWNLOAD_URL}
                  className="inline-flex items-center gap-1.5 transition hover:text-[var(--text-primary)]"
                >
                  <span>HearthAndTrail Addon Only (.zip)</span>
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/dreamstarter/wow-forever-character-journey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 transition hover:text-[var(--text-primary)]"
                >
                  <span>GitHub Repository</span>
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/dreamstarter/wow-forever-character-journey/blob/main/LICENSE"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 transition hover:text-[var(--text-primary)]"
                >
                  <span>MIT License</span>
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-5 text-[11px] text-[var(--text-secondary)]/80 sm:flex-row sm:items-center">
          <p>
            Not affiliated with Blizzard Entertainment. World of Warcraft and Warcraft are
            trademarks of Blizzard Entertainment, Inc.
          </p>
          <p className="font-mono-tabular">
            Hearth and Trail •{" "}
            <a
              href={CURSEFORGE_ADDON_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent-gold)] transition hover:underline"
            >
              CurseForge Project #1877080
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
