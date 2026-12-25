"use client";

import { Check, Copy } from "lucide-react";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  iconClassName?: string;
  title?: string;
  resetDelayMs?: number;
}

export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied",
  className = "inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)] hover:text-[var(--accent-gold)]",
  iconClassName = "h-3.5 w-3.5",
  title,
  resetDelayMs = 2000,
}: CopyButtonProps) {
  const { isCopied, copy } = useCopyToClipboard(resetDelayMs);
  const copied = isCopied();

  return (
    <button
      type="button"
      onClick={() => void copy(text)}
      title={title ?? label}
      className={className}
    >
      {copied ? (
        <>
          <Check className={`${iconClassName} text-emerald-400`} />
          {copiedLabel}
        </>
      ) : (
        <>
          <Copy className={iconClassName} />
          {label}
        </>
      )}
    </button>
  );
}
