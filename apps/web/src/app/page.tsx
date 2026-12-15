import Link from "next/link";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";

export default async function HomePage() {
  let user: { userId: string; email?: string } | null = null;
  try {
    user = await getOptionalSessionUser();
  } catch {
    user = null;
  }

  const milestones = [
    {
      title: "Browser-First Sync Center",
      status: "Live in Phase 2",
      href: "/sync",
      cta: "Open Sync Center",
      description:
        "Connect your _forever_ folder via Chromium File System Access or Drag & Drop. Parses SavedVariables locally and correlates screenshots without deleting cloud history.",
    },
    {
      title: "Battle.net Forever Hydration",
      status: "Live in Phase 2",
      href: "/sync",
      cta: "Link Battle.net",
      description:
        "Connect your Battle.net account to verify character ownership, enrich Level 10+ characters with renders and stats, and cache version-pinned static items.",
    },
    {
      title: "Roster, Map & Hall of the Fallen",
      status: "Coming in Phase 3",
      href: "/sync",
      cta: "Sync Characters First",
      description:
        "Interactive Azeroth trail maps, Time Machine 19-slot paper-doll scrubber, public shareable Chronicles, and the Hardcore Hall of the Fallen.",
    },
  ];

  return (
    <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] max-w-5xl flex-col justify-center px-6 py-16">
      <header className="mb-12 border-b border-[var(--border-subtle)] pb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium tracking-wide text-[var(--accent-gold)] uppercase">
          Phase 2 Sync Bridge &amp; Battle.net Active
        </div>
        <h1 className="text-4xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl">
          Hearth and Trail
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
          A multi-user chronicle and interactive trail atlas for{" "}
          <span className="text-[var(--text-primary)]">World of Warcraft: Forever</span>—bridging
          local <code className="text-[var(--accent-gold)]">SavedVariables</code> and milestone
          screenshots with Blizzard&apos;s Battle.net Forever API.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/sync"
            className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
          >
            Open Sync Center
          </Link>
          {!user && (
            <Link
              href="/login?next=/sync"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
            >
              Sign In / Create Account
            </Link>
          )}
        </div>
      </header>

      <section className="grid gap-6 sm:grid-cols-3">
        {milestones.map((item) => (
          <div
            key={item.title}
            className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
          >
            <div>
              <span className="font-mono text-xs text-[var(--accent-gold)]">{item.status}</span>
              <h2 className="mt-2 text-lg font-medium text-[var(--text-primary)]">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.description}
              </p>
            </div>
            <div className="mt-5">
              <Link
                href={item.href}
                className="text-xs font-medium text-[var(--accent-gold)] hover:underline"
              >
                {item.cta} →
              </Link>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
