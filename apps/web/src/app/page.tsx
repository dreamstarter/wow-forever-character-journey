export default function HomePage() {
  const milestones = [
    {
      title: "Roster & Chronicle Hub",
      status: "Phase 3",
      description:
        "Browse your synced WoW: Forever characters with realmless ruleset badges, /played totals, and Hardcore survival status.",
    },
    {
      title: "Sync Center & Lua Addon",
      status: "Phase 1–2",
      description:
        "Zero-install Browser File System Access sync from _forever_ with append-only idempotent ingestion and screenshot correlation.",
    },
    {
      title: "Hall of the Fallen",
      status: "Phase 3",
      description:
        "Dedicated memorial gallery preserving final moments, gear snapshots, map skull pins, and epitaphs for fallen Hardcore heroes.",
    },
  ];

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
      <header className="mb-12 border-b border-[var(--border-subtle)] pb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium tracking-wide text-[var(--accent-gold)] uppercase">
          Phase 0 Scaffold Active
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
      </header>

      <section className="grid gap-6 sm:grid-cols-3">
        {milestones.map((item) => (
          <div
            key={item.title}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
          >
            <span className="font-mono text-xs text-[var(--accent-gold)]">{item.status}</span>
            <h2 className="mt-2 text-lg font-medium text-[var(--text-primary)]">{item.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {item.description}
            </p>
          </div>
        ))}
      </section>
    </main>
  );
}
