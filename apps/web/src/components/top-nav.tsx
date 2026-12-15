import Link from "next/link";
import { Compass, RefreshCw, Settings, Skull } from "lucide-react";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";

export async function TopNav() {
  let user: { userId: string; email?: string } | null = null;
  try {
    user = await getOptionalSessionUser();
  } catch {
    user = null;
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-5 sm:gap-7">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-wide text-[var(--accent-gold)]"
          >
            <span className="inline-block h-2.5 w-2.5 rotate-45 border border-[var(--border-brass)] bg-[var(--accent-gold)]/25" />
            <span className="font-display tracking-wider">Hearth &amp; Trail</span>
          </Link>

          <nav className="flex items-center gap-3 text-xs font-medium text-[var(--text-secondary)] sm:gap-5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--text-primary)]"
            >
              <Compass className="h-3.5 w-3.5 text-[var(--accent-gold)]/80" />
              <span>Roster</span>
            </Link>
            <Link
              href="/hall-of-the-fallen"
              className="inline-flex items-center gap-1.5 transition hover:text-red-300"
            >
              <Skull className="h-3.5 w-3.5 text-red-400" />
              <span>Hall of the Fallen</span>
            </Link>
            <Link
              href="/sync"
              className="inline-flex items-center gap-1.5 transition hover:text-[var(--accent-gold)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sync Center</span>
              <span className="sm:hidden">Sync</span>
            </Link>
            {user && (
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 transition hover:text-[var(--accent-gold)]"
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          {user ? (
            <>
              <span className="hidden font-mono-tabular text-[var(--text-secondary)] md:inline">
                {user.email ?? user.userId.slice(0, 8)}
              </span>
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
                >
                  Sign Out
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/login?next=/"
              className="rounded-md border border-[var(--border-brass)] bg-[var(--bg-surface)] px-3 py-1.5 font-medium text-[var(--accent-gold)] transition hover:bg-[var(--bg-elevated)]"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
