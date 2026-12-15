import Image from "next/image";
import Link from "next/link";
import {
  Compass,
  GitCompareArrows,
  RefreshCw,
  ScrollText,
  Settings,
  Skull,
} from "lucide-react";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";

export async function TopNav() {
  let user: { userId: string; email?: string } | null = null;
  try {
    user = await getOptionalSessionUser();
  } catch {
    user = null;
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-sm font-semibold tracking-wide text-[var(--accent-gold)]"
          >
            <Image
              src="/brand/hearth-and-trail-icon.png"
              alt="Hearth and Trail"
              width={28}
              height={28}
              className="h-7 w-7 rounded-md border border-[var(--border-brass)]/70 object-cover shadow-[0_0_12px_rgba(229,184,92,0.2)]"
              priority
            />
            <span className="font-display tracking-wider">Hearth &amp; Trail</span>
          </Link>

          <nav className="flex items-center gap-3 overflow-x-auto text-xs font-medium text-[var(--text-secondary)] sm:gap-4">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition hover:text-[var(--text-primary)]"
            >
              <Compass className="h-3.5 w-3.5 text-[var(--accent-gold)]/80" />
              <span>Roster</span>
            </Link>
            <Link
              href="/hall-of-the-fallen"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition hover:text-red-300"
            >
              <Skull className="h-3.5 w-3.5 text-red-400" />
              <span>Hall of the Fallen</span>
            </Link>
            <Link
              href="/compare"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition hover:text-[var(--accent-gold)]"
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Compare</span>
            </Link>
            <Link
              href="/combat-logs"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition hover:text-[var(--accent-gold)]"
            >
              <ScrollText className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Logs</span>
            </Link>
            <Link
              href="/sync"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition hover:text-[var(--accent-gold)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sync Center</span>
              <span className="sm:hidden">Sync</span>
            </Link>
            {user && (
              <Link
                href="/settings"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition hover:text-[var(--accent-gold)]"
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </Link>
            )}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 text-xs">
          {user ? (
            <>
              <span className="hidden max-w-[180px] truncate font-mono-tabular text-[var(--text-secondary)] xl:inline">
                {user.email ?? user.userId.slice(0, 8)}
              </span>
              <form action="/auth/signout" method="post" className="shrink-0">
                <button
                  type="submit"
                  className="shrink-0 whitespace-nowrap rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
                >
                  Sign Out
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/login?next=/"
              className="shrink-0 whitespace-nowrap rounded-md border border-[var(--border-brass)] bg-[var(--bg-surface)] px-3 py-1.5 font-medium text-[var(--accent-gold)] transition hover:bg-[var(--bg-elevated)]"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
