"use client";

import { useState } from "react";
import Link from "next/link";
import { UserSquare2 } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";

interface PublicRosterSectionProps {
  initialPublicHandle: string | null;
  initialPublicRosterEnabled: boolean;
  initialPublicBio: string | null;
  onError: (msg: string | null) => void;
}

export function PublicRosterSection({
  initialPublicHandle,
  initialPublicRosterEnabled,
  initialPublicBio,
  onError,
}: PublicRosterSectionProps) {
  const [publicHandle, setPublicHandle] = useState(initialPublicHandle ?? "");
  const [publicRosterEnabled, setPublicRosterEnabled] = useState(initialPublicRosterEnabled);
  const [publicBio, setPublicBio] = useState(initialPublicBio ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const cleanHandle = publicHandle.trim().toLowerCase();

  async function savePublicRosterProfile(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    setProfileNotice(null);
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicHandle: publicHandle.trim() || null,
          publicRosterEnabled,
          publicBio: publicBio.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        profile?: {
          publicHandle: string | null;
          publicRosterEnabled: boolean;
          publicBio: string | null;
        };
      };
      if (!res.ok || !data.profile) {
        onError(data.error ?? "Failed to save public roster settings.");
        return;
      }
      setPublicHandle(data.profile.publicHandle ?? "");
      setPublicRosterEnabled(data.profile.publicRosterEnabled);
      setPublicBio(data.profile.publicBio ?? "");
      setProfileNotice(
        data.profile.publicRosterEnabled && data.profile.publicHandle
          ? `Public roster live at /u/${data.profile.publicHandle}`
          : "Public roster settings saved.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <UserSquare2 className="h-5 w-5 text-[var(--accent-gold)]" />
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Public Account Roster Link
          </h2>
        </div>
        {publicRosterEnabled && cleanHandle && (
          <div className="flex items-center gap-2">
            <Link
              href={`/u/${cleanHandle}`}
              className="rounded-lg border border-[var(--border-brass)]/60 bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)]"
            >
              Open /u/{cleanHandle} →
            </Link>
            <CopyButton
              text={
                typeof window !== "undefined"
                  ? `${window.location.origin}/u/${cleanHandle}`
                  : `/u/${cleanHandle}`
              }
              label="Copy URL"
              copiedLabel="Copied"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            />
          </div>
        )}
      </div>
      <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
        Share one permanent URL for your opted-in public &amp; directory-listed alts without
        exposing private characters or your Account Vault.
      </p>

      <form onSubmit={savePublicRosterProfile} className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-64 flex-1 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            <span className="font-mono-tabular text-[var(--text-secondary)]">/u/</span>
            <input
              type="text"
              value={publicHandle}
              onChange={(e) => setPublicHandle(e.target.value)}
              maxLength={30}
              placeholder="dreamstarter"
              className="ml-1 flex-1 bg-transparent font-mono-tabular text-[var(--text-primary)] focus:outline-none"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={publicRosterEnabled}
              onChange={(e) => setPublicRosterEnabled(e.target.checked)}
              className="accent-[var(--accent-gold)]"
            />
            Enable Public Roster URL
          </label>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
          >
            {savingProfile ? "Saving..." : "Save Roster Profile"}
          </button>
        </div>

        <textarea
          value={publicBio}
          onChange={(e) => setPublicBio(e.target.value)}
          maxLength={240}
          rows={2}
          placeholder="Optional adventurer bio shown on your public roster card (max 240 chars)..."
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-brass)] focus:outline-none"
        />

        {profileNotice && <p className="text-xs text-emerald-300">{profileNotice}</p>}
      </form>
    </section>
  );
}
