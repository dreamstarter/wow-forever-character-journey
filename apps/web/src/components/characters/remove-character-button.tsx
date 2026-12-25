"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

interface RemoveCharacterButtonProps {
  character: {
    id: string;
    region: string;
    slug: string;
  };
  onRemoved: (characterId: string) => void;
  onError?: (message: string) => void;
  label?: string;
  className?: string;
}

/**
 * Two-step inline confirmation button for `DELETE /api/characters/[region]/[slug]`.
 */
export function RemoveCharacterButton({
  character,
  onRemoved,
  onError,
  label = "Remove",
  className = "inline-flex items-center gap-1 rounded border border-red-900/60 px-2 py-1 text-[11px] text-red-300/80 transition hover:border-red-600/80 hover:bg-red-950/50 hover:text-red-200",
}: RemoveCharacterButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(character.region)}/${encodeURIComponent(character.slug)}`,
        { method: "DELETE" },
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onError?.(data.error ?? "Failed to remove character.");
        return;
      }
      setConfirming(false);
      onRemoved(character.id);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Failed to remove character.");
    } finally {
      setDeleting(false);
    }
  };

  if (confirming) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={deleting}
          onClick={() => void handleConfirm()}
          className="rounded border border-red-600 bg-red-950/90 px-2.5 py-1 text-[11px] font-semibold text-red-100 transition hover:bg-red-900 disabled:opacity-50"
        >
          {deleting ? "Removing…" : "Confirm Remove"}
        </button>
        <button
          type="button"
          disabled={deleting}
          onClick={() => setConfirming(false)}
          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className={className}
    >
      <Trash2 className="h-3 w-3" />
      {label}
    </button>
  );
}
