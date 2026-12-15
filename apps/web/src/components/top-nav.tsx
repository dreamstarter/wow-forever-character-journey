import Link from "next/link";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";

export async function TopNav() {
  let user: { userId: string; email?: string } | null = null;
  try {
    user = await getOptionalSessionUser();
  } catch {
    user = null;
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-wide text-[var(--accent-gold)]"
          >
            <span className="inline-block h-2.5 w-2.5 rotate-45 border border-[var(--border-brass)] bg-[var(--accent-gold)]/20" />
            <span>Hearth and Trail</span>
          </Link>
          <nav className="flex items-center gap-4 text-xs font-medium text-[var(--text-secondary)]">
            <Link href="/" className="transition hover:text-[var(--text-primary)]">
              Overview
            </Link>
            <Link href="/sync" className="transition hover:text-[var(--accent-gold)]">
              Sync Center
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {user ? (
            <>
              <span className="hidden font-mono text-[var(--text-secondary)] sm:inline">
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
              href="/login?next=/sync"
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
